import React, { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ThemedText } from '../src/components/ui';
import { colors } from '../src/theme/colors';
import { radius, spacing } from '../src/theme/typography';
import { useAuth } from '../src/store/auth';
import { supabase } from '../src/lib/supabase';
import { languageFlag } from '../src/lib/languages';
import { levelInfo } from '../src/lib/gamification';

type Row = {
  id: string;
  display_name: string;
  avatar_emoji: string;
  native_langs: string[];
  xp: number;
};

export default function LeaderboardScreen() {
  const router = useRouter();
  const me = useAuth((s) => s.profile);
  const [rows, setRows] = useState<Row[]>([]);
  const [myRank, setMyRank] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const { data } = await supabase
        .from('profiles')
        .select('id, display_name, avatar_emoji, native_langs, xp')
        .eq('onboarded', true)
        .eq('shadow_banned', false)
        .order('xp', { ascending: false })
        .limit(50);
      setRows((data as Row[]) ?? []);

      if (me) {
        const { count } = await supabase
          .from('profiles')
          .select('id', { count: 'exact', head: true })
          .eq('onboarded', true)
          .eq('shadow_banned', false)
          .gt('xp', me.xp ?? 0);
        setMyRank((count ?? 0) + 1);
      }
      setLoading(false);
    })();
  }, [me?.id]);

  const medal = (i: number) => (i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `${i + 1}`);

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} hitSlop={12}>
          <ThemedText style={{ fontSize: 24 }}>‹</ThemedText>
        </Pressable>
        <ThemedText variant="title" color={colors.encre}>🏆 Classement</ThemedText>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.bleu} size="large" />
        </View>
      ) : (
        <FlatList
          data={rows}
          keyExtractor={(r) => r.id}
          contentContainerStyle={{ padding: spacing.lg, gap: spacing.sm }}
          ListHeaderComponent={
            me ? (
              <View style={styles.meCard}>
                <ThemedText variant="label" color="#EAF1FF">TA POSITION</ThemedText>
                <View style={styles.meRow}>
                  <ThemedText variant="display" color="#FFFFFF">
                    {myRank ? `#${myRank}` : '—'}
                  </ThemedText>
                  <View style={{ flex: 1 }}>
                    <ThemedText variant="bodyMedium" color="#FFFFFF">{me.display_name}</ThemedText>
                    <ThemedText variant="label" color="#EAF1FF">
                      Niv. {levelInfo(me.xp ?? 0).level} · {me.xp ?? 0} XP
                    </ThemedText>
                  </View>
                </View>
              </View>
            ) : null
          }
          renderItem={({ item, index }) => {
            const mine = item.id === me?.id;
            return (
              <View style={[styles.row, mine && styles.rowMine]}>
                <ThemedText variant="title" color={index < 3 ? colors.encre : colors.texteGris} style={styles.rank}>
                  {medal(index)}
                </ThemedText>
                <View style={styles.avatar}>
                  <ThemedText style={{ fontSize: 22 }}>{item.avatar_emoji}</ThemedText>
                </View>
                <View style={{ flex: 1 }}>
                  <ThemedText variant="bodyMedium" color={colors.encre} numberOfLines={1}>
                    {item.display_name} {(item.native_langs ?? []).map((c) => languageFlag(c)).join('')}
                  </ThemedText>
                  <ThemedText variant="label" color={colors.texteGris}>
                    Niv. {levelInfo(item.xp ?? 0).level}
                  </ThemedText>
                </View>
                <ThemedText variant="bodyMedium" color={colors.bleu}>{item.xp ?? 0} XP</ThemedText>
              </View>
            );
          }}
        />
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
  meCard: {
    backgroundColor: colors.bleu,
    borderRadius: radius.lg,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  meRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginTop: 4 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.carte,
    borderRadius: radius.md,
    padding: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  rowMine: { borderWidth: 1.5, borderColor: colors.bleu },
  rank: { width: 34, textAlign: 'center' },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.cremeDoux,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
