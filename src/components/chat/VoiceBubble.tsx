import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { colors } from '../../theme/colors';
import { fonts } from '../../theme/typography';
import { useT } from '../../i18n';

type Props = {
  mine: boolean;
  seconds: number;
  playing: boolean;
  /** Le lien d'écoute n'est pas encore prêt. */
  loading: boolean;
  time: string;
  onPress: () => void;
  /** Appui long : réagir, répondre, supprimer (comme les autres messages). */
  onLongPress?: () => void;
};

/** Ondes du vocal, tournées vers l'expéditeur ; elles clignotent pendant la lecture. */
function Waves({ color, flip }: { color: string; flip: boolean }) {
  return (
    <View style={{ transform: [{ scaleX: flip ? -1 : 1 }] }}>
      <Svg width={20} height={20} viewBox="0 0 20 20" fill="none">
        <Circle cx={4} cy={10} r={1.6} fill={color} />
        <Path d="M8 6.2a5.4 5.4 0 0 1 0 7.6" stroke={color} strokeWidth={1.9} strokeLinecap="round" />
        <Path d="M11.6 3a9.8 9.8 0 0 1 0 14" stroke={color} strokeWidth={1.9} strokeLinecap="round" />
      </Svg>
    </View>
  );
}

/** Bulle d'un message vocal : plus le vocal est long, plus elle est large. */
export function VoiceBubble({ mine, seconds, playing, loading, time, onPress, onLongPress }: Props) {
  const t = useT();
  const fg = mine ? colors.creme : colors.encre;
  const width = Math.min(230, 96 + seconds * 4);
  return (
    <Pressable
      onPress={loading ? undefined : onPress}
      onLongPress={onLongPress}
      delayLongPress={250}
      accessibilityRole="button"
      accessibilityLabel={t('messages.voiceA11y', { count: seconds })}
      style={[styles.bubble, mine ? styles.mine : styles.theirs, { width }]}
    >
      <View style={[styles.row, mine && { flexDirection: 'row-reverse' }]}>
        {loading ? (
          <ActivityIndicator size="small" color={fg} />
        ) : (
          <View style={{ opacity: playing ? 0.55 : 1 }}>
            <Waves color={fg} flip={mine} />
          </View>
        )}
        <Text style={[styles.secs, { color: fg }]}>{seconds}″</Text>
      </View>
      <Text style={[styles.time, { color: mine ? 'rgba(251,246,239,0.7)' : colors.texteGris }]}>{time}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bubble: { borderRadius: 18, paddingHorizontal: 14, paddingTop: 10, paddingBottom: 6 },
  mine: { backgroundColor: colors.prune, borderBottomRightRadius: 6 },
  theirs: { backgroundColor: '#FFFFFF', borderBottomLeftRadius: 6 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  secs: { fontFamily: fonts.bodySemiBold, fontSize: 15 },
  time: { fontFamily: fonts.bodyMedium, fontSize: 10, alignSelf: 'flex-end', marginTop: 2 },
});
