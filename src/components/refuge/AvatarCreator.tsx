import React, { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Avatar } from './Avatar';
import { colors } from '../../theme/colors';
import { fonts, radius, spacing } from '../../theme/typography';
import {
  EYE_STYLES,
  HAIR_BY_BODY,
  HAIR_COLORS,
  OUTFIT_COLORS,
  OUTFITS,
  SKINS,
  randomLook,
  type Look,
} from '../../lib/refuge';
import { useT } from '../../i18n';
import { useTabBarSpace } from '../../theme/tabBar';

/** Création (ou retouche) de son petit personnage. */
export function AvatarCreator({
  initial,
  onSave,
  onCancel,
}: {
  initial: Look;
  onSave: (look: Look) => Promise<void> | void;
  onCancel?: () => void;
}) {
  const t = useT();
  const [look, setLook] = useState<Look>(initial);
  const [saving, setSaving] = useState(false);
  // La barre d'onglets flotte par-dessus l'écran : on garde les boutons au-dessus.
  const tabSpace = useTabBarSpace();
  const setBody = (b: Look['body']) => {
    Haptics.selectionAsync().catch(() => {});
    setLook((l) => {
      if (l.body === b) return l;
      // Chaque silhouette a ses coiffures : on prend celle du même rang.
      const idx = Math.max(0, HAIR_BY_BODY[l.body].indexOf(l.hair));
      return { ...l, body: b, hair: HAIR_BY_BODY[b][idx] ?? HAIR_BY_BODY[b][0] };
    });
  };
  const set = <K extends keyof Look>(key: K, v: Look[K]) => {
    Haptics.selectionAsync().catch(() => {});
    setLook((l) => ({ ...l, [key]: v }));
  };

  const save = async () => {
    setSaving(true);
    try {
      await onSave(look);
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.wrap}>
      <Text style={styles.title}>{t('refuge.avatar.title')}</Text>
      <Text style={styles.sub}>{t('refuge.avatar.subtitle')}</Text>
      <View style={styles.stage}>
        <Avatar look={look} size={118} wave />
        <Pressable onPress={() => setLook(randomLook())} style={styles.dice} accessibilityLabel={t('refuge.avatar.random')}>
          <Text style={{ fontSize: 22 }}>🎲</Text>
        </Pressable>
      </View>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ gap: spacing.md, paddingBottom: spacing.lg }}>
        <Section label={t('refuge.avatar.body')}>
          {(['m', 'f'] as const).map((b) => (
            <Chip key={b} on={look.body === b} onPress={() => setBody(b)} label={t(`refuge.avatar.body_${b}`)} />
          ))}
        </Section>

        <Section label={t('refuge.avatar.skin')}>
          {SKINS.map((c, i) => (
            <Swatch key={c} color={c} on={look.skin === i} onPress={() => set('skin', i)} />
          ))}
        </Section>

        <Section label={t('refuge.avatar.hair')}>
          {HAIR_BY_BODY[look.body].map((h) => (
            <Pressable key={h} onPress={() => set('hair', h)} style={[styles.thumb, look.hair === h && styles.thumbOn]}>
              <Avatar look={{ ...look, hair: h }} size={40} />
            </Pressable>
          ))}
        </Section>

        <Section label={t('refuge.avatar.hairColor')}>
          {HAIR_COLORS.map((c, i) => (
            <Swatch key={c} color={c} on={look.hairColor === i} onPress={() => set('hairColor', i)} />
          ))}
        </Section>

        <Section label={t('refuge.avatar.eyes')}>
          {EYE_STYLES.map((e) => (
            <Pressable key={e} onPress={() => set('eyes', e)} style={[styles.thumb, look.eyes === e && styles.thumbOn]}>
              <View style={{ height: 34, overflow: 'hidden' }}>
                <View style={{ marginTop: -8 }}>
                  <Avatar look={{ ...look, eyes: e }} size={44} />
                </View>
              </View>
            </Pressable>
          ))}
        </Section>

        <Section label={t('refuge.avatar.outfit')}>
          {OUTFITS.map((o) => (
            <Chip key={o} on={look.outfit === o} onPress={() => set('outfit', o)} label={t(`refuge.avatar.outfit_${o}`)} />
          ))}
        </Section>

        <Section label={t('refuge.avatar.outfitColor')}>
          {OUTFIT_COLORS.map((c, i) => (
            <Swatch key={c} color={c} on={look.outfitColor === i} onPress={() => set('outfitColor', i)} />
          ))}
        </Section>
      </ScrollView>

      <View style={[styles.actions, { paddingBottom: tabSpace }]}>
        {onCancel ? (
          <Pressable onPress={onCancel} style={[styles.btn, styles.ghost]}>
            <Text style={styles.ghostTxt}>{t('common.cancel')}</Text>
          </Pressable>
        ) : null}
        <Pressable onPress={save} disabled={saving} style={[styles.btn, styles.main]}>
          {saving ? <ActivityIndicator color={colors.encre} /> : <Text style={styles.mainTxt}>{t('refuge.avatar.save')}</Text>}
        </Pressable>
      </View>
    </View>
  );
}

function Section({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.row}>{children}</View>
    </View>
  );
}

function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[styles.chip, on && styles.chipOn]}>
      <Text style={[styles.chipTxt, on && { color: colors.encre }]}>{label}</Text>
    </Pressable>
  );
}

function Swatch({ color, on, onPress }: { color: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[styles.swatch, { backgroundColor: color }, on && styles.swatchOn]} />
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, paddingHorizontal: spacing.lg, paddingTop: spacing.md, gap: spacing.sm },
  title: { fontFamily: fonts.displayBold, fontSize: 26, color: colors.encre, textAlign: 'center' },
  sub: { fontFamily: fonts.bodyRegular, fontSize: 14, color: colors.texteGris, textAlign: 'center' },
  stage: {
    alignSelf: 'center',
    backgroundColor: '#CDEBB8',
    borderRadius: 80,
    width: 150,
    height: 190,
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: spacing.xs,
  },
  dice: {
    position: 'absolute',
    right: -8,
    bottom: 6,
    backgroundColor: colors.creme,
    borderRadius: 22,
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.bordure,
  },
  label: { fontFamily: fonts.bodySemiBold, fontSize: 12, letterSpacing: 0.8, color: colors.texteGris, textTransform: 'uppercase' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 18,
    backgroundColor: colors.cremeDoux,
    borderWidth: 1,
    borderColor: colors.bordure,
  },
  chipOn: { backgroundColor: colors.ambre, borderColor: colors.ambre },
  chipTxt: { fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.texteSombre },
  swatch: { width: 34, height: 34, borderRadius: 17, borderWidth: 2, borderColor: colors.bordure },
  swatchOn: { borderColor: colors.encre, borderWidth: 3, transform: [{ scale: 1.08 }] },
  thumb: {
    width: 52,
    height: 52,
    borderRadius: 14,
    backgroundColor: colors.cremeDoux,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  thumbOn: { borderColor: colors.ambre, backgroundColor: '#FDE8D2' },
  actions: { flexDirection: 'row', gap: spacing.sm, paddingBottom: spacing.md },
  btn: { flex: 1, borderRadius: radius.lg, paddingVertical: 14, alignItems: 'center' },
  ghost: { borderWidth: 1, borderColor: colors.bordure },
  ghostTxt: { fontFamily: fonts.bodySemiBold, fontSize: 15, color: colors.texteSombre },
  main: { backgroundColor: colors.ambre },
  mainTxt: { fontFamily: fonts.bodyBold, fontSize: 15, color: colors.encre },
});
