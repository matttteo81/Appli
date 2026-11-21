import React from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Card, Screen, ScreenHeader, ThemedText } from '../../src/components/ui';
import { colors } from '../../src/theme/colors';
import { spacing } from '../../src/theme/typography';
import { useT } from '../../src/i18n';

/** Tout ce qu'on fait ensemble, regroupé au même endroit.
 *  `label` et `sub` sont des clés de traduction (traduites à l'affichage). */
const ACTIVITIES: {
  route: string;
  emoji: string;
  label: string;
  sub: string;
  color: string;
  dark?: boolean;
}[] = [
  { route: '/games', emoji: '🎮', label: 'activities.games', sub: 'activities.gamesSub', color: colors.prune },
  { route: '/ensemble', emoji: '🍿', label: 'activities.cinema', sub: 'activities.cinemaSub', color: colors.corail },
  { route: '/dessin', emoji: '✏️', label: 'activities.drawing', sub: 'activities.drawingSub', color: colors.sauge, dark: true },
  { route: '/amour', emoji: '💞', label: 'activities.loveLanguages', sub: 'activities.loveLanguagesSub', color: colors.ambre, dark: true },
  { route: '/playlist', emoji: '🎵', label: 'activities.playlist', sub: 'activities.playlistSub', color: colors.prune },
];

export default function Activites() {
  const router = useRouter();
  const t = useT();
  return (
    <Screen edges={['top']}>
      <ScreenHeader title={t('activities.title')} subtitle={t('activities.subtitle')} />
      <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.md, paddingBottom: 120 }}>
        {ACTIVITIES.map((a) => (
          <Pressable key={a.route} onPress={() => router.push(a.route as never)}>
            <Card color={a.color}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
                <Text style={{ fontSize: 34 }}>{a.emoji}</Text>
                <View style={{ flex: 1 }}>
                  <ThemedText variant="title" color={a.dark ? colors.encre : colors.creme}>
                    {t(a.label)}
                  </ThemedText>
                  <ThemedText variant="body" color={a.dark ? colors.encre : colors.creme} style={{ opacity: 0.85 }}>
                    {t(a.sub)}
                  </ThemedText>
                </View>
                <Text style={{ fontSize: 22, color: a.dark ? colors.encre : colors.creme }}>›</Text>
              </View>
            </Card>
          </Pressable>
        ))}
      </ScrollView>
    </Screen>
  );
}
