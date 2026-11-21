import React, { useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { colors } from '../../theme/colors';
import { fonts, radius, spacing } from '../../theme/typography';
import { useAuth } from '../../store/auth';
import { useCoupleTable } from '../../hooks/useCoupleTable';
import { supabase } from '../../lib/supabase';
import { pushToPartner } from '../../lib/push';
import type { GameResponse } from '../../types/db';
import { t as tr, useT } from '../../i18n';
import { ago } from '../../i18n/format';

/** Niveaux et nombre de cartes par niveau (clés spicy.card.<niveau>.<i>). */
export const SPICY_LEVELS = [
  { id: 'sweet', emoji: '💗', count: 12 },
  { id: 'flirty', emoji: '🌶️', count: 12 },
  { id: 'hot', emoji: '🔥', count: 12 },
] as const;
type Level = (typeof SPICY_LEVELS)[number]['id'];

/**
 * Défis coquins : chacun tire une carte (tendre, coquine ou brûlante) et
 * l'envoie à l'autre, qui la relève. Réservé aux adultes et activé par les
 * DEUX partenaires. Jamais explicite : suggestif, complice, à distance.
 *
 * Stockage (table game_responses) :
 *   spicy_optin / optin / yes      → j'ai activé le jeu (18 ans et +)
 *   spicy / <niveau>.<i>.<horodatage> / sent  → carte envoyée (author = qui l'envoie)
 *   spicy_done / <même clé> / done → carte relevée (author = qui la relève)
 */
export function SpicyGame() {
  const t = useT();
  const { rows } = useCoupleTable<GameResponse>('game_responses');
  const couple = useAuth((s) => s.couple);
  const profile = useAuth((s) => s.profile);
  const partner = useAuth((s) => s.partner);
  const partnerName = partner?.display_name ?? t('common.partner');
  const [level, setLevel] = useState<Level>('sweet');
  const [card, setCard] = useState<number | null>(null);
  const [tab, setTab] = useState<'draw' | 'inbox'>('draw');

  const optedIn = (id?: string) => rows.some((r) => r.game === 'spicy_optin' && r.author_id === id);
  const meIn = optedIn(profile?.id);
  const themIn = optedIn(partner?.id);

  const sent = rows.filter((r) => r.game === 'spicy').sort((a, b) => b.created_at.localeCompare(a.created_at));
  const done = useMemo(() => new Set(rows.filter((r) => r.game === 'spicy_done').map((r) => r.item_key)), [rows]);
  const inbox = sent.filter((r) => r.author_id !== profile?.id);
  const pending = inbox.filter((r) => !done.has(r.item_key)).length;
  const flames = rows.filter((r) => r.game === 'spicy_done').length;

  const save = (game: string, item_key: string, value: string) =>
    supabase.from('game_responses').upsert(
      { couple_id: couple!.id, game, item_key, author_id: profile!.id, value, updated_at: new Date().toISOString() },
      { onConflict: 'couple_id,game,item_key,author_id' },
    );

  const optIn = () =>
    Alert.alert(t('spicy.ageTitle'), t('spicy.ageBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('spicy.ageYes'),
        onPress: async () => {
          if (!couple || !profile) return;
          await save('spicy_optin', 'optin', 'yes');
          if (!themIn) pushToPartner(partner?.id, tr('spicy.pushOptinTitle'), tr('spicy.pushOptinBody', { name: profile.display_name ?? '' }), 'spicy');
        },
      },
    ]);

  const optOut = () =>
    Alert.alert(t('spicy.offTitle'), t('spicy.offBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('spicy.offYes'),
        style: 'destructive',
        onPress: async () => {
          if (!couple || !profile) return;
          await supabase.from('game_responses').delete().eq('couple_id', couple.id).eq('game', 'spicy_optin').eq('author_id', profile.id);
        },
      },
    ]);

  const draw = () => {
    const count = SPICY_LEVELS.find((l) => l.id === level)!.count;
    let next = Math.floor(Math.random() * count);
    if (next === card && count > 1) next = (next + 1) % count;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setCard(next);
  };

  const send = async () => {
    if (card === null || !couple || !profile) return;
    const key = `${level}.${card}.${Date.now()}`;
    await save('spicy', key, 'sent');
    pushToPartner(partner?.id, tr('spicy.pushCardTitle', { name: profile.display_name ?? '' }), tr('spicy.pushCardBody'), 'spicy');
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setCard(null);
  };

  const complete = async (key: string) => {
    if (!couple || !profile) return;
    await save('spicy_done', key, 'done');
    pushToPartner(partner?.id, tr('spicy.pushDoneTitle', { name: profile.display_name ?? '' }), tr('spicy.pushDoneBody'), 'spicy');
  };

  const cardText = (key: string) => {
    const [lv, i] = key.split('.');
    return { emoji: SPICY_LEVELS.find((l) => l.id === lv)?.emoji ?? '🌶️', text: t(`spicy.card.${lv}.${i}`) };
  };

  // --- Pas encore activé par les deux ---
  if (!meIn || !themIn) {
    return (
      <View style={styles.center}>
        <Text style={{ fontSize: 56 }}>🌶️</Text>
        <Text style={styles.title}>{t('spicy.introTitle')}</Text>
        <Text style={styles.body}>{t('spicy.introBody')}</Text>
        {meIn ? (
          <Text style={styles.waiting}>{t('spicy.waitingPartner', { name: partnerName })}</Text>
        ) : (
          <Pressable onPress={optIn} style={styles.main}>
            <Text style={styles.mainTxt}>{t('spicy.enable')}</Text>
          </Pressable>
        )}
        {themIn && !meIn ? <Text style={styles.waiting}>{t('spicy.partnerReady', { name: partnerName })}</Text> : null}
        <Text style={styles.small}>{t('spicy.privacy')}</Text>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, gap: spacing.md }}>
      <View style={styles.tabs}>
        <Pressable onPress={() => setTab('draw')} style={[styles.tab, tab === 'draw' && styles.tabOn]}>
          <Text style={styles.tabTxt}>{t('spicy.tabDraw')}</Text>
        </Pressable>
        <Pressable onPress={() => setTab('inbox')} style={[styles.tab, tab === 'inbox' && styles.tabOn]}>
          <Text style={styles.tabTxt}>
            {t('spicy.tabInbox')}
            {pending ? ` (${pending})` : ''}
          </Text>
        </Pressable>
      </View>

      {tab === 'draw' ? (
        <View style={{ flex: 1, gap: spacing.md }}>
          <View style={styles.levels}>
            {SPICY_LEVELS.map((l) => (
              <Pressable
                key={l.id}
                onPress={() => {
                  setLevel(l.id);
                  setCard(null);
                }}
                style={[styles.level, level === l.id && styles.levelOn]}
              >
                <Text style={styles.levelTxt}>
                  {l.emoji} {t(`spicy.level.${l.id}`)}
                </Text>
              </Pressable>
            ))}
          </View>
          <View style={styles.card}>
            {card === null ? (
              <Text style={styles.cardHint}>{t('spicy.drawHint')}</Text>
            ) : (
              <Text style={styles.cardTxt}>{t(`spicy.card.${level}.${card}`)}</Text>
            )}
          </View>
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <Pressable onPress={draw} style={[styles.btn, styles.ghost]}>
              <Text style={styles.ghostTxt}>{card === null ? t('spicy.draw') : t('spicy.another')}</Text>
            </Pressable>
            <Pressable onPress={send} disabled={card === null} style={[styles.btn, styles.main, card === null && { opacity: 0.4 }]}>
              <Text style={styles.mainTxt}>{t('spicy.send', { name: partnerName })}</Text>
            </Pressable>
          </View>
          <Text style={styles.small}>
            🔥 {t('spicy.flames', { count: flames })} ·{' '}
            <Text onPress={optOut} style={{ textDecorationLine: 'underline' }}>
              {t('spicy.disable')}
            </Text>
          </Text>
        </View>
      ) : (
        <ScrollView contentContainerStyle={{ gap: spacing.sm, paddingBottom: spacing.lg }}>
          {sent.length === 0 ? <Text style={styles.body}>{t('spicy.inboxEmpty')}</Text> : null}
          {sent.map((r) => {
            const c = cardText(r.item_key);
            const mine = r.author_id === profile?.id;
            const isDone = done.has(r.item_key);
            return (
              <View key={r.id} style={[styles.item, isDone && { opacity: 0.6 }]}>
                <Text style={styles.itemMeta}>
                  {c.emoji} {mine ? t('spicy.youSent', { name: partnerName }) : t('spicy.theySent', { name: partnerName })} ·{' '}
                  {ago(r.created_at)}
                </Text>
                <Text style={styles.itemTxt}>{c.text}</Text>
                {isDone ? (
                  <Text style={styles.doneTxt}>✓ {t('spicy.done')}</Text>
                ) : !mine ? (
                  <Pressable onPress={() => complete(r.item_key)} style={[styles.btn, styles.main, { alignSelf: 'flex-start', paddingHorizontal: 16 }]}>
                    <Text style={styles.mainTxt}>{t('spicy.markDone')}</Text>
                  </Pressable>
                ) : (
                  <Text style={styles.itemMeta}>{t('spicy.waitingDone', { name: partnerName })}</Text>
                )}
              </View>
            );
          })}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md, padding: spacing.md },
  title: { fontFamily: fonts.displayBold, fontSize: 24, color: colors.encre, textAlign: 'center' },
  body: { fontFamily: fonts.bodyRegular, fontSize: 15, color: colors.texteSombre, textAlign: 'center', lineHeight: 22 },
  waiting: { fontFamily: fonts.bodySemiBold, fontSize: 14, color: colors.grenat, textAlign: 'center' },
  small: { fontFamily: fonts.bodyRegular, fontSize: 12, color: colors.texteGris, textAlign: 'center' },
  tabs: { flexDirection: 'row', backgroundColor: colors.cremeDoux, borderRadius: radius.lg, padding: 4 },
  tab: { flex: 1, paddingVertical: 9, borderRadius: radius.md, alignItems: 'center' },
  tabOn: { backgroundColor: colors.creme },
  tabTxt: { fontFamily: fonts.bodySemiBold, fontSize: 14, color: colors.encre },
  levels: { flexDirection: 'row', gap: spacing.sm },
  level: { flex: 1, paddingVertical: 10, borderRadius: radius.md, alignItems: 'center', backgroundColor: colors.cremeDoux },
  levelOn: { backgroundColor: '#F6C3B9' },
  levelTxt: { fontFamily: fonts.bodySemiBold, fontSize: 13, color: colors.encre },
  card: {
    flex: 1,
    minHeight: 200,
    borderRadius: radius.lg,
    backgroundColor: colors.grenat,
    padding: spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardHint: { fontFamily: fonts.bodyMedium, fontSize: 16, color: colors.creme, opacity: 0.7, textAlign: 'center' },
  cardTxt: { fontFamily: fonts.displayMedium, fontSize: 22, lineHeight: 30, color: colors.creme, textAlign: 'center' },
  btn: { flex: 1, borderRadius: radius.lg, paddingVertical: 14, alignItems: 'center', justifyContent: 'center' },
  main: { backgroundColor: colors.corail, borderRadius: radius.lg, paddingVertical: 14, paddingHorizontal: 22, alignItems: 'center' },
  mainTxt: { fontFamily: fonts.bodyBold, fontSize: 15, color: colors.encre },
  ghost: { borderWidth: 1, borderColor: colors.bordure },
  ghostTxt: { fontFamily: fonts.bodySemiBold, fontSize: 15, color: colors.texteSombre },
  item: { backgroundColor: colors.cremeDoux, borderRadius: radius.lg, padding: spacing.md, gap: 8 },
  itemMeta: { fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.texteGris },
  itemTxt: { fontFamily: fonts.bodySemiBold, fontSize: 16, color: colors.encre, lineHeight: 22 },
  doneTxt: { fontFamily: fonts.bodyBold, fontSize: 13, color: '#4E8A44' },
});
