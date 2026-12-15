import React, { useState } from 'react';
import { Alert } from 'react-native';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { EmptyState, Input, Screen, ThemedText } from '../src/components/ui';
import { colors } from '../src/theme/colors';
import { fonts, radius, spacing } from '../src/theme/typography';
import { useCoupleTable } from '../src/hooks/useCoupleTable';
import { useAuth } from '../src/store/auth';
import { supabase } from '../src/lib/supabase';
import { pushToPartner } from '../src/lib/push';
import type { ReunionTask } from '../src/types/db';
import { useT } from '../src/i18n';

/** Quelques idées pour démarrer la liste (ajoutées d'un tap) : `reunion.suggestion.<i>`. */
const SUGGESTIONS = [0, 1, 2, 3, 4, 5];

export default function Retrouvailles() {
  const router = useRouter();
  const t = useT();
  const couple = useAuth((s) => s.couple);
  const profile = useAuth((s) => s.profile);
  const partner = useAuth((s) => s.partner);
  const { rows, loading, reload } = useCoupleTable<ReunionTask>('reunion_tasks', 'created_at', true);
  const [refreshing, setRefreshing] = useState(false);
  const [text, setText] = useState('');
  const [adding, setAdding] = useState(false);

  const onRefresh = async () => { setRefreshing(true); await reload(); setRefreshing(false); };

  const sorted = [...rows].sort((a, b) => Number(a.done) - Number(b.done));
  const todo = rows.filter((t) => !t.done).length;

  const add = async (value?: string) => {
    const v = (value ?? text).trim();
    if (!v || !couple || !profile || adding) return;
    setAdding(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    const { error } = await supabase.from('reunion_tasks').insert({ couple_id: couple.id, author_id: profile.id, text: v });
    setAdding(false);
    if (error) {
      Alert.alert(t('common.oops'), error.message);
      return;
    }
    if (!value) setText('');
    // On relit tout de suite : sans ça la tâche n'apparaissait qu'au prochain
    // passage du temps réel et on croyait que l'ajout n'avait pas marché.
    reload();
    pushToPartner(partner?.id, `🧳 ${profile.display_name}`, t('reunion.pushBody', { text: v }));
  };

  const toggle = async (task: ReunionTask) => {
    if (!profile) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    await supabase
      .from('reunion_tasks')
      .update({
        done: !task.done,
        done_by: !task.done ? profile.id : null,
        done_at: !task.done ? new Date().toISOString() : null,
      })
      .eq('id', task.id);
    reload();
  };

  const remove = (task: ReunionTask) => {
    Alert.alert(t('reunion.deleteConfirm'), task.text, [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: async () => {
          await supabase.from('reunion_tasks').delete().eq('id', task.id);
          reload();
        },
      },
    ]);
  };

  return (
    <Screen edges={['top']}>
      <View style={styles.head}>
        <Pressable onPress={() => router.back()} hitSlop={12}>
          <ThemedText variant="bodyMedium" color={colors.corail}>‹ {t('common.back')}</ThemedText>
        </Pressable>
        <ThemedText variant="title">{t('reunion.title')} 🧳</ThemedText>
        <View style={{ width: 50 }} />
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
        {loading ? (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
            <ActivityIndicator color={colors.prune} />
          </View>
        ) : rows.length === 0 ? (
          <FlatList
            data={SUGGESTIONS}
            keyExtractor={(s) => String(s)}
            contentContainerStyle={{ padding: spacing.lg, gap: spacing.sm }}
            ListHeaderComponent={
              <View style={{ marginBottom: spacing.md }}>
                <EmptyState
                  emoji="🧳"
                  title={t('reunion.emptyTitle')}
                  subtitle={t('reunion.emptySubtitle')}
                />
                <ThemedText variant="label" color={colors.texteGris} style={{ marginTop: spacing.lg }}>
                  {t('reunion.ideasToStart')}
                </ThemedText>
              </View>
            }
            renderItem={({ item }) => (
              <Pressable onPress={() => add(t(`reunion.suggestion.${item}`))} style={styles.suggestion}>
                <ThemedText variant="body">{t(`reunion.suggestion.${item}`)}</ThemedText>
                <Text style={{ fontSize: 20, color: colors.corail }}>＋</Text>
              </Pressable>
            )}
          />
        ) : (
          <FlatList
            data={sorted}
            keyExtractor={(t) => t.id}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.prune} />}
            contentContainerStyle={{ padding: spacing.lg, gap: spacing.sm, paddingBottom: 20 }}
            ListHeaderComponent={
              <ThemedText variant="label" color={colors.texteGris} style={{ marginBottom: spacing.sm }}>
                {t('reunion.todoCount', { n: todo })} · {t('reunion.readyCount', { count: rows.length - todo })}
              </ThemedText>
            }
            renderItem={({ item }) => (
              <Pressable onPress={() => toggle(item)} onLongPress={() => remove(item)} style={[styles.row, item.done && styles.rowDone]}>
                <View style={[styles.check, item.done && styles.checkOn]}>
                  {item.done ? <Text style={styles.checkMark}>✓</Text> : null}
                </View>
                <ThemedText
                  variant="body"
                  color={item.done ? colors.texteGris : colors.texteSombre}
                  style={[{ flex: 1 }, item.done && styles.strike]}
                >
                  {item.text}
                </ThemedText>
                {item.done && item.done_by ? (
                  <Text style={styles.by}>{item.done_by === profile?.id ? t('reunion.you') : partner?.display_name ?? '❤'}</Text>
                ) : null}
                <Pressable
                  onPress={() => remove(item)}
                  hitSlop={10}
                  style={styles.del}
                  accessibilityRole="button"
                  accessibilityLabel={t('common.delete')}
                >
                  <Text style={styles.delTxt}>✕</Text>
                </Pressable>
              </Pressable>
            )}
          />
        )}

        <View style={styles.inputBar}>
          <Input placeholder={t('reunion.inputPlaceholder')} value={text} onChangeText={setText} style={{ flex: 1 }} onSubmitEditing={() => add()} />
          <Pressable onPress={() => add()} disabled={!text.trim() || adding} style={[styles.add, (!text.trim() || adding) && { opacity: 0.4 }]}>
            {adding ? <ActivityIndicator color={colors.encre} /> : <Text style={{ fontSize: 24, color: colors.encre }}>＋</Text>}
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  suggestion: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderRadius: radius.md,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.bordure,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: '#FFFFFF',
    borderRadius: radius.md,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.bordure,
  },
  rowDone: { backgroundColor: colors.cremeDoux },
  check: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 2,
    borderColor: colors.ambre,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkOn: { backgroundColor: colors.ambre },
  checkMark: { color: colors.encre, fontFamily: fonts.bodyBold, fontSize: 15 },
  strike: { textDecorationLine: 'line-through' },
  by: { fontFamily: fonts.bodyMedium, fontSize: 11, color: colors.ambre },
  del: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.cremeDoux,
  },
  delTxt: { fontSize: 13, color: colors.texteGris, fontFamily: fonts.bodySemiBold },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    paddingBottom: spacing.lg,
    backgroundColor: colors.creme,
    borderTopWidth: 1,
    borderTopColor: colors.bordure,
  },
  add: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.ambre,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
