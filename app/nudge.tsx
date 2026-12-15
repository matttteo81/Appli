import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as Speech from 'expo-speech';
import { useAudioPlayer, setAudioModeAsync } from 'expo-audio';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, skyGradients } from '../src/theme/colors';
import { fonts } from '../src/theme/typography';
import { lang, useT } from '../src/i18n';
import { signMedia } from '../src/lib/privateMedia';

// Attentions envoyées par l'app : le texte stocké en base reste en français
// (identifiant) ; on l'affiche dans la langue de l'app.
const KNOWN: Record<string, string> = {
  'Tu me manques': 'nudge.missYou',
  'Je pense fort à toi': 'nudge.thinkingOfYou',
};

export default function Nudge() {
  const t = useT();
  const router = useRouter();
  const { message, from, audio } = useLocalSearchParams<{
    message?: string;
    from?: string;
    audio?: string;
  }>();
  const known = KNOWN[message ?? 'Tu me manques'];
  const text = known ? t(known) : (message as string);
  // Texte traduit : lu dans la langue de l'app ; sinon (texte libre) en français.
  const voiceLang = known ? lang() : 'fr-FR';
  const hasAudio = !!audio;
  // Le vocal est un fichier privé : on demande d'abord son lien temporaire.
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!audio) return;
    let active = true;
    signMedia([audio])
      .then((s) => { if (active) setAudioUrl(s[audio] ?? null); })
      .catch(() => {});
    return () => { active = false; };
  }, [audio]);

  const scale = useRef(new Animated.Value(0.6)).current;
  const pulse = useRef(new Animated.Value(1)).current;

  // Lecteur audio (utilisé seulement si un message vocal est joint).
  const player = useAudioPlayer(audioUrl ?? undefined);

  useEffect(() => {
    if (audioUrl) {
      // Message vocal : on joue la vraie voix.
      setAudioModeAsync({ playsInSilentMode: true }).catch(() => {});
      player.play();
    } else if (!hasAudio) {
      // Sinon, lecture à voix haute du texte (français).
      Speech.speak(text, { language: voiceLang, pitch: 1.05, rate: 0.95 });
    }

    // Petite animation d'apparition + battement de cœur.
    Animated.spring(scale, {
      toValue: 1,
      friction: 5,
      useNativeDriver: true,
    }).start();
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1.12,
          duration: 600,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 1,
          duration: 600,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ]),
    ).start();

    return () => {
      Speech.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, audioUrl]);

  const replay = () => {
    if (audioUrl) {
      player.seekTo(0);
      player.play();
    } else if (!hasAudio) {
      Speech.speak(text, { language: voiceLang });
    }
  };

  const close = () => {
    Speech.stop();
    router.back();
  };

  return (
    <LinearGradient colors={skyGradients.crepuscule} style={styles.container}>
      <Animated.View style={{ alignItems: 'center', transform: [{ scale }] }}>
        <Animated.Text style={[styles.heart, { transform: [{ scale: pulse }] }]}>
          💛
        </Animated.Text>
        {from ? <Text style={styles.from}>{t('nudge.from', { name: from })}</Text> : null}
        <Text style={styles.message}>{text}</Text>
        {hasAudio ? (
          <Text style={styles.voiceTag}>{t('nudge.voiceTag')}</Text>
        ) : null}
      </Animated.View>

      <Pressable style={styles.replay} onPress={replay}>
        <Text style={styles.replayText}>
          {hasAudio ? t('nudge.replayVoice') : t('nudge.replay')}
        </Text>
      </Pressable>

      <Pressable style={styles.close} onPress={close}>
        <Text style={styles.closeText}>{t('common.close')}</Text>
      </Pressable>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
  },
  heart: { fontSize: 120, marginBottom: 24 },
  from: {
    fontFamily: fonts.bodyMedium,
    fontSize: 18,
    color: colors.encre,
    marginBottom: 8,
    opacity: 0.8,
  },
  message: {
    fontFamily: fonts.displaySemiBold,
    fontSize: 36,
    color: colors.encre,
    textAlign: 'center',
    lineHeight: 42,
  },
  voiceTag: {
    fontFamily: fonts.bodyMedium,
    fontSize: 15,
    color: colors.encre,
    opacity: 0.7,
    marginTop: 12,
  },
  replay: {
    position: 'absolute',
    bottom: 120,
    backgroundColor: 'rgba(27,27,58,0.15)',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 999,
  },
  replayText: { fontFamily: fonts.bodyMedium, fontSize: 16, color: colors.encre },
  close: {
    position: 'absolute',
    bottom: 56,
    backgroundColor: colors.encre,
    paddingHorizontal: 40,
    paddingVertical: 14,
    borderRadius: 999,
  },
  closeText: { fontFamily: fonts.bodySemiBold, fontSize: 16, color: colors.creme },
});
