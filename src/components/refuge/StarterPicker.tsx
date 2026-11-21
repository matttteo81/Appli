import React, { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Critter } from './Critter';
import { colors } from '../../theme/colors';
import { fonts, radius, spacing } from '../../theme/typography';
import { STARTERS, type Species } from '../../lib/refuge';
import { useT } from '../../i18n';

/** Tout début du refuge : on choisit ensemble son premier compagnon. */
export function StarterPicker({ onStart }: { onStart: (species: Species, name: string) => Promise<void> }) {
  const t = useT();
  const [chosen, setChosen] = useState<Species | null>(null);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);

  const go = async () => {
    if (!chosen) return;
    setBusy(true);
    try {
      await onStart(chosen, name.trim());
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.wrap}>
      <Text style={styles.title}>{t('refuge.start.title')}</Text>
      <Text style={styles.sub}>{t('refuge.start.subtitle')}</Text>
      <View style={styles.grid}>
        {STARTERS.map((s) => (
          <Pressable
            key={s}
            onPress={() => {
              Haptics.selectionAsync().catch(() => {});
              setChosen(s);
            }}
            style={[styles.card, chosen === s && styles.cardOn]}
          >
            <Critter species={s} color={0} size={92} />
            <Text style={styles.cardTxt}>{t(`refuge.species.${s}.name`)}</Text>
          </Pressable>
        ))}
      </View>
      {chosen ? (
        <View style={{ gap: spacing.sm }}>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder={t('refuge.start.namePlaceholder')}
            placeholderTextColor={colors.texteGris}
            style={styles.input}
            maxLength={24}
          />
          <Pressable onPress={go} disabled={busy} style={styles.btn}>
            {busy ? <ActivityIndicator color={colors.encre} /> : <Text style={styles.btnTxt}>{t('refuge.start.go')}</Text>}
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, padding: spacing.lg, gap: spacing.md, justifyContent: 'center' },
  title: { fontFamily: fonts.displayBold, fontSize: 26, color: colors.encre, textAlign: 'center' },
  sub: { fontFamily: fonts.bodyRegular, fontSize: 15, color: colors.texteGris, textAlign: 'center', lineHeight: 21 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, justifyContent: 'center' },
  card: {
    width: '46%',
    alignItems: 'center',
    paddingVertical: spacing.sm,
    borderRadius: radius.lg,
    backgroundColor: '#E4F3D6',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  cardOn: { borderColor: colors.ambre, backgroundColor: '#FDE8D2' },
  cardTxt: { fontFamily: fonts.bodySemiBold, fontSize: 15, color: colors.encre },
  input: {
    backgroundColor: colors.cremeDoux,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontFamily: fonts.bodyRegular,
    fontSize: 16,
    color: colors.texteSombre,
    borderWidth: 1,
    borderColor: colors.bordure,
  },
  btn: { backgroundColor: colors.ambre, borderRadius: radius.lg, paddingVertical: 14, alignItems: 'center' },
  btnTxt: { fontFamily: fonts.bodyBold, fontSize: 16, color: colors.encre },
});
