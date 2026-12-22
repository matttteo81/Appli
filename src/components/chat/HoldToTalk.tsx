import React, { useRef, useState } from 'react';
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

/** Durée maximale d'un vocal. */
export const VOICE_MAX_S = 60;
/** En dessous, on considère que c'était un appui par erreur. */
const MIN_MS = 800;
/** Glisser le doigt plus haut que ça annule. */
const CANCEL_DY = -60;

type Props = {
  /** L'enregistrement est fini : fichier local et durée en secondes. */
  onDone: (uri: string, seconds: number) => void;
  disabled?: boolean;
};

/**
 * « Maintenir pour parler » : on garde le doigt appuyé pour enregistrer,
 * on lâche pour envoyer, on glisse vers le haut pour annuler.
 */
export function HoldToTalk({ onDone, disabled }: Props) {
  const t = useT();
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const state = useAudioRecorderState(recorder, 250);
  const [holding, setHolding] = useState(false);
  const [cancel, setCancel] = useState(false);
  const startedAt = useRef(0);
  const active = useRef(false);
  const cancelRef = useRef(false);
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
      cancelRef.current = false;
      setCancel(false);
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
    if (cancelRef.current) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
      return;
    }
    if (ms < MIN_MS || !recorder.uri) {
      toast(t('messages.voiceTooShort'));
      return;
    }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    onDone(recorder.uri, Math.min(VOICE_MAX_S, ms / 1000));
  };

  const secs = Math.floor((state.durationMillis ?? 0) / 1000);
  const label = !holding
    ? t('messages.holdToTalk')
    : cancel
      ? t('messages.releaseToCancel')
      : `${t('messages.releaseToSend')} · ${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;

  return (
    <View
      style={[styles.pill, holding && styles.pillOn, holding && cancel && styles.pillCancel, disabled && { opacity: 0.5 }]}
      onStartShouldSetResponder={() => !disabled}
      onResponderTerminationRequest={() => false}
      onResponderGrant={() => { begin(); }}
      onResponderMove={(e) => {
        // Position du doigt par rapport au bouton : au-dessus = annuler.
        const next = e.nativeEvent.locationY < CANCEL_DY;
        if (next !== cancelRef.current) {
          cancelRef.current = next;
          setCancel(next);
          Haptics.selectionAsync().catch(() => {});
        }
      }}
      onResponderRelease={() => { finish(); }}
      onResponderTerminate={() => {
        cancelRef.current = true;
        finish();
      }}
      accessibilityRole="button"
      accessibilityLabel={t('messages.holdToTalk')}
    >
      {holding && !cancel ? <View style={styles.dot} /> : null}
      <Text style={[styles.txt, holding && { color: colors.creme }]} numberOfLines={1}>
        {label}
      </Text>
      {holding && !cancel ? <Text style={styles.sub}>{t('messages.slideToCancel')}</Text> : null}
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
  pillCancel: { backgroundColor: colors.corail },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#FF5A5A' },
  txt: { fontFamily: fonts.bodySemiBold, fontSize: 16, color: '#3F3F46' },
  sub: { position: 'absolute', top: -22, fontFamily: fonts.bodyMedium, fontSize: 11, color: colors.texteGris },
});
