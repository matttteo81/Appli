import React, { useRef } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { colors } from '../../theme/colors';
import { fonts } from '../../theme/typography';
import { useT } from '../../i18n';

/** Où se trouve le doigt pendant l'enregistrement. */
export type VoiceZone = 'send' | 'cancel' | 'listen';
export type VoiceLive = { secs: number; levels: number[]; zone: VoiceZone };
type Frame = { x: number; y: number; w: number; h: number };

/** Hauteur de l'arc du bas (« Relâche pour envoyer »). */
const ARC_H = 150;

/**
 * Calcule la zone sous le doigt à partir du cadre de l'écran mesuré par l'overlay :
 * dans l'arc du bas on envoie, au-dessus à gauche on annule, au-dessus à droite on écoute.
 */
export function zoneAt(frame: Frame | null, pageX: number, pageY: number): VoiceZone {
  if (!frame) return 'send';
  if (pageY > frame.y + frame.h - ARC_H) return 'send';
  return pageX < frame.x + frame.w / 2 ? 'cancel' : 'listen';
}

/**
 * Écran affiché pendant « Maintenir pour parler », façon WeChat : la bulle du vocal
 * avec l'onde et le temps, « Annuler » à gauche, « Écouter » à droite, l'arc en bas.
 * Il ne capte aucun toucher : c'est le bouton qui suit le doigt.
 */
export function VoiceOverlay({
  live,
  onFrame,
  bottomInset = 0,
}: {
  live: VoiceLive | null;
  onFrame: (f: Frame) => void;
  /** Place prise en bas par la barre d'onglets : l'arc se pose juste au-dessus. */
  bottomInset?: number;
}) {
  const t = useT();
  const { width } = useWindowDimensions();
  const D = width * 3; // grand cercle : seul le haut dépasse, en arc léger
  const ref = useRef<View>(null);
  const measure = () =>
    ref.current?.measureInWindow((x, y, w, h) => {
      if (w > 0) onFrame({ x, y, w, h: h - bottomInset });
    });

  const zone = live?.zone;
  const cancel = zone === 'cancel';
  const listen = zone === 'listen';
  const hint = cancel ? t('messages.releaseToCancel') : listen ? t('messages.releaseToListen') : t('messages.releaseToSend');
  const secs = live?.secs ?? 0;

  return (
    <View ref={ref} onLayout={measure} pointerEvents="none" style={StyleSheet.absoluteFill}>
      {live ? (
        <View style={styles.dim}>
          <View style={styles.center}>
            <View
              style={[
                styles.wave,
                cancel && { backgroundColor: colors.corail, transform: [{ translateX: -22 }, { scale: 0.92 }] },
                listen && { transform: [{ translateX: 22 }, { scale: 0.92 }] },
              ]}
            >
              <View style={styles.bars}>
                {live.levels.map((l, i) => (
                  <View key={i} style={[styles.barLine, { height: 4 + l * 28 }]} />
                ))}
              </View>
              <Text style={styles.time}>
                {Math.floor(secs / 60)}:{String(secs % 60).padStart(2, '0')}
              </Text>
              <View style={[styles.tip, cancel && { borderTopColor: colors.corail }]} />
            </View>
          </View>

          <View style={[styles.sides, { marginBottom: ARC_H + 26 + bottomInset }]}>
            <View style={[styles.side, styles.left, cancel && styles.leftOn]}>
              <Text style={styles.sideTxt}>✕  {t('common.cancel')}</Text>
            </View>
            <View style={[styles.side, styles.right, listen && styles.rightOn]}>
              <Text style={[styles.sideTxt, listen && { color: colors.prune }]}>▶  {t('messages.voiceListen')}</Text>
            </View>
          </View>

          <View style={[styles.arc, { width: D, height: D, borderRadius: D / 2, left: (width - D) / 2, bottom: ARC_H - D + bottomInset }, zone !== 'send' && styles.arcOff]}>
            <View style={[styles.arcIn, { width }]}>
            <Text style={styles.mic}>🎙️</Text>
            <Text style={[styles.hint, zone !== 'send' && { color: colors.creme }]} numberOfLines={1}>
              {hint}
            </Text>
            </View>
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  dim: { flex: 1, backgroundColor: 'rgba(30,24,44,0.55)', overflow: 'hidden' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  wave: {
    minWidth: 210,
    height: 62,
    borderRadius: 20,
    backgroundColor: colors.prune,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    gap: 14,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
  },
  bars: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  barLine: { width: 3, borderRadius: 2, backgroundColor: colors.creme },
  time: { fontFamily: fonts.bodySemiBold, fontSize: 16, color: colors.creme },
  tip: {
    position: 'absolute',
    bottom: -8,
    left: '50%',
    marginLeft: 2,
    borderLeftWidth: 8,
    borderRightWidth: 8,
    borderTopWidth: 8,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderTopColor: colors.prune,
  },
  sides: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
  },
  side: {
    width: 132,
    height: 60,
    borderRadius: 30,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  left: { transform: [{ rotate: '-8deg' }] },
  right: { transform: [{ rotate: '8deg' }] },
  leftOn: { backgroundColor: colors.corail, transform: [{ rotate: '-8deg' }, { scale: 1.12 }] },
  rightOn: { backgroundColor: colors.creme, transform: [{ rotate: '8deg' }, { scale: 1.12 }] },
  sideTxt: { fontFamily: fonts.bodySemiBold, fontSize: 16, color: colors.creme },
  arc: { position: 'absolute', backgroundColor: colors.creme, alignItems: 'center' },
  arcIn: { alignItems: 'center', paddingTop: 44, gap: 6 },
  arcOff: { backgroundColor: 'rgba(251,246,239,0.35)' },
  mic: { fontSize: 24 },
  hint: { fontFamily: fonts.bodySemiBold, fontSize: 16, color: colors.prune },
});
