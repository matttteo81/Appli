import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { Critter } from './Critter';
import { GiftBox } from './GiftBox';
import { RewardLight } from './RewardLight';
import { colors } from '../../theme/colors';
import { fonts, radius, spacing } from '../../theme/typography';
import { useTabBarSpace } from '../../theme/tabBar';
import { START_DEADLINE_MS, type RefugeStart, type Species } from '../../lib/refuge';
import { useT } from '../../i18n';
import { timeOf } from '../../i18n/format';

/** Une carte d'animal qui apparaît en grandissant, avec un petit rebond. */
function RevealCard({ index, children }: { index: number; children: React.ReactNode }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.sequence([
      Animated.delay(250 + index * 160),
      Animated.spring(v, { toValue: 1, friction: 5, tension: 90, useNativeDriver: true }),
    ]).start();
  }, [v, index]);
  return (
    <Animated.View
      style={{
        width: '47%',
        opacity: v.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 1, 1] }),
        transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.15, 1] }) }],
      }}
    >
      {children}
    </Animated.View>
  );
}

/**
 * Tout début du refuge : un cadeau surprise cache 4 animaux tirés au hasard.
 * On l'ouvre, puis chacun choisit. Il faut être d'accord ; sans réponse de
 * l'autre 4 h après le premier choix, c'est ce premier choix qui l'emporte.
 */
export function StarterPicker({
  state,
  myId,
  partnerName,
  hasPartner,
  revealed,
  onReveal,
  onPick,
}: {
  state: RefugeStart;
  myId: string;
  partnerName: string;
  hasPartner: boolean;
  /** Le cadeau a déjà été ouvert sur ce téléphone. */
  revealed: boolean;
  onReveal: () => void;
  onPick: (species: Species, name: string) => Promise<void>;
}) {
  const t = useT();
  const tabSpace = useTabBarSpace();
  const { width } = useWindowDimensions();
  const mine = state.picks[myId] ?? null;
  const theirs = Object.entries(state.picks).find(([id]) => id !== myId)?.[1] ?? null;
  const [chosen, setChosen] = useState<Species | null>(mine?.species ?? null);
  const [name, setName] = useState(mine?.name ?? '');
  const [busy, setBusy] = useState(false);
  // Le cadeau s'affiche tant qu'on ne l'a pas ouvert (et qu'on n'a pas choisi).
  const [open, setOpen] = useState(revealed || !!mine);

  useEffect(() => {
    if (mine) {
      setChosen((c) => c ?? mine.species);
      setOpen(true);
    }
  }, [mine]);

  const deadline = state.first_at ? new Date(Date.parse(state.first_at) + START_DEADLINE_MS) : null;
  const firstIsMe = state.first_by === myId;
  const agree = !!mine && !!theirs && mine.species === theirs.species;

  const go = async () => {
    if (!chosen) return;
    setBusy(true);
    try {
      await onPick(chosen, name.trim());
    } finally {
      setBusy(false);
    }
  };

  const status = (() => {
    if (!hasPartner) return null;
    const time = deadline ? timeOf(deadline) : '';
    if (mine && !theirs) return t('refuge.start.waiting', { name: partnerName, time });
    if (!mine && theirs) {
      return t('refuge.start.partnerPicked', {
        name: partnerName,
        A: t(`refuge.species.${theirs.species}.name`),
        time,
      });
    }
    if (mine && theirs && !agree) {
      return firstIsMe
        ? t('refuge.start.disagreeMine', { name: partnerName, A: t(`refuge.species.${theirs.species}.name`), time })
        : t('refuge.start.disagreeTheirs', { name: partnerName, A: t(`refuge.species.${theirs.species}.name`), time });
    }
    return null;
  })();

  if (!open) {
    return (
      <View style={[styles.wrap, { justifyContent: 'center', paddingBottom: tabSpace }]}>
        <Text style={styles.title}>{t('refuge.start.giftTitle')}</Text>
        <Text style={styles.sub}>{t('refuge.start.giftSubtitle')}</Text>
        <View style={{ alignItems: 'center' }}>
          <GiftBox
            size={Math.min(190, width * 0.48)}
            onOpened={() => {
              setOpen(true);
              onReveal();
            }}
          />
        </View>
        <Text style={styles.tapHint}>{t('refuge.start.giftTap')}</Text>
      </View>
    );
  }

  const lightSize = width * 1.25;
  const changed = !!mine && (mine.species !== chosen || (mine.name ?? '') !== name.trim());

  return (
    <ScrollView
      contentContainerStyle={[styles.wrap, { paddingBottom: tabSpace + spacing.lg }]}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
    >
      <Text style={styles.title}>{t('refuge.start.title')}</Text>
      <Text style={styles.sub}>{hasPartner ? t('refuge.start.subtitleTogether', { name: partnerName }) : t('refuge.start.subtitle')}</Text>

      <View style={styles.stage}>
        <View style={[styles.light, { width: lightSize, height: lightSize, marginLeft: -lightSize / 2, marginTop: -lightSize / 2 }]} pointerEvents="none">
          <RewardLight size={lightSize} />
        </View>
        <View style={styles.grid}>
          {state.options.map((o, i) => {
            const on = chosen === o.species;
            const theirPick = theirs?.species === o.species;
            return (
              <RevealCard key={o.species} index={i}>
                <Pressable
                  onPress={() => {
                    Haptics.selectionAsync().catch(() => {});
                    setChosen(o.species);
                  }}
                  style={[styles.card, on && styles.cardOn]}
                >
                  {theirPick ? (
                    <View style={styles.badge}>
                      <Text style={styles.badgeTxt} numberOfLines={1}>💛 {partnerName}</Text>
                    </View>
                  ) : null}
                  <Critter species={o.species} color={o.color} size={88} />
                  <Text style={styles.cardTxt}>{t(`refuge.species.${o.species}.name`)}</Text>
                </Pressable>
              </RevealCard>
            );
          })}
        </View>
      </View>

      {status ? (
        <View style={styles.status}>
          <Text style={styles.statusTxt}>{status}</Text>
        </View>
      ) : null}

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
          {!mine || changed ? (
            <Pressable onPress={go} disabled={busy} style={styles.btn}>
              {busy ? (
                <ActivityIndicator color={colors.encre} />
              ) : (
                <Text style={styles.btnTxt}>
                  {hasPartner
                    ? t('refuge.start.choose', { A: t(`refuge.species.${chosen}.name`) })
                    : t('refuge.start.go')}
                </Text>
              )}
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  wrap: { flexGrow: 1, padding: spacing.lg, gap: spacing.md },
  title: { fontFamily: fonts.displayBold, fontSize: 26, color: colors.encre, textAlign: 'center', zIndex: 2 },
  sub: { fontFamily: fonts.bodyRegular, fontSize: 15, color: colors.texteGris, textAlign: 'center', lineHeight: 21, zIndex: 2 },
  tapHint: { fontFamily: fonts.bodySemiBold, fontSize: 15, color: colors.encre, textAlign: 'center', opacity: 0.7 },
  stage: { position: 'relative', paddingVertical: spacing.sm, zIndex: 0 },
  light: { position: 'absolute', left: '50%', top: '50%', zIndex: -1 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, justifyContent: 'center' },
  card: {
    alignItems: 'center',
    paddingVertical: spacing.sm,
    borderRadius: radius.lg,
    backgroundColor: 'rgba(228,243,214,0.92)',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  cardOn: { borderColor: colors.ambre, backgroundColor: '#FDE8D2' },
  cardTxt: { fontFamily: fonts.bodySemiBold, fontSize: 15, color: colors.encre },
  badge: {
    position: 'absolute',
    top: 6,
    right: 6,
    zIndex: 2,
    maxWidth: '80%',
    backgroundColor: colors.encre,
    borderRadius: 10,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  badgeTxt: { fontFamily: fonts.bodySemiBold, fontSize: 11, color: colors.creme },
  status: { zIndex: 2, backgroundColor: colors.cremeDoux, borderRadius: radius.md, padding: spacing.md },
  statusTxt: { fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.encre, textAlign: 'center', lineHeight: 20 },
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
