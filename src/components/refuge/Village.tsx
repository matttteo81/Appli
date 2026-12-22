import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, AppState, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { VillageScene, MAP, TILE } from './VillageScene';
import { Critter } from './Critter';
import { Avatar, avatarPalette, buildAvatar } from './Avatar';
import { fonts } from '../../theme/typography';
import { currentHappiness, seeded, vendorIsLady, type Look, type RefugeAnimal, type RefugeVisit } from '../../lib/refuge';
import { useT } from '../../i18n';
import { SAY_MS, type Said, type VPos } from '../../lib/villagePresence';

/** Zone où l'on peut marcher (unités du dessin). */
const WALK = { minX: 14, maxX: 346, minY: 196, maxY: 515 };
/** Vitesse de marche, en unités du dessin par seconde. */
const SPEED = 110;

// Proportions de la scène (unités du dessin).
const VW = 360;
const VH = 540;
// Enclos du refuge (en bas), en unités du dessin.
const PEN = { x: MAP.pen.c * TILE + 20, y: MAP.pen.r * TILE + 12, w: MAP.pen.w * TILE - 40, h: MAP.pen.h * TILE - 30 };
/** Une zone de la carte (en tuiles) → rectangle en unités du dessin. */
const area = (a: { c: number; r: number; w: number; h: number }) => ({ x: a.c * TILE, y: a.r * TILE, w: a.w * TILE, h: a.h * TILE });

type Props = {
  width: number;
  night: boolean;
  /** Les animaux dorment (même réponse sur les deux téléphones). */
  asleep: boolean;
  /** Rangées de décor ajoutées au-dessus / en dessous pour remplir l'écran. */
  extraTop?: number;
  extraBottom?: number;
  me: { look: Look | null; name: string; pos: VPos; said?: Said | null };
  partner: { look: Look | null; name: string; pos: VPos; here: boolean; said?: Said | null };
  /** Toucher le sol : mon personnage y marche. */
  onWalk?: (p: VPos) => void;
  animals: RefugeAnimal[];
  visit: RefugeVisit | null;
  onHouse: () => void;
  onMarket: () => void;
  /** Le marchand est-il là aujourd'hui ? */
  marketOpen: boolean;
  onOurMarket: () => void;
  onRefuge: () => void;
  /** Le panneau d'affichage de l'enclos. */
  onBoard: () => void;
  /** Un point d'exclamation sur le panneau (un visiteur attend). */
  boardAlert?: boolean;
  onMe: () => void;
  onVisitor: () => void;
  /** Toucher un animal = un câlin. */
  onPet?: (animal: RefugeAnimal) => void;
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
  const top = props.extraTop ?? 0;
  const bottom = props.extraBottom ?? 0;
  const offset = top * TILE * k;
  const lady = vendorIsLady();
  const vendor = useMemo(() => {
    if (!props.marketOpen) return null;
    const look: Look = lady
      ? { body: 'f', skin: 0, hair: 'bun', hairColor: 8, eyes: 'dot', outfit: 'dress', outfitColor: 4 }
      : { body: 'm', skin: 1, hair: 'short', hairColor: 8, eyes: 'dot', outfit: 'overalls', outfitColor: 2 };
    return {
      grid: buildAvatar(look, false, lady ? { glasses: true, apron: true } : { beard: true, hat: true }),
      palette: avatarPalette(look),
    };
  }, [props.marketOpen, lady]);

  return (
    <View style={{ width, height: height + (top + bottom) * TILE * k }}>
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <VillageScene width={width} night={night} top={top} bottom={bottom} vendor={vendor} />
      </View>
      <View style={{ position: 'absolute', left: 0, top: offset, width, height }}>
      {/* Toucher le sol = y marcher */}
      <Pressable
        style={{ position: 'absolute', left: 0, top: 0, width, height }}
        onPress={(e) => {
          if (!props.onWalk) return;
          const x = Math.min(WALK.maxX, Math.max(WALK.minX, e.nativeEvent.locationX / k));
          const y = Math.min(WALK.maxY, Math.max(WALK.minY, e.nativeEvent.locationY / k));
          Haptics.selectionAsync().catch(() => {});
          props.onWalk({ x, y });
        }}
        accessibilityLabel={t('refuge.walkHint')}
      />

      {/* Étiquettes et zones à toucher */}
      <Spot k={k} {...area(MAP.house)} label={t('refuge.place.house')} onPress={props.onHouse} />
      <Spot
        k={k}
        {...area({ ...MAP.market, r: MAP.market.r - 1, h: MAP.market.h + 1 })}
        label={props.marketOpen ? t('refuge.place.market') : `${t('refuge.place.market')} · ${t('refuge.vendor.closedTag')}`}
        onPress={props.onMarket}
      />
      <Spot k={k} {...area(MAP.ourMarket)} label={t('refuge.place.ourMarket')} onPress={props.onOurMarket} />
      <Spot k={k} x={PEN.x} y={PEN.y + 26} w={PEN.w} h={PEN.h - 26} label={t('refuge.place.refuge')} onPress={props.onRefuge} />

      {/* Le panneau d'affichage */}
      <Pressable
        onPress={props.onBoard}
        accessibilityRole="button"
        accessibilityLabel={t('refuge.board.title')}
        style={{
          position: 'absolute',
          left: MAP.board.c * TILE * k - 8 * k,
          top: MAP.board.r * TILE * k - 8 * k,
          width: (TILE + 16) * k,
          height: (TILE + 16) * k,
          alignItems: 'center',
        }}
      >
        {props.boardAlert ? (
          <View style={[styles.bubble, { right: 0, top: -6 }]}>
            <Text style={styles.bubbleTxt}>!</Text>
          </View>
        ) : null}
      </Pressable>

      {/* Les animaux qui se promènent dans l'enclos */}
      {props.animals.map((a, i) => (
        <Wanderer key={a.id} animal={a} k={k} index={i} sleepy={night} asleep={props.asleep} onPet={props.onPet} />
      ))}

      {/* Nous deux, devant la maison */}
      {/* Nous deux : chacun marche où il veut, l'autre le voit en direct */}
      {props.partner.look ? (
        <Person
          k={k}
          pos={props.partner.pos}
          look={props.partner.look}
          name={props.partner.name}
          online={props.partner.here}
          away={!props.partner.here}
          said={props.partner.said}
        />
      ) : null}
      <Person k={k} pos={props.me.pos} look={props.me.look} name={props.me.name} onPress={props.onMe} said={props.me.said} />

      {/* Un visiteur attend au portail */}
      {props.visit ? <Visitor k={k} visit={props.visit} onPress={props.onVisitor} /> : null}
      </View>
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

const ease = Easing.inOut(Easing.sin);
/** Durée d'une étape de balade (repos + trajet). */
const STROLL_MS = 5600;

/** L'étape de balade d'un animal à une heure donnée (positions de -1 à 1). */
function strollAt(id: string, now: number) {
  const shift = Math.floor(seeded(id, 5) * STROLL_MS);
  const n = Math.floor((now + shift) / STROLL_MS);
  const begin = n * STROLL_MS - shift;
  const spot = (i: number) => seeded(`${i}:${id}`, 7) * 2 - 1;
  return {
    from: spot(n - 1),
    to: spot(n),
    start: begin + 400 + seeded(`${n}:${id}`, 8) * 1800,
    dur: 2400 + seeded(`${n}:${id}`, 9) * 900,
    end: begin + STROLL_MS,
  };
}

/** Un animal qui se balade dans l'enclos ; on peut le caresser. */
function Wanderer({
  animal, k, index, sleepy, asleep, onPet,
}: {
  animal: RefugeAnimal; k: number; index: number; sleepy: boolean; asleep: boolean; onPet?: (a: RefugeAnimal) => void;
}) {
  const sad = currentHappiness(animal) < 35;
  const size = 38 * k;
  // Place de départ stable, propre à chaque animal.
  const home = useMemo(() => {
    const cols = 5;
    const col = index % cols;
    const row = Math.floor(index / cols) % 2;
    const layer = Math.floor(index / (cols * 2)); // au-delà de 10 : on décale
    return {
      x: PEN.x + 34 + col * 60 + layer * 24 + seeded(animal.id, 1) * 8,
      y: PEN.y + 24 + row * 52 + layer * 10 + seeded(animal.id, 2) * 4,
    };
  }, [animal.id, index]);
  const walk = useRef(new Animated.Value(0)).current;
  const hop = useRef(new Animated.Value(0)).current;
  const heart = useRef(new Animated.Value(0)).current;
  const [dir, setDir] = useState(seeded(animal.id, 3) > 0.5);

  // La balade dépend seulement de l'heure et de l'animal (aucun hasard) : les
  // deux téléphones montrent donc le même mouvement, sans rien s'envoyer.
  useEffect(() => {
    if (asleep) {
      Animated.timing(walk, { toValue: 0, duration: 1200, easing: ease, useNativeDriver: true }).start();
      return;
    }
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    const loop = () => {
      if (!alive) return;
      const now = Date.now();
      const step = strollAt(animal.id, now);
      setDir(step.to > step.from);
      walk.stopAnimation();
      if (now < step.start) {
        // Il se repose avant de repartir.
        walk.setValue(step.from);
        timer = setTimeout(loop, step.start - now + 5);
        return;
      }
      const u0 = Math.min(1, (now - step.start) / step.dur);
      const e0 = ease(u0);
      walk.setValue(step.from + (step.to - step.from) * e0);
      if (u0 < 1) {
        // On peut arriver en cours de route : on reprend la courbe où elle en est.
        Animated.timing(walk, {
          toValue: step.to,
          duration: step.dur * (1 - u0),
          easing: (v) => (e0 >= 1 ? 1 : (ease(u0 + (1 - u0) * v) - e0) / (1 - e0)),
          useNativeDriver: true,
        }).start();
      }
      timer = setTimeout(loop, step.end - now + 5);
    };
    loop();
    const app = AppState.addEventListener('change', (st) => {
      if (st !== 'active') return;
      clearTimeout(timer);
      loop();
    });
    return () => {
      alive = false;
      clearTimeout(timer);
      app.remove();
      walk.stopAnimation();
    };
  }, [asleep, walk, animal.id]);

  const pet = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    hop.setValue(0);
    heart.setValue(0);
    Animated.timing(hop, { toValue: 1, duration: 450, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
    Animated.timing(heart, { toValue: 1, duration: 1000, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
    onPet?.(animal);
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
      {sad ? (
        // Un animal qu'on a un peu oublié : petit cœur brisé au-dessus de lui.
        <Text pointerEvents="none" style={{ position: 'absolute', top: -14 * k, fontSize: 13 * k }}>💔</Text>
      ) : null}
      {animal.name ? (
        <Text style={[styles.name, { fontSize: Math.max(9, 10 * k), marginTop: -6 * k }]} numberOfLines={1}>
          {animal.name}
        </Text>
      ) : null}
    </Animated.View>
  );
}

function Person({
  k, pos, look, name, onPress, online, away, said,
}: {
  k: number; pos: VPos; look: Look | null; name: string; onPress?: () => void; online?: boolean; away?: boolean; said?: Said | null;
}) {
  const bob = useRef(new Animated.Value(0)).current;
  const at = useRef(new Animated.ValueXY(pos)).current;
  const last = useRef<VPos>(pos);
  const [walking, setWalking] = useState(false);
  const [facingLeft, setFacingLeft] = useState(false);

  // Petit balancement : lent à l'arrêt, rapide en marchant.
  useEffect(() => {
    const d = walking ? 160 : 900;
    const l = Animated.loop(
      Animated.sequence([
        Animated.timing(bob, { toValue: 1, duration: d, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(bob, { toValue: 0, duration: d, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    l.start();
    return () => l.stop();
  }, [bob, walking]);

  // Marche jusqu'à la nouvelle position.
  useEffect(() => {
    const from = last.current;
    const dist = Math.hypot(pos.x - from.x, pos.y - from.y);
    if (dist < 1) return;
    last.current = pos;
    if (Math.abs(pos.x - from.x) > 2) setFacingLeft(pos.x < from.x);
    setWalking(true);
    at.stopAnimation();
    Animated.timing(at, {
      toValue: pos,
      duration: Math.max(250, (dist / SPEED) * 1000),
      easing: Easing.linear,
      useNativeDriver: true,
    }).start(({ finished }) => finished && setWalking(false));
  }, [pos.x, pos.y]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!look) return null;
  const w = 38 * k;
  const box = w + 40;
  return (
    <Animated.View
      pointerEvents="box-none"
      style={{
        position: 'absolute',
        left: 0,
        top: 0,
        width: box,
        alignItems: 'center',
        transform: [
          // pos = les pieds du personnage
          { translateX: Animated.add(Animated.multiply(at.x, k), -box / 2) },
          { translateY: Animated.add(Animated.multiply(at.y, k), -w * 0.95) },
          { translateY: bob.interpolate({ inputRange: [0, 1], outputRange: [0, (walking ? -3 : -2) * k] }) },
        ],
      }}
    >
      {said ? <SpeechBubble key={said.id} text={said.text} box={box} /> : null}
      <Pressable onPress={onPress} disabled={!onPress} accessibilityLabel={name} style={{ opacity: away ? 0.6 : 1 }}>
        <View style={{ transform: [{ scaleX: facingLeft ? -1 : 1 }] }}>
          <Avatar look={look} size={w} />
        </View>
        {away ? <Text style={[styles.zz, { fontSize: 12 * k }]}>z<Text style={{ fontSize: 9 * k }}>z</Text></Text> : null}
      </Pressable>
      <View style={styles.nameRow}>
        {online ? <View style={styles.dot} /> : null}
        <Text style={[styles.name, { fontSize: Math.max(9, 10 * k), marginTop: -4 * k }]} numberOfLines={1}>
          {name}
        </Text>
      </View>
    </Animated.View>
  );
}

const BUBBLE_W = 210;

/** Une bulle de parole au-dessus d'une tête : elle apparaît, puis s'efface au bout de 10 s. */
function SpeechBubble({ text, box }: { text: string; box: number }) {
  const pop = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const a = Animated.sequence([
      Animated.spring(pop, { toValue: 1, friction: 6, tension: 140, useNativeDriver: true }),
      Animated.delay(SAY_MS - 900),
      Animated.timing(pop, { toValue: 0, duration: 500, useNativeDriver: true }),
    ]);
    a.start();
    return () => a.stop();
  }, [pop]);
  return (
    <Animated.View
      pointerEvents="none"
      accessibilityLiveRegion="polite"
      style={{
        position: 'absolute',
        bottom: '100%',
        left: (box - BUBBLE_W) / 2,
        width: BUBBLE_W,
        alignItems: 'center',
        zIndex: 5,
        opacity: pop.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1] }),
        transform: [
          { translateY: pop.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) },
          { scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) },
        ],
      }}
    >
      <View style={styles.say}>
        <Text style={styles.sayTxt}>{text}</Text>
      </View>
      <View style={styles.sayTail} />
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
  const size = 48 * k;
  return (
    <Animated.View
      style={{
        position: 'absolute',
        left: (MAP.gate.c * TILE + 6) * k,
        top: (MAP.pen.r * TILE - 56) * k,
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
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#5BD16E', borderWidth: 1, borderColor: '#26203a', marginTop: -4 },
  zz: { position: 'absolute', right: -4, top: -6, fontFamily: fonts.bodyBold, color: '#FBF6EF' },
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
  say: {
    maxWidth: BUBBLE_W,
    backgroundColor: '#FFFFFF',
    borderWidth: 2,
    borderColor: '#26203a',
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 5,
    shadowColor: '#26203a',
    shadowOpacity: 0.25,
    shadowRadius: 0,
    shadowOffset: { width: 2, height: 2 },
  },
  sayTxt: { fontFamily: fonts.bodySemiBold, fontSize: 13, lineHeight: 17, color: '#1B1B3A', textAlign: 'center' },
  sayTail: {
    width: 10,
    height: 10,
    marginTop: -6,
    marginBottom: 2,
    backgroundColor: '#FFFFFF',
    borderRightWidth: 2,
    borderBottomWidth: 2,
    borderColor: '#26203a',
    transform: [{ rotate: '45deg' }],
  },
});
