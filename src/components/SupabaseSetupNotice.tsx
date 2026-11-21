import React from 'react';
import { ScrollView, View } from 'react-native';
import { Screen, ThemedText, Card } from './ui';
import { colors } from '../theme/colors';
import { fonts, spacing } from '../theme/typography';
import { Text } from 'react-native';
import { useT } from '../i18n';

/**
 * S'affiche tant que le fichier .env n'est pas rempli.
 * Guide l'utilisateur pour brancher Supabase.
 */
export function SupabaseSetupNotice() {
  const t = useT();
  return (
    <Screen background={colors.encre}>
      <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}>
        <ThemedText variant="display" color={colors.ambre}>
          {t('setup.title')}
        </ThemedText>
        <ThemedText variant="body" color={colors.creme}>
          {t('setup.intro')}
        </ThemedText>

        <Card color={colors.encreDoux}>
          <Step n={1} text={t('setup.step1')} />
          <Step n={2} text={t('setup.step2')} />
          <Step n={3} text={t('setup.step3')} />
          <Step n={4} text={t('setup.step4')} />
          <Step n={5} text={t('setup.step5')} />
        </Card>

        <Card color={colors.encreDoux}>
          <ThemedText variant="label" color={colors.sauge}>
            .env
          </ThemedText>
          <Text
            style={{
              fontFamily: fonts.mono,
              color: colors.creme,
              fontSize: 13,
              marginTop: 6,
            }}
          >
            EXPO_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co{'\n'}
            EXPO_PUBLIC_SUPABASE_ANON_KEY=eyJhbGciOi...
          </Text>
        </Card>
      </ScrollView>
    </Screen>
  );
}

function Step({ n, text }: { n: number; text: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: 10, marginBottom: 10 }}>
      <View
        style={{
          width: 24,
          height: 24,
          borderRadius: 12,
          backgroundColor: colors.ambre,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Text style={{ fontFamily: fonts.bodyBold, color: colors.encre }}>
          {n}
        </Text>
      </View>
      <ThemedText variant="body" color={colors.creme} style={{ flex: 1 }}>
        {text}
      </ThemedText>
    </View>
  );
}
