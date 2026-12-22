import React, { useEffect, useRef, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import {
  AudioModule,
  RecordingPresets,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';
import * as Haptics from 'expo-haptics';
import { colors } from '../../theme/colors';
import { fonts } from '../../theme/typography';
import { useT } from '../../i18n';
import { toast } from '../../store/toast';
import type { VoiceLive, VoiceZone } from './VoiceOverlay';

/** Durée maximale d'un vocal. */
export const VOICE_MAX_S = 60;
/** En dessous, on considère que c'était un appui par erreur. */
const MIN_MS = 800;
/** Nombre de barres de l'onde. */
const BARS = 18;

type Props = {
  /** L'enregistrement est fini : fichier local, durée en secondes, envoyer tout de suite ou écouter d'abord. */
  onDone: (uri: string, seconds: number, mode: 'send' | 'listen') => void;
  /** Ce qu'il faut afficher en plein écran pendant l'enregistrement (null = rien). */
  onLive: (live: VoiceLive | null) => void;
  /** Zone sous le doigt (coordonnées de l'écran). */
  zoneAt: (pageX: number, pageY: number) => VoiceZone;
  disabled?: boolean;
};

/**
 * « Maintenir pour parler », façon WeChat : on garde le doigt appuyé pour enregistrer,
 * on lâche pour envoyer, on glisse sur « Annuler » (à gauche) pour jeter
 * ou sur « Écouter » (à droite) pour réécouter avant d'envoyer.
 */
export function HoldToTalk({ onDone, onLive, zoneAt, disabled }: Props) {
  const t = useT();
  const recorder = useAudioRecorder({ ...RecordingPresets.HIGH_QUALITY, isMeteringEnabled: true });
  const state = useAudioRecorderState(recorder, 120);
  const [holding, setHolding] = useState(false);
  const [zone, setZone] = useState<VoiceZone>('send');
  const levels = useRef<number[]>(Array(BARS).fill(0.1));
  const startedAt = useRef(0);
  const active = useRef(false);
  const zoneRef = useRef<VoiceZone>('send');
  const autoStop = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const resetAudio = () =>
    setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false }).catch(() => {});

  const begin = async () => {
    if (disabled) return;
    const perm = await AudioModule.getRecordingPermissionsAsync();
    if (!perm.granted) {
      // Première fois : on demande, l'utilisateur rappuiera.
      const asked = await AudioModule.requestRecordingPermissionsAsync();
      if (!asked.granted) Alert.alert(t('voice.micDeniedTitle'), t('voice.micDeniedBody'));
      return;
    }
    try {
      active.current = true;
      zoneRef.current = 'send';
      setZone('send');
      levels.current = Array(BARS).fill(0.1);
      setHolding(true);
      await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: true });
      await recorder.prepareToRecordAsync();
      // Le doigt a pu être levé pendant la préparation.
      if (!active.current) {
        resetAudio();
        return;
      }
      recorder.record();
      startedAt.current = Date.now();
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
      autoStop.current = setTimeout(() => finish(), VOICE_MAX_S * 1000);
    } catch {
      active.current = false;
      setHolding(false);
      onLive(null);
      resetAudio();
      toast(t('voice.recordFailed'));
    }
  };

  const finish = async () => {
    clearTimeout(autoStop.current);
    if (!active.current) return;
    active.current = false;
    setHolding(false);
    const ms = startedAt.current ? Date.now() - startedAt.current : 0;
    startedAt.current = 0;
    try {
      await recorder.stop();
    } catch {
      // l'enregistrement n'avait pas démarré
    }
    resetAudio();
    onLive(null);
    if (zoneRef.current === 'cancel') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
      return;
    }
    if (ms < MIN_MS || !recorder.uri) {
      toast(t('messages.voiceTooShort'));
      return;
    }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    onDone(recorder.uri, Math.min(VOICE_MAX_S, ms / 1000), zoneRef.current === 'listen' ? 'listen' : 'send');
  };

  const secs = Math.floor((state.durationMillis ?? 0) / 1000);

  // L'onde : on ajoute le niveau du micro à chaque mesure et on prévient l'écran.
  useEffect(() => {
    if (!holding) return;
    const db = typeof state.metering === 'number' ? state.metering : -60;
    const level = Math.min(1, Math.max(0.08, (db + 50) / 45));
    levels.current = [...levels.current.slice(1), level];
    onLive({ secs, levels: levels.current, zone });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [holding, state.durationMillis, state.metering, zone]);

  // Si l'écran disparaît pendant l'enregistrement, on retire l'overlay.
  useEffect(() => () => onLive(null), [onLive]);

  const label = holding ? t('messages.releaseToSend') : t('messages.holdToTalk');

  return (
    <View
      style={[styles.pill, holding && styles.pillOn, disabled && { opacity: 0.5 }]}
      onStartShouldSetResponder={() => !disabled}
      onResponderTerminationRequest={() => false}
      onResponderGrant={() => { begin(); }}
      onResponderMove={(e) => {
        // Le doigt est-il sur « Annuler », sur « Écouter » ou dans l'arc du bas ?
        const next = zoneAt(e.nativeEvent.pageX, e.nativeEvent.pageY);
        if (next !== zoneRef.current) {
          zoneRef.current = next;
          setZone(next);
          Haptics.selectionAsync().catch(() => {});
        }
      }}
      onResponderRelease={() => { finish(); }}
      onResponderTerminate={() => {
        zoneRef.current = 'cancel';
        finish();
      }}
      accessibilityRole="button"
      accessibilityLabel={t('messages.holdToTalk')}
    >
      <Text style={[styles.txt, holding && { color: colors.creme }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flex: 1,
    minHeight: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 10,
  },
  pillOn: { backgroundColor: colors.prune },
  txt: { fontFamily: fonts.bodySemiBold, fontSize: 16, color: '#3F3F46' },
});
