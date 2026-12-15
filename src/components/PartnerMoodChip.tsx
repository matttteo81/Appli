import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ThemedText } from './ui';
import { colors } from '../theme/colors';
import { fonts, radius, spacing } from '../theme/typography';
import { pushToPartner } from '../lib/push';
import { toast } from '../store/toast';
import type { Profile } from '../types/db';
import { useT } from '../i18n';
import { moodLabel } from '../lib/moods';

const ASKED_KEY = 'fil_mood_asked_v2';
const DAY_MS = 24 * 60 * 60 * 1000;
/** Délai minimum entre deux demandes, pour que ça reste une attention. */
const ASK_EVERY_MS = 2 * 60 * 60 * 1000;
/** Nombre de phrases de demande (clés moods.askPush.0 … 5). */
const ASK_PHRASES = 6;

/**
 * L'humeur de ta moitié sur l'accueil.
 *
 * Toucher la pastille demande son humeur à ta moitié : elle reçoit une
 * notification (phrase tirée au hasard). Une demande toutes les 2 h au plus.
 */
export function PartnerMoodChip({
  me,
  partner,
}: {
  me: Profile | null;
  partner: Profile | null;
}) {
  const t = useT();
  const [askedAt, setAskedAt] = useState(0);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(ASKED_KEY)
      .then((v) => setAskedAt(Number(v) || 0))
      .catch(() => {});
  }, []);
  const asked = Date.now() - askedAt < ASK_EVERY_MS;

  const updatedAt = partner?.mood_updated_at
    ? new Date(partner.mood_updated_at).getTime()
    : 0;
  const missing = !partner?.mood_emoji;
  const stale = missing || Date.now() - updatedAt > DAY_MS;

  const ask = async () => {
    if (!partner || !me || sending) return;
    if (asked) {
      toast(t('moods.alreadyAsked', { name: partner.display_name }));
      return;
    }
    setSending(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    const i = Math.floor(Math.random() * ASK_PHRASES);
    const { error } = await pushToPartner(
      partner.id,
      t(`moods.askPush.${i}`, { name: me.display_name }),
      t('moods.askPushBody'),
      'mood',
    );
    setSending(false);
    if (error) {
      toast(t('moods.askFailed', { name: partner.display_name }));
      return;
    }
    const now = Date.now();
    setAskedAt(now);
    AsyncStorage.setItem(ASKED_KEY, String(now)).catch(() => {});
    toast(t('moods.askedToast', { name: partner.display_name }));
  };

  return (
    <Pressable
      onPress={ask}
      disabled={!partner}
      style={({ pressed }) => [styles.chip, pressed && { opacity: 0.75 }]}
      accessibilityRole="button"
      accessibilityLabel={partner ? t('moods.askA11y', { name: partner.display_name }) : undefined}
    >
      <Text style={styles.emoji}>{partner?.mood_emoji ?? '🌙'}</Text>
      <View style={{ flex: 1 }}>
        <ThemedText variant="bodyMedium" numberOfLines={1}>
          {moodLabel(partner?.mood_label) ?? t('moods.waiting')}
        </ThemedText>
        <View style={styles.line}>
          <ThemedText variant="label" color={colors.texteGris} numberOfLines={1} style={{ flexShrink: 1 }}>
            {(partner?.display_name ?? t('moods.partnerFallback')).toUpperCase()}
          </ThemedText>
          {partner ? (
            <View style={[styles.ask, (asked || sending) && { opacity: 0.6 }]}>
              <Text style={styles.askText}>
                {sending ? '…' : asked ? '✓' : stale ? (missing ? t('moods.ask') : t('moods.askAgain')) : '💭'}
              </Text>
            </View>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.cremeDoux,
    borderRadius: radius.md,
    paddingVertical: 8,
    paddingHorizontal: 10,
  },
  emoji: { fontSize: 26 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  ask: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: radius.md,
    backgroundColor: colors.ambre,
  },
  askText: { fontFamily: fonts.bodyMedium, fontSize: 11, color: colors.encre },
});
