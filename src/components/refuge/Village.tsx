import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { VillageScene } from './VillageScene';
import { Critter } from './Critter';
import { Avatar } from './Avatar';
import { fonts } from '../../theme/typography';
import { seeded, type Look, type RefugeAnimal, type RefugeVisit } from '../../lib/refuge';
import { useT } from '../../i18n';

// Proportions de la scène (unités du dessin).
const VW = 360;
const VH = 540;
// Enclos du refuge (en bas).
const PEN = { x: 22, y: 372, w: 316, h: 150 };

type Props = {
  width: number;
  night: boolean;
  me: { look: Look | null; name: string };
  partner: { look: Look | null; name: string };
  animals: RefugeAnimal[];
  visit: RefugeVisit | null;
  onHouse: () => void;
  onMarket: () => void;
  onOurMarket: () => void;
  onRefuge: () => void;
  onMe: () => void;
  onVisitor: () => void;
};

/**
 * Le village : notre maison à droite, le marché (nourriture des animaux) et
 * notre marché à gauche, le refuge en bas où les animaux se promènent.
 */
export function Village(props: Props) {
  const t = useT();
  const { width, night } = props;
  const k = width / VW; // unités du dessin → pixels
  const height = VH * k;

  return (
    <View style={{ width, height }}>
      <VillageScene width={width} night={night} />

      {/* Étiquettes et zones à toucher */}
      <Spot k={k} x={212} y={100} w={140} h={140} label={t('refuge.place.house')} onPress={props.onHouse} />
      <Spot k={k} x={16} y={140} w={130} h={86} label={t('refuge.place.market')} onPress={props.onMarket} />
      <Spot k={k} x={16} y={228} w={130} h={86} label={t('refuge.place.ourMarket')} onPress={props.onOurMarket} />
      <Spot k={k} x={PEN.x} y={PEN.y + 26} w={PEN.w} h={PEN.h - 26} label={t('refuge.place.refuge')} onPress={props.onRefuge} />

      {/* Les animaux qui se promènent dans l'enclos */}
      {props.animals.map((a, i) => (
        <Wanderer key={a.id} animal={a} k={k} index={i} sleepy={night} />
      ))}

      {/* Nous deux, devant la maison */}
      <Person k={k} x={158} y={234} look={props.me.look} name={props.me.name} onPress={props.onMe} />
      {props.partner.look ? (
        <Person k={k} x={214} y={240} look={props.partner.look} name={props.partner.name} />
      ) : null}

      {/* Un visiteur attend au portail */}
      {props.visit ? <Visitor k={k} visit={props.visit} onPress={props.onVisitor} /> : null}
    </View>
  );
}



/** Zone touchable avec son étiquette (en coordonnées du dessin). */
function Spot({
  k, x, y, w, h, label, labelBottom, onPress,
}: {
  k: number; x: number; y: number; w: number; h: number; label: string; labelBottom?: boolean; onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={{ position: 'absolute', left: x * k, top: y * k, width: w * k, height: h * k }}
    >
      <View style={[styles.tag, labelBottom ? { bottom: 4 } : { top: -10 }]}>
        <Text style={styles.tagTxt} numberOfLines={1}>
          {label}
        </Text>
      </View>
    </Pressable>
  );
}

/** Un animal qui se balade dans l'enclos ; on peut le caresser. */
function Wanderer({ animal, k, index, sleepy }: { animal: RefugeAnimal; k: number; index: number; sleepy: boolean }) {
  const size = 46 * k;
  // Place de départ stable, propre à chaque animal.
  const home = useMemo(() => {
    const cols = 5;
    const col = index % cols;
    const row = Math.floor(index / cols) % 2;
    const layer = Math.floor(index / (cols * 2)); // au-delà de 10 : on décale
    return {
      x: PEN.x + 34 + col * 60 + layer * 24 + seeded(animal.id, 1) * 8,
      y: PEN.y + 34 + row * 58 + layer * 10 + seeded(animal.id, 2) * 4,
    };
  }, [animal.id, index]);
  const walk = useRef(new Animated.Value(0)).current;
  const hop = useRef(new Animated.Value(0)).current;
  const heart = useRef(new Animated.Value(0)).current;
  const [dir, setDir] = useState(seeded(animal.id, 3) > 0.5);

  const last = useRef(0);
  useEffect(() => {
    if (sleepy) return;
    let alive = true;
    const loop = () => {
      if (!alive) return;
      const to = Math.random() * 2 - 1; // -1 … 1
      setDir(to > last.current);
      last.current = to;
      Animated.timing(walk, {
        toValue: to,
        duration: 2600 + Math.random() * 2000,
        delay: 800 + Math.random() * 2400,
        easing: Easing.inOut(Easing.sin),
        useNativeDriver: true,
      }).start(({ finished }) => finished && loop());
    };
    loop();
    return () => {
      alive = false;
      walk.stopAnimation();
    };
  }, [sleepy, walk]);

  const pet = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    hop.setValue(0);
    heart.setValue(0);
    Animated.timing(hop, { toValue: 1, duration: 450, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
    Animated.timing(heart, { toValue: 1, duration: 1000, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
  };

  const tx = walk.interpolate({ inputRange: [-1, 1], outputRange: [-22 * k, 22 * k] });
  const ty = hop.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, -16 * k, 0] });
  return (
    <Animated.View
      style={{
        position: 'absolute',
        left: home.x * k - (size + 40) / 2,
        top: home.y * k,
        width: size + 40,
        alignItems: 'center',
        transform: [{ translateX: tx }, { translateY: ty }],
      }}
    >
      <Pressable onPress={pet} accessibilityLabel={animal.name ?? animal.species}>
        <Critter species={animal.species} color={animal.color} size={size} flip={dir} sleepy={sleepy} />
      </Pressable>
      <Animated.Text
        pointerEvents="none"
        style={{
          position: 'absolute',
          top: 0,
          fontSize: 16,
          opacity: heart.interpolate({ inputRange: [0, 0.1, 0.7, 1], outputRange: [0, 1, 1, 0] }),
          transform: [{ translateY: heart.interpolate({ inputRange: [0, 1], outputRange: [0, -34] }) }],
        }}
      >
        ❤️
      </Animated.Text>
      {animal.name ? (
        <Text style={[styles.name, { fontSize: Math.max(9, 10 * k), marginTop: -6 * k }]} numberOfLines={1}>
          {animal.name}
        </Text>
      ) : null}
    </Animated.View>
  );
}

function Person({ k, x, y, look, name, onPress }: { k: number; x: number; y: number; look: Look | null; name: string; onPress?: () => void }) {
  const bob = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const l = Animated.loop(
      Animated.sequence([
        Animated.timing(bob, { toValue: 1, duration: 900, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(bob, { toValue: 0, duration: 900, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    l.start();
    return () => l.stop();
  }, [bob]);
  if (!look) return null;
  const w = 44 * k;
  return (
    <Animated.View
      style={{
        position: 'absolute',
        left: x * k - (w + 40) / 2,
        width: w + 40,
        alignItems: 'center',
        top: y * k,
        transform: [{ translateY: bob.interpolate({ inputRange: [0, 1], outputRange: [0, -2 * k] }) }],
      }}
    >
      <Pressable onPress={onPress} disabled={!onPress} accessibilityLabel={name}>
        <Avatar look={look} size={w} />
      </Pressable>
      <Text style={[styles.name, { fontSize: Math.max(9, 10 * k), marginTop: -4 * k }]} numberOfLines={1}>
        {name}
      </Text>
    </Animated.View>
  );
}

/** Le visiteur au portail : il s'approche, puis attend en sautillant. */
function Visitor({ k, visit, onPress }: { k: number; visit: RefugeVisit; onPress: () => void }) {
  const t = useT();
  const come = useRef(new Animated.Value(0)).current;
  const bob = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(come, { toValue: 1, duration: 2200, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
    const l = Animated.loop(
      Animated.sequence([
        Animated.timing(bob, { toValue: 1, duration: 420, useNativeDriver: true }),
        Animated.timing(bob, { toValue: 0, duration: 420, useNativeDriver: true }),
      ]),
    );
    l.start();
    return () => l.stop();
  }, [come, bob]);
  const size = 60 * k;
  return (
    <Animated.View
      style={{
        position: 'absolute',
        left: 150 * k,
        top: 318 * k,
        transform: [
          { translateX: come.interpolate({ inputRange: [0, 1], outputRange: [-160 * k, 0] }) },
          { translateY: bob.interpolate({ inputRange: [0, 1], outputRange: [0, -4 * k] }) },
        ],
      }}
    >
      <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={t('refuge.visit.someone')}>
        <View style={styles.bubble}>
          <Text style={styles.bubbleTxt}>?</Text>
        </View>
        <Critter species={visit.species} color={visit.color} size={size} />
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  tag: {
    position: 'absolute',
    alignSelf: 'center',
    backgroundColor: '#8A6D4B',
    borderWidth: 2,
    borderColor: '#26203a',
    borderRadius: 3,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  tagTxt: { color: '#FBF6EF', fontFamily: fonts.bodySemiBold, fontSize: 11 },
  name: {
    textAlign: 'center',
    maxWidth: '100%',
    backgroundColor: '#f3ece1',
    borderWidth: 1.5,
    borderColor: '#26203a',
    borderRadius: 3,
    paddingHorizontal: 5,
    overflow: 'hidden',
    color: '#1B1B3A',
    fontFamily: fonts.bodySemiBold,
  },
  bubble: {
    position: 'absolute',
    right: -6,
    top: -10,
    zIndex: 2,
    width: 22,
    height: 22,
    borderRadius: 3,
    backgroundColor: '#f3ece1',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#26203a',
  },
  bubbleTxt: { fontFamily: fonts.bodyBold, fontSize: 13, color: '#1B1B3A' },
});
