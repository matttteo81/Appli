import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import * as Haptics from 'expo-haptics';

const TEAL = '#02a79e';
const TEAL_DARK = '#028a82';
const RIBBON = '#ffe956';
const RIBBON_DARK = '#ffc93e';
const BOW = '#ffd141';
const CONFETTI = ['#ff247b', '#0e8eff', '#ffe956', '#02a79e', '#dd1682', '#0087c6', '#f8e71c'];

/** Petite étoile à 4 branches (comme les scintillements du cadeau). */
function Sparkle({ x, y, size, color, delay }: { x: number; y: number; size: number; color: string; delay: number }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(delay),
        Animated.timing(v, { toValue: 1, duration: 500, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.timing(v, { toValue: 0, duration: 700, easing: Easing.in(Easing.quad), useNativeDriver: true }),
        Animated.delay(900),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [v, delay]);
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: x - size / 2,
        top: y - size / 2,
        opacity: v,
        transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }) }],
      }}
    >
      <Svg width={size} height={size} viewBox="-10 -10 20 20">
        <Path d="M0,-10 C1,-2 2,-1 10,0 C2,1 1,2 0,10 C-1,2 -2,1 -10,0 C-2,-1 -1,-2 0,-10 Z" fill={color} />
      </Svg>
    </Animated.View>
  );
}

/** Un confetti qui part du cadeau en arc de cercle. */
function Confetti({ p, angle, dist, color, w, spin }: { p: Animated.Value; angle: number; dist: number; color: string; w: number; spin: number }) {
  const dx = Math.cos(angle) * dist;
  const dy = Math.sin(angle) * dist;
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute',
        width: w,
        height: w * 0.45,
        borderRadius: 2,
        backgroundColor: color,
        opacity: p.interpolate({ inputRange: [0, 0.05, 0.75, 1], outputRange: [0, 1, 1, 0] }),
        transform: [
          { translateX: p.interpolate({ inputRange: [0, 1], outputRange: [0, dx] }) },
          // Monte vite puis retombe un peu (gravité).
          { translateY: p.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, dy * 0.75, dy + 70] }) },
          { rotate: p.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${spin}deg`] }) },
        ],
      }}
    />
  );
}

/**
 * Le cadeau surprise : il se dandine en attendant qu'on le touche, puis
 * s'ouvre (le couvercle saute, confettis) et appelle `onOpened`.
 */
export function GiftBox({ size = 200, onOpened }: { size?: number; onOpened: () => void }) {
  const wiggle = useRef(new Animated.Value(0)).current;
  const lid = useRef(new Animated.Value(0)).current;
  const burst = useRef(new Animated.Value(0)).current;
  const fade = useRef(new Animated.Value(1)).current;
  const [opening, setOpening] = useState(false);

  // Dandinement : une série de petites secousses, puis une pause.
  useEffect(() => {
    if (opening) return;
    const shakes = [8, -7, 7, -6, 5, -4, 2, 0].map((deg) =>
      Animated.timing(wiggle, { toValue: deg, duration: 90, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
    );
    const loop = Animated.loop(Animated.sequence([Animated.delay(900), ...shakes, Animated.delay(700)]));
    loop.start();
    return () => loop.stop();
  }, [wiggle, opening]);

  const pieces = useMemo(
    () =>
      Array.from({ length: 22 }, (_, i) => ({
        angle: -Math.PI / 2 + ((i / 22) * 2 - 1) * Math.PI * 0.85 + (Math.random() - 0.5) * 0.3,
        dist: size * (0.55 + Math.random() * 0.45),
        color: CONFETTI[i % CONFETTI.length],
        w: 8 + Math.random() * 6,
        spin: (Math.random() < 0.5 ? -1 : 1) * (240 + Math.random() * 360),
      })),
    [size],
  );

  const open = () => {
    if (opening) return;
    setOpening(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    wiggle.stopAnimation();
    const fast = [14, -14, 12, -12, 10, -10, 0].map((deg) =>
      Animated.timing(wiggle, { toValue: deg, duration: 55, useNativeDriver: true }),
    );
    Animated.sequence([
      Animated.sequence(fast),
      Animated.parallel([
        Animated.timing(lid, { toValue: 1, duration: 520, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
        Animated.timing(burst, { toValue: 1, duration: 1100, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.sequence([
          Animated.delay(380),
          Animated.timing(fade, { toValue: 0, duration: 380, useNativeDriver: true }),
        ]),
      ]),
    ]).start();
    setTimeout(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}), 400);
    setTimeout(onOpened, 820);
  };

  const s = size / 220; // le dessin est fait sur 220 × 200
  const rotate = wiggle.interpolate({ inputRange: [-20, 20], outputRange: ['-20deg', '20deg'] });

  return (
    <View style={{ width: size * 1.6, height: size * 1.4, alignItems: 'center', justifyContent: 'center' }}>
      {!opening ? (
        <>
          <Sparkle x={size * 0.25} y={size * 0.45} size={18} color="#ff247b" delay={0} />
          <Sparkle x={size * 1.32} y={size * 0.38} size={14} color="#0e8eff" delay={500} />
          <Sparkle x={size * 0.38} y={size * 1.05} size={12} color="#0087c6" delay={900} />
          <Sparkle x={size * 1.25} y={size * 0.98} size={20} color="#f8e71c" delay={300} />
          <Sparkle x={size * 0.15} y={size * 0.85} size={10} color="#dd1682" delay={1200} />
        </>
      ) : null}

      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <View style={{ position: 'absolute', left: size * 0.8, top: size * 0.62 }}>
          {pieces.map((c, i) => (
            <Confetti key={i} p={burst} {...c} />
          ))}
        </View>
      </View>

      <Pressable onPress={open} accessibilityRole="button" hitSlop={30}>
        <Animated.View
          style={{
            width: size,
            height: size * (200 / 220),
            opacity: fade,
            transform: [
              { translateY: size * 0.4 },
              { rotate },
              { translateY: -size * 0.4 },
              { scale: fade.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] }) },
            ],
          }}
        >
          {/* Boîte */}
          <Svg width={size} height={size * (200 / 220)} viewBox="0 0 220 200" style={StyleSheet.absoluteFill}>
            <Path d="M22,92 H198 V172 Q198,192 178,192 H42 Q22,192 22,172 Z" fill={TEAL} />
            <Rect x={22} y={92} width={176} height={10} fill={TEAL_DARK} opacity={0.5} />
            <Rect x={90} y={92} width={40} height={100} fill={RIBBON} />
          </Svg>
          {/* Couvercle + nœud : il s'envole à l'ouverture */}
          <Animated.View
            style={{
              position: 'absolute', left: 0, top: 0, right: 0, bottom: 0,
              transform: [
                { translateY: lid.interpolate({ inputRange: [0, 1], outputRange: [0, -size * 0.55] }) },
                { translateX: lid.interpolate({ inputRange: [0, 1], outputRange: [0, -size * 0.12] }) },
                { rotate: lid.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '-28deg'] }) },
              ],
              opacity: lid.interpolate({ inputRange: [0, 0.7, 1], outputRange: [1, 1, 0.9] }),
            }}
          >
            <Svg width={size} height={size * (200 / 220)} viewBox="0 0 220 200">
              {/* Nœud */}
              <Path d="M110,58 C92,30 62,28 66,46 C69,60 92,60 110,58 Z" fill="none" stroke={BOW} strokeWidth={9} strokeLinejoin="round" />
              <Path d="M110,58 C128,30 158,28 154,46 C151,60 128,60 110,58 Z" fill="none" stroke={BOW} strokeWidth={9} strokeLinejoin="round" />
              <Rect x={12} y={56} width={196} height={38} rx={6} fill={TEAL} />
              <Rect x={12} y={84} width={196} height={10} fill={RIBBON_DARK} opacity={0.55} />
              <Rect x={88} y={56} width={44} height={38} fill={RIBBON} />
              <Rect x={101} y={50} width={18} height={14} rx={5} fill={BOW} />
            </Svg>
          </Animated.View>
        </Animated.View>
      </Pressable>
    </View>
  );
}
