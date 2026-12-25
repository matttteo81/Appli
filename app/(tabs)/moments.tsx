import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { EmptyState, Screen, ScreenHeader, ThemedText } from '../../src/components/ui';
import { colors } from '../../src/theme/colors';
import { fonts, radius, spacing } from '../../src/theme/typography';
import { useAuth } from '../../src/store/auth';
import { supabase } from '../../src/lib/supabase';
import { languageFlag, languageName } from '../../src/lib/languages';
import { XP } from '../../src/lib/gamification';

type MomentRow = {
  id: string;
  author_id: string;
  body: string;
  lang: string | null;
  created_at: string;
  author_name: string;
  author_emoji: string;
  count: number;
};

export default function MomentsScreen() {
  const router = useRouter();
  const me = useAuth((s) => s.profile);
  const registerActivity = useAuth((s) => s.registerActivity);
  const [moments, setMoments] = useState<MomentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [draft, setDraft] = useState('');
  const [posting, setPosting] = useState(false);

  const practiceLang = me?.learning_langs?.[0]?.code ?? me?.native_langs?.[0] ?? 'en';

  const load = useCallback(async () => {
    const { data } = await supabase
      .from('moments')
      .select('*, profiles!moments_author_id_fkey(display_name, avatar_emoji)')
      .order('created_at', { ascending: false })
      .limit(80);
    const list = (data ?? []) as any[];
    const ids = list.map((m) => m.id);
    const counts = new Map<string, number>();
    if (ids.length) {
      const { data: cs } = await supabase
        .from('moment_comments')
        .select('moment_id')
        .in('moment_id', ids);
      (cs ?? []).forEach((c) => counts.set(c.moment_id, (counts.get(c.moment_id) ?? 0) + 1));
    }
    setMoments(
      list.map((m) => ({
        id: m.id,
        author_id: m.author_id,
        body: m.body,
        lang: m.lang,
        created_at: m.created_at,
        author_name: m.profiles?.display_name ?? 'Apprenant·e',
        author_emoji: m.profiles?.avatar_emoji ?? '🙂',
        count: counts.get(m.id) ?? 0,
      })),
    );
  }, []);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      load().finally(() => setLoading(false));
    }, [load]),
  );

  useEffect(() => {
    const channel = supabase
      .channel('moments-feed')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'moments' }, () => load())
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [load]);

  const publish = useCallback(async () => {
    const body = draft.trim();
    if (!body || !me || posting) return;
    setPosting(true);
    try {
      const { error } = await supabase
        .from('moments')
        .insert({ author_id: me.id, body, lang: practiceLang });
      if (!error) {
        setDraft('');
        registerActivity(XP.moment);
        await load();
      }
    } finally {
      setPosting(false);
    }
  }, [draft, me, posting, practiceLang, load, registerActivity]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  return (
    <Screen>
      <ScreenHeader title="Moments" subtitle="Écris, fais-toi corriger par des natifs" />

      <View style={styles.compose}>
        <TextInput
          style={styles.input}
          value={draft}
          onChangeText={setDraft}
          placeholder={`Écris quelque chose en ${languageName(practiceLang)}…`}
          placeholderTextColor={colors.texteGris}
          multiline
        />
        <View style={styles.composeRow}>
          <ThemedText variant="label" color={colors.texteGris}>
            {languageFlag(practiceLang)} {languageName(practiceLang)}
          </ThemedText>
          <Pressable
            style={[styles.postBtn, (!draft.trim() || posting) && { opacity: 0.5 }]}
            onPress={publish}
            disabled={!draft.trim() || posting}
          >
            <ThemedText variant="bodyMedium" color="#FFFFFF">
              {posting ? '…' : 'Publier'}
            </ThemedText>
          </Pressable>
        </View>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.bleu} size="large" />
        </View>
      ) : moments.length === 0 ? (
        <EmptyState
          emoji="📝"
          title="Aucun moment"
          subtitle="Sois le premier à publier — un mot, une phrase, une question dans ta langue cible."
        />
      ) : (
        <FlatList
          data={moments}
          keyExtractor={(m) => m.id}
          contentContainerStyle={{ padding: spacing.lg, paddingTop: spacing.sm, gap: spacing.md, paddingBottom: 120 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.bleu} />}
          renderItem={({ item }) => (
            <Pressable style={styles.card} onPress={() => router.push(`/moment/${item.id}`)}>
              <View style={styles.cardHead}>
                <View style={styles.avatar}>
                  <ThemedText style={{ fontSize: 22 }}>{item.author_emoji}</ThemedText>
                </View>
                <View style={{ flex: 1 }}>
                  <ThemedText variant="bodyMedium" color={colors.encre}>{item.author_name}</ThemedText>
                  <ThemedText variant="label" color={colors.texteGris}>
                    {item.lang ? `${languageFlag(item.lang)} ${languageName(item.lang)}` : ''} · {timeAgo(item.created_at)}
                  </ThemedText>
                </View>
              </View>
              <ThemedText variant="body" color={colors.texteSombre} style={{ marginTop: spacing.sm }}>
                {item.body}
              </ThemedText>
              <ThemedText variant="label" color={colors.bleu} style={{ marginTop: spacing.sm }}>
                💬 {item.count > 0 ? `${item.count} correction${item.count > 1 ? 's' : ''}/réponse${item.count > 1 ? 's' : ''}` : 'Corriger / répondre'}
              </ThemedText>
            </Pressable>
          )}
        />
      )}
    </Screen>
  );
}

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const min = Math.floor(diff / 60000);
  if (min < 1) return 'maintenant';
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} h`;
  return `${Math.floor(h / 24)} j`;
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  compose: {
    marginHorizontal: spacing.lg,
    marginTop: spacing.sm,
    backgroundColor: colors.carte,
    borderRadius: radius.lg,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.bordure,
  },
  input: {
    minHeight: 44,
    maxHeight: 120,
    fontFamily: fonts.bodyRegular,
    fontSize: 15,
    color: colors.texteSombre,
    textAlignVertical: 'top',
  },
  composeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.sm,
  },
  postBtn: {
    backgroundColor: colors.bleu,
    paddingHorizontal: spacing.lg,
    paddingVertical: 9,
    borderRadius: radius.pill,
  },
  card: {
    backgroundColor: colors.carte,
    borderRadius: radius.lg,
    padding: spacing.md,
    shadowColor: '#0B1B3A',
    shadowOpacity: 0.06,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 8 },
    elevation: 2,
  },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.cremeDoux,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
