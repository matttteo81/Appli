import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ThemedText } from '../../src/components/ui';
import { colors } from '../../src/theme/colors';
import { fonts, radius, spacing } from '../../src/theme/typography';
import { useAuth } from '../../src/store/auth';
import { supabase } from '../../src/lib/supabase';
import { languageFlag, languageName } from '../../src/lib/languages';
import { translateText } from '../../src/lib/translate';
import { XP } from '../../src/lib/gamification';
import type { Moment, MomentComment } from '../../src/types/db';

type CommentRow = MomentComment & { author_name: string; author_emoji: string };

export default function MomentScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const me = useAuth((s) => s.profile);
  const registerActivity = useAuth((s) => s.registerActivity);
  const [moment, setMoment] = useState<(Moment & { author_name: string; author_emoji: string }) | null>(null);
  const [comments, setComments] = useState<CommentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState('');
  const [isCorrection, setIsCorrection] = useState(false);
  const [translation, setTranslation] = useState<string | null>(null);
  const listRef = useRef<FlatList<CommentRow>>(null);

  const myNative = me?.native_langs?.[0] ?? 'fr';

  const loadComments = useCallback(async () => {
    const { data } = await supabase
      .from('moment_comments')
      .select('*, profiles!moment_comments_author_id_fkey(display_name, avatar_emoji)')
      .eq('moment_id', id)
      .order('created_at', { ascending: true });
    setComments(
      ((data ?? []) as any[]).map((c) => ({
        id: c.id,
        moment_id: c.moment_id,
        author_id: c.author_id,
        body: c.body,
        is_correction: c.is_correction,
        created_at: c.created_at,
        author_name: c.profiles?.display_name ?? 'Apprenant·e',
        author_emoji: c.profiles?.avatar_emoji ?? '🙂',
      })),
    );
  }, [id]);

  useEffect(() => {
    (async () => {
      const { data } = await supabase
        .from('moments')
        .select('*, profiles!moments_author_id_fkey(display_name, avatar_emoji)')
        .eq('id', id)
        .maybeSingle();
      if (data) {
        const m = data as any;
        setMoment({
          id: m.id,
          author_id: m.author_id,
          body: m.body,
          lang: m.lang,
          created_at: m.created_at,
          author_name: m.profiles?.display_name ?? 'Apprenant·e',
          author_emoji: m.profiles?.avatar_emoji ?? '🙂',
        });
      }
      await loadComments();
      setLoading(false);
    })();
  }, [id, loadComments]);

  useEffect(() => {
    const channel = supabase
      .channel(`moment-${id}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'moment_comments', filter: `moment_id=eq.${id}` },
        () => loadComments(),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [id, loadComments]);

  const send = useCallback(async () => {
    const body = text.trim();
    if (!body || !me) return;
    setText('');
    const corr = isCorrection;
    setIsCorrection(false);
    await supabase.from('moment_comments').insert({
      moment_id: id,
      author_id: me.id,
      body,
      is_correction: corr,
    });
    registerActivity(corr ? XP.correction : XP.reply);
    await loadComments();
  }, [text, me, isCorrection, id, loadComments, registerActivity]);

  const doTranslate = async () => {
    if (!moment) return;
    if (translation) {
      setTranslation(null);
      return;
    }
    const out = await translateText(moment.body, myNative);
    setTranslation(out ?? '— traduction indisponible —');
  };

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} hitSlop={12}>
          <ThemedText style={{ fontSize: 24 }}>‹</ThemedText>
        </Pressable>
        <ThemedText variant="title" color={colors.encre}>Moment</ThemedText>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.bleu} size="large" />
        </View>
      ) : (
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <FlatList
            ref={listRef}
            data={comments}
            keyExtractor={(c) => c.id}
            contentContainerStyle={{ padding: spacing.md, gap: spacing.sm, paddingBottom: spacing.md }}
            ListHeaderComponent={
              moment ? (
                <View style={styles.momentCard}>
                  <View style={styles.cardHead}>
                    <View style={styles.avatar}>
                      <ThemedText style={{ fontSize: 24 }}>{moment.author_emoji}</ThemedText>
                    </View>
                    <View style={{ flex: 1 }}>
                      <ThemedText variant="bodyMedium" color={colors.encre}>{moment.author_name}</ThemedText>
                      <ThemedText variant="label" color={colors.texteGris}>
                        {moment.lang ? `${languageFlag(moment.lang)} ${languageName(moment.lang)}` : ''}
                      </ThemedText>
                    </View>
                  </View>
                  <ThemedText variant="body" color={colors.texteSombre} style={{ marginTop: spacing.sm, fontSize: 17 }}>
                    {moment.body}
                  </ThemedText>
                  {translation ? (
                    <ThemedText variant="body" color={colors.prune} style={styles.translation}>{translation}</ThemedText>
                  ) : null}
                  <Pressable onPress={doTranslate} hitSlop={6} style={{ marginTop: 6 }}>
                    <ThemedText variant="label" color={colors.prune}>
                      {translation ? '🌐 Masquer' : '🌐 Traduire'}
                    </ThemedText>
                  </Pressable>
                  <ThemedText variant="label" color={colors.texteGris} style={{ marginTop: spacing.md }}>
                    CORRECTIONS & RÉPONSES
                  </ThemedText>
                </View>
              ) : null
            }
            renderItem={({ item }) => (
              <View style={[styles.comment, item.is_correction && styles.correction]}>
                <View style={styles.cardHead}>
                  <View style={styles.avatarSm}>
                    <ThemedText style={{ fontSize: 18 }}>{item.author_emoji}</ThemedText>
                  </View>
                  <ThemedText variant="label" color={colors.encre}>
                    {item.author_name}{item.is_correction ? '  ✏️ Correction' : ''}
                  </ThemedText>
                </View>
                <ThemedText variant="body" color={colors.texteSombre} style={{ marginTop: 4 }}>
                  {item.body}
                </ThemedText>
              </View>
            )}
          />

          <View style={styles.composer}>
            <Pressable
              onPress={() => setIsCorrection((v) => !v)}
              style={[styles.corrToggle, isCorrection && styles.corrToggleOn]}
            >
              <ThemedText variant="label" color={isCorrection ? '#FFFFFF' : colors.texteGris}>✏️</ThemedText>
            </Pressable>
            <TextInput
              style={styles.input}
              value={text}
              onChangeText={setText}
              placeholder={isCorrection ? 'Propose une correction…' : 'Répondre…'}
              placeholderTextColor={colors.texteGris}
              multiline
            />
            <Pressable style={styles.sendBtn} onPress={send}>
              <ThemedText style={{ fontSize: 18 }}>➤</ThemedText>
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.fond },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.bordure,
  },
  momentCard: {
    backgroundColor: colors.carte,
    borderRadius: radius.lg,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  avatar: {
    width: 44, height: 44, borderRadius: 22,
    backgroundColor: colors.cremeDoux, alignItems: 'center', justifyContent: 'center',
  },
  avatarSm: {
    width: 30, height: 30, borderRadius: 15,
    backgroundColor: colors.cremeDoux, alignItems: 'center', justifyContent: 'center',
  },
  translation: {
    marginTop: 6, paddingTop: 6, borderTopWidth: 1, borderTopColor: colors.bordure, fontStyle: 'italic',
  },
  comment: {
    backgroundColor: colors.carte,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  correction: {
    backgroundColor: 'rgba(35,193,107,0.10)',
    borderWidth: 1,
    borderColor: 'rgba(35,193,107,0.3)',
  },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.sm,
    padding: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.bordure,
    backgroundColor: colors.fond,
  },
  corrToggle: {
    width: 46, height: 46, borderRadius: 23,
    borderWidth: 1.5, borderColor: colors.bordure,
    alignItems: 'center', justifyContent: 'center',
  },
  corrToggleOn: { backgroundColor: colors.vert, borderColor: colors.vert },
  input: {
    flex: 1,
    maxHeight: 120,
    backgroundColor: colors.carte,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    fontFamily: fonts.bodyRegular,
    fontSize: 16,
    color: colors.texteSombre,
    borderWidth: 1,
    borderColor: colors.bordure,
  },
  sendBtn: {
    width: 46, height: 46, borderRadius: 23,
    backgroundColor: colors.bleu, alignItems: 'center', justifyContent: 'center',
  },
});
