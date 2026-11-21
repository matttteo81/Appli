import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Card, Input, ThemedText } from './ui';
import { colors } from '../theme/colors';
import { fonts, radius, spacing } from '../theme/typography';
import { useCoupleTable } from '../hooks/useCoupleTable';
import { useAuth } from '../store/auth';
import { supabase } from '../lib/supabase';
import { dailyQuestionText, questionForToday } from '../lib/questions';
import { useT } from '../i18n';
import type { DailyAnswer } from '../types/db';

/** Carte « Question du jour » : une question par jour, les deux répondent. */
export function QuestionCard() {
  const t = useT();
  const couple = useAuth((s) => s.couple);
  const profile = useAuth((s) => s.profile);
  const partner = useAuth((s) => s.partner);
  const router = useRouter();
  const { rows } = useCoupleTable<DailyAnswer>('daily_answers');

  const { storedText, index, dateKey } = useMemo(() => questionForToday(), []);
  const text = dailyQuestionText(index);
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);

  const mine = rows.find(
    (r) => r.author_id === profile?.id && r.question_date === dateKey,
  );
  const theirs = rows.find(
    (r) => r.author_id === partner?.id && r.question_date === dateKey,
  );

  const submit = async () => {
    const a = draft.trim();
    if (!a || !couple || !profile) return;
    setSaving(true);
    await supabase.from('daily_answers').upsert(
      {
        couple_id: couple.id,
        author_id: profile.id,
        question_date: dateKey,
        question_text: storedText,
        answer: a,
      },
      { onConflict: 'couple_id,author_id,question_date' },
    );
    setDraft('');
    setSaving(false);
  };

  return (
    <Card color={colors.encre}>
      <View style={styles.titleRow}>
        <ThemedText variant="label" color={colors.ambre}>
          {t('question.title')}
        </ThemedText>
        {/* Ta moitié a répondu aujourd'hui et toi pas encore (repart à zéro chaque jour). */}
        {theirs && !mine ? (
          <View
            style={styles.dot}
            accessibilityLabel={t('question.partnerAnswered', { name: partner?.display_name ?? t('common.partner') })}
          >
            <Text style={styles.dotText}>1</Text>
          </View>
        ) : null}
      </View>
      <ThemedText variant="title" color={colors.creme} style={{ marginTop: 6 }}>
        {text}
      </ThemedText>

      {!mine ? (
        <View style={{ marginTop: spacing.md, gap: spacing.sm }}>
          <Input
            placeholder={t('question.placeholder')}
            value={draft}
            onChangeText={setDraft}
            multiline
            style={{ minHeight: 44 }}
          />
          <Pressable
            onPress={submit}
            disabled={saving || draft.trim().length === 0}
            style={[styles.send, draft.trim().length === 0 && { opacity: 0.5 }]}
          >
            <Text style={styles.sendText}>{t('question.answer')}</Text>
          </Pressable>
        </View>
      ) : (
        <View style={{ marginTop: spacing.md, gap: spacing.sm }}>
          <Bubble label={t('common.you')} text={mine.answer} mine />
          {theirs ? (
            <Bubble
              label={partner?.display_name ?? t('common.partner')}
              text={theirs.answer}
            />
          ) : (
            <ThemedText variant="body" color={colors.cremeDoux}>
              {partner?.display_name
                ? t('question.waitingFor', { name: partner.display_name })
                : t('question.waitingForPartner')}
            </ThemedText>
          )}
        </View>
      )}

      {rows.length > 0 ? (
        <Pressable
          onPress={() => router.push('/questions')}
          hitSlop={8}
          style={{ marginTop: spacing.md, alignSelf: 'flex-start' }}
          accessibilityRole="link"
        >
          <ThemedText variant="bodyMedium" color={colors.ambre}>
            {t('question.previous')}
          </ThemedText>
        </Pressable>
      ) : null}
    </Card>
  );
}

function Bubble({
  label,
  text,
  mine,
}: {
  label: string;
  text: string;
  mine?: boolean;
}) {
  return (
    <View style={[styles.bubble, { backgroundColor: mine ? colors.prune : colors.encreDoux }]}>
      <Text style={styles.bubbleLabel}>{label.toUpperCase()}</Text>
      <ThemedText variant="body" color={colors.creme}>
        {text}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 5,
    backgroundColor: '#E5484D',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotText: { fontFamily: fonts.bodyBold, fontSize: 12, color: '#fff', lineHeight: 15 },
  send: {
    backgroundColor: colors.ambre,
    borderRadius: radius.pill,
    paddingVertical: 12,
    alignItems: 'center',
  },
  sendText: { fontFamily: fonts.bodySemiBold, fontSize: 15, color: colors.encre },
  bubble: { borderRadius: radius.md, padding: spacing.md },
  bubbleLabel: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 10,
    letterSpacing: 1,
    color: colors.ambre,
    marginBottom: 3,
  },
});
