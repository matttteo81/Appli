import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ThemedText } from './ui';
import { colors } from '../theme/colors';
import { fonts, radius, spacing } from '../theme/typography';
import { pushToPartner } from '../lib/push';
import { toast } from '../store/toast';
import type { Profile } from '../types/db';
import { useT } from '../i18n';
import { moodLabel } from '../lib/moods';

const ASKED_KEY = 'fil_mood_asked_v1';
const DAY_MS = 24 * 60 * 60 * 1000;

function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

/**
 * L'humeur de ta moitié sur l'accueil.
 *
 * Quand elle n'a pas (ou plus depuis 24 h) donné son humeur, un bouton permet
 * de la lui demander : elle reçoit une notification. Une seule demande par
 * jour, pour que ça reste une attention et pas une relance.
 */
export function PartnerMoodChip({
  me,
  partner,
}: {
  me: Profile | null;
  partner: Profile | null;
}) {
  const t = useT();
  const [asked, setAsked] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(ASKED_KEY)
      .then((v) => setAsked(v === todayKey()))
      .catch(() => {});
  }, []);

  const updatedAt = partner?.mood_updated_at
    ? new Date(partner.mood_updated_at).getTime()
    : 0;
  const missing = !partner?.mood_emoji;
  const stale = missing || Date.now() - updatedAt > DAY_MS;

  const ask = async () => {
    if (!partner || !me || asked) return;
    setAsked(true);
    AsyncStorage.setItem(ASKED_KEY, todayKey()).catch(() => {});
    await pushToPartner(
      partner.id,
      `💭 ${me.display_name}`,
      t('moods.askPushBody'),
      'mood',
    );
    toast(t('moods.askedToast', { name: partner.display_name }));
  };

  return (
    <View style={styles.chip}>
      <Text style={styles.emoji}>{partner?.mood_emoji ?? '🌙'}</Text>
      <View style={{ flex: 1 }}>
        <ThemedText variant="bodyMedium" numberOfLines={1}>
          {moodLabel(partner?.mood_label) ?? t('moods.waiting')}
        </ThemedText>
        <View style={styles.line}>
          <ThemedText variant="label" color={colors.texteGris} numberOfLines={1} style={{ flexShrink: 1 }}>
            {(partner?.display_name ?? t('moods.partnerFallback')).toUpperCase()}
          </ThemedText>
          {partner && stale ? (
            <Pressable
              onPress={ask}
              disabled={asked}
              hitSlop={10}
              style={[styles.ask, asked && { opacity: 0.6 }]}
              accessibilityRole="button"
              accessibilityLabel={t('moods.askA11y', { name: partner.display_name })}
            >
              <Text style={styles.askText}>{asked ? '✓' : missing ? t('moods.ask') : t('moods.askAgain')}</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    </View>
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
