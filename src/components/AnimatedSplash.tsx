import React, { useEffect, useMemo } from 'react';
import { AccessibilityInfo, Dimensions, StyleSheet, View } from 'react-native';
import { Canvas, Skottie, Skia, useClock } from '@shopify/react-native-skia';
import Animated, {
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { fonts } from '../theme/typography';
import { useT } from '../i18n';

const { width: W, height: H } = Dimensions.get('window');

/** Fond de l'écran de démarrage, identique à l'écran de lancement natif. */
export const SPLASH_BG = '#F7F4F5';

// Caractéristiques de fil-b2-sans-phrase.json (1080 × 2340, 60 i/s, 90 images).
const NATIVE_W = 1080;
const NATIVE_H = 2340;
const FPS = 60;
const END_FRAME = 90;
const ANIM_MS = (END_FRAME / FPS) * 1000; // 1500 ms

// Affichage plein écran en « cover » : l'avion sort du cadre pendant le vol,
// il ne faut donc pas de marge visible autour de l'animation.
const SCALE = Math.max(W / NATIVE_W, H / NATIVE_H);
const OFFSET_X = (W - NATIVE_W * SCALE) / 2;
const OFFSET_Y = (H - NATIVE_H * SCALE) / 2;

// La phrase est retirée du fichier Lottie pour être traduite : on la pose
// à l'endroit exact où elle était (ligne de base y = 1750 sur 2340).
const TAGLINE_FONT = 72 * SCALE;
const TAGLINE_TOP = OFFSET_Y + (1750 - 72) * SCALE;
// Elle suit les images du Lottie (et non un minuteur) pour rester calée sur « fil ».
const TAGLINE_FROM = 71;
const TAGLINE_TO = 86;
const TAGLINE_RISE = 36 * SCALE;

const LOTTIE = JSON.stringify(require('../../assets/fil-b2-sans-phrase.json'));

/**
 * Écran de démarrage « Vu de l'espace » : l'avion fait le tour de la Terre
 * et relie deux cœurs, la caméra recule, puis « fil » apparaît (Lottie rendu
 * sur le GPU via Skottie). La phrase dessous est un vrai texte, traduit.
 */
export function AnimatedSplash({
  onDone,
  onReveal,
}: {
  onDone: () => void;
  onReveal?: () => void;
}) {
  const t = useT();
  const animation = useMemo(() => {
    try {
      return Skia.Skottie.Make(LOTTIE);
    } catch {
      return null;
    }
  }, []);

  const clock = useClock();
  const stillV = useSharedValue(0);
  const frame = useDerivedValue(() => {
    if (stillV.value) return END_FRAME - 0.001;
    const f = (clock.value / 1000) * FPS;
    return f >= END_FRAME ? END_FRAME - 0.001 : f;
  });

  const taglineV = useDerivedValue(() => {
    const x = Math.min(1, Math.max(0, (frame.value - TAGLINE_FROM) / (TAGLINE_TO - TAGLINE_FROM)));
    return 1 - (1 - x) ** 3;
  });
  const container = useSharedValue(1);

  useEffect(() => {
    let revealed = false;
    let cancelled = false;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const reveal = () => { if (!revealed) { revealed = true; onReveal?.(); } };
    const finish = (holdMs: number) => {
      timers.push(setTimeout(() => {
        reveal();
        timers.push(setTimeout(() => {
          container.value = withTiming(0, { duration: 450 }, (fin) => {
            if (fin) runOnJS(onDone)();
          });
        }, 400));
      }, holdMs));
    };

    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((reduce) => {
        if (cancelled) return;
        if (reduce) {
          // « Réduire les animations » : on montre directement l'image finale.
          stillV.value = 1;
          finish(900);
          return;
        }
        finish(ANIM_MS + 500);
      });
    // Filet de sécurité.
    timers.push(setTimeout(() => { reveal(); onDone(); }, 6000));

    return () => { cancelled = true; timers.forEach(clearTimeout); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const containerStyle = useAnimatedStyle(() => ({ opacity: container.value }));
  const taglineStyle = useAnimatedStyle(() => ({
    opacity: taglineV.value,
    transform: [{ translateY: interpolate(taglineV.value, [0, 1], [TAGLINE_RISE, 0]) }],
  }));

  return (
    <Animated.View style={[styles.container, containerStyle]} pointerEvents="none">
      <View style={StyleSheet.absoluteFill}>
        {animation ? (
          <Canvas style={StyleSheet.absoluteFill}>
            <Skottie animation={animation} frame={frame} transform={[{ translateX: OFFSET_X }, { translateY: OFFSET_Y }, { scale: SCALE }]} />
          </Canvas>
        ) : null}
        <Animated.Text
          style={[styles.tagline, { top: TAGLINE_TOP, fontSize: TAGLINE_FONT }, taglineStyle]}
          numberOfLines={2}
          adjustsFontSizeToFit
        >
          {t('splash.tagline')}
        </Animated.Text>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 0, left: 0, right: 0, bottom: 0,
    zIndex: 10000,
    backgroundColor: SPLASH_BG,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tagline: {
    position: 'absolute',
    left: 20,
    right: 20,
    textAlign: 'center',
    fontFamily: fonts.bodyMedium,
    color: '#5A5E7A',
  },
});
