import React from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Screen, ThemedText } from '../src/components/ui';
import { colors } from '../src/theme/colors';
import { spacing } from '../src/theme/typography';
import { useT } from '../src/i18n';
import { longDate } from '../src/i18n/format';

const CONTACT = 'support.application1@gmail.com';
// Date de dernière mise à jour (15 décembre 2026), affichée dans la langue choisie.
const UPDATED = new Date(2026, 11, 15);

function P({ children }: { children: React.ReactNode }) {
  return (
    <ThemedText variant="body" color={colors.texteSombre} style={{ marginTop: spacing.sm, lineHeight: 23 }}>
      {children}
    </ThemedText>
  );
}
function H({ children }: { children: React.ReactNode }) {
  return (
    <ThemedText variant="title" style={{ marginTop: spacing.xl }}>
      {children}
    </ThemedText>
  );
}

export default function Confidentialite() {
  const router = useRouter();
  const t = useT();
  return (
    <Screen edges={['top']}>
      <View style={styles.head}>
        <Pressable onPress={() => router.back()} hitSlop={12}>
          <ThemedText variant="bodyMedium" color={colors.corail}>‹ {t('common.back')}</ThemedText>
        </Pressable>
        <ThemedText variant="title">{t('privacy.title')}</ThemedText>
        <View style={{ width: 50 }} />
      </View>

      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: 48 }}>
        <ThemedText variant="body" color={colors.texteGris}>{t('privacy.updated', { date: longDate(UPDATED) })}</ThemedText>

        <P>{t('privacy.intro')}</P>

        <H>{t('privacy.dataTitle')}</H>
        <P>{t('privacy.dataAccount')}</P>
        <P>{t('privacy.dataProfile')}</P>
        <P>{t('privacy.dataContent')}</P>

        <H>{t('privacy.useTitle')}</H>
        <P>{t('privacy.useBody')}</P>

        <H>{t('privacy.shareTitle')}</H>
        <P>{t('privacy.shareBody')}</P>
        <P>{t('privacy.servicesBody')}</P>

        <H>{t('privacy.storageTitle')}</H>
        <P>{t('privacy.storageBody')}</P>

        <H>{t('privacy.locationTitle')}</H>
        <P>{t('privacy.locationBody')}</P>

        <H>{t('privacy.retentionTitle')}</H>
        <P>{t('privacy.retentionBody')}</P>

        <H>{t('privacy.childrenTitle')}</H>
        <P>{t('privacy.childrenBody')}</P>

        <H>{t('privacy.contactTitle')}</H>
        <P>{t('privacy.contactBody', { contact: CONTACT })}</P>
      </ScrollView>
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
});
