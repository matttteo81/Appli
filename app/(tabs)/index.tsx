import React, { useEffect, useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import DateTimePicker from '@react-native-community/datetimepicker';
import { Button, Card, ThemedText } from '../../src/components/ui';
import { TwinSky } from '../../src/components/TwinSky';
import { QuestionCard } from '../../src/components/QuestionCard';
import { PartnerMoodChip } from '../../src/components/PartnerMoodChip';
import { CountdownsCard } from '../../src/components/CountdownsCard';
import { MilestoneCard } from '../../src/components/MilestoneCard';
import { getTodayMilestone, scheduleAnniversaryNotification } from '../../src/lib/anniversary';
import { usePartnerPresence } from '../../src/hooks/usePartnerPresence';
import { colors } from '../../src/theme/colors';
import { fonts, radius, spacing } from '../../src/theme/typography';
import { useAuth } from '../../src/store/auth';
import { MOODS, moodLabel } from '../../src/lib/moods';
import { codeInfo, fetchWeather, Weather } from '../../src/lib/weather';
import { supabase } from '../../src/lib/supabase';
import { syncWidgets, syncMediaWidgets } from '../../src/lib/widgets';
import { distanceKm } from '../../src/lib/geo';
import { HomeSections } from '../../src/components/HomeSections';
import { useCoupleTable } from '../../src/hooks/useCoupleTable';
import type { Countdown } from '../../src/types/db';
import { loadHomeBadges, HomeSection } from '../../src/lib/homeBadges';
import { toast } from '../../src/store/toast';
import { lang, useT } from '../../src/i18n';

/**
 * Les espaces « à deux » présentés en grille compacte sur l'accueil.
 * Textes traduits à l'affichage : t(`home.tiles.${id}.label`) / `.sub`.
 */
const NAV_TILES: {
  route: string;
  id: string;
  emoji: string;
  color: string;
  dark?: boolean;
}[] = [
  { route: '/wishlist', id: 'wishlist', emoji: '✨', color: colors.sauge, dark: true },
  { route: '/agenda', id: 'agenda', emoji: '📅', color: colors.ambre, dark: true },
  { route: '/notes', id: 'notes', emoji: '🔒', color: colors.prune },
  { route: '/journal', id: 'journal', emoji: '📔', color: colors.corail },
  { route: '/retrouvailles', id: 'retrouvailles', emoji: '🧳', color: colors.ambre, dark: true },
];

export default function Home() {
  const t = useT();
  const profile = useAuth((s) => s.profile);
  const partner = useAuth((s) => s.partner);
  const couple = useAuth((s) => s.couple);
  const updateCouple = useAuth((s) => s.updateCouple);
  const updateProfile = useAuth((s) => s.updateProfile);
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { rows: countdowns } = useCoupleTable<Countdown>('countdowns', 'date', true);

  const [picker, setPicker] = useState<null | 'together'>(null);
  const [tempDate, setTempDate] = useState<Date>(new Date());
  const [moodOpen, setMoodOpen] = useState(false);
  // Notification « … demande quelle est ton humeur » → on ouvre le choix.
  const { mood: moodParam } = useLocalSearchParams<{ mood?: string }>();
  useEffect(() => {
    if (moodParam) setMoodOpen(true);
  }, [moodParam]);
  // Mode « organiser l'accueil » (appui long sur un bloc).
  const [editing, setEditing] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [bgUrl, setBgUrl] = useState<string | null>(null);
  const [togetherUrl, setTogetherUrl] = useState<string | null>(null);
  const [myWeather, setMyWeather] = useState<Weather | null>(null);
  const [partnerWeather, setPartnerWeather] = useState<Weather | null>(null);
  const [streak, setStreak] = useState<number | null>(null);
  const [badges, setBadges] = useState<Record<HomeSection, number>>({
    wishlist: 0, agenda: 0, notes: 0, journal: 0, messages: 0, album: 0,
  });

  // Badges de nouveautés (ce que ta moitié a ajouté depuis ta dernière visite),
  // recalculés à chaque fois qu'on revient sur l'accueil.
  useFocusEffect(
    React.useCallback(() => {
      let active = true;
      if (couple?.id) {
        loadHomeBadges(couple.id, partner?.id).then((b) => { if (active) setBadges(b); });
        // Rafraîchit les widgets média (dernière photo + dessin partagé).
        syncMediaWidgets(
          couple.id,
          partner?.widget_photo_path,
          profile?.id ? { id: profile.id, partnerName: partner?.display_name } : null,
        );
      }
      return () => { active = false; };
    }, [couple?.id, partner?.id, partner?.widget_photo_path, profile?.id, partner?.display_name]),
  );

  // Série (streak) : marque l'activité du jour et récupère le compteur.
  useEffect(() => {
    if (!couple?.id) return;
    (async () => {
      const { data } = await supabase.rpc('touch_streak', { p_couple: couple.id });
      if (data) setStreak((data as any).streak_count ?? null);
    })();
  }, [couple?.id]);

  // Alimente les widgets iOS : prochain compte à rebours, jours ensemble,
  // série, et les infos du partenaire (heure/météo/ville + humeur).
  useEffect(() => {
    if (!couple) return;
    const todayISO = new Date().toISOString().slice(0, 10);
    const next = countdowns.find((c) => c.date >= todayISO) ?? countdowns[0] ?? null;
    syncWidgets({
      reunionDate: next?.date ?? null,
      reunionLabel: next?.title ?? t('home.reunionFallback'),
      togetherSince: couple.together_since,
      streak,
      partnerName: partner?.display_name ?? null,
      partnerCity: partner?.city_name ?? null,
      partnerTimezone: partner?.timezone ?? null,
      partnerWeatherEmoji: partnerWeather?.emoji ?? null,
      partnerTemp: partnerWeather?.temp != null ? String(Math.round(partnerWeather.temp)) : null,
      partnerWeatherLabel: partnerWeather ? codeInfo(partnerWeather.code).label : null,
      partnerMoodEmoji: partner?.mood_emoji ?? null,
      partnerMoodLabel: moodLabel(partner?.mood_label) ?? null,
      distanceKm:
        profile?.city_lat != null && profile?.city_lng != null &&
        partner?.city_lat != null && partner?.city_lng != null
          ? distanceKm(profile.city_lat, profile.city_lng, partner.city_lat, partner.city_lng)
          : null,
      myName: profile?.display_name ?? null,
    });
  }, [
    couple?.together_since,
    streak,
    countdowns,
    partner?.display_name,
    partner?.city_name,
    partner?.timezone,
    partnerWeather,
    partner?.mood_emoji,
    partner?.mood_label,
    profile?.city_lat,
    profile?.city_lng,
    partner?.city_lat,
    partner?.city_lng,
    profile?.display_name,
  ]);

  // Météo de chacun (rafraîchie au montage et toutes les 15 min).
  useEffect(() => {
    let active = true;
    const load = async () => {
      if (profile?.city_lat != null && profile?.city_lng != null) {
        const w = await fetchWeather(profile.city_lat, profile.city_lng);
        if (active) setMyWeather(w);
      }
      if (partner?.city_lat != null && partner?.city_lng != null) {
        const w = await fetchWeather(partner.city_lat, partner.city_lng);
        if (active) setPartnerWeather(w);
      }
    };
    load();
    const timer = setInterval(load, 15 * 60 * 1000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [profile?.city_lat, profile?.city_lng, partner?.city_lat, partner?.city_lng]);

  // URL signée de la photo d'accueil.
  useEffect(() => {
    let active = true;
    (async () => {
      if (!couple?.home_photo_path) {
        setBgUrl(null);
        return;
      }
      const { data } = await supabase.storage
        .from('photos')
        .createSignedUrl(couple.home_photo_path, 60 * 60);
      if (active) setBgUrl(data?.signedUrl ?? null);
    })();
    return () => {
      active = false;
    };
  }, [couple?.home_photo_path]);

  // URL signée de la photo « Ensemble depuis ».
  useEffect(() => {
    let active = true;
    (async () => {
      if (!couple?.together_photo_path) {
        setTogetherUrl(null);
        return;
      }
      const { data } = await supabase.storage
        .from('photos')
        .createSignedUrl(couple.together_photo_path, 60 * 60);
      if (active) setTogetherUrl(data?.signedUrl ?? null);
    })();
    return () => {
      active = false;
    };
  }, [couple?.together_photo_path]);


  const together = useElapsed(couple?.together_since ?? null);
  const milestone = getTodayMilestone(couple?.together_since);
  const presence = usePartnerPresence();

  // Programme la notification du prochain mensiversaire/anniversaire.
  useEffect(() => {
    scheduleAnniversaryNotification(couple?.together_since, partner?.display_name);
  }, [couple?.together_since, partner?.display_name]);

  const openTogether = () => {
    setTempDate(couple?.together_since ? new Date(couple.together_since) : new Date());
    setPicker('together');
  };

  const saveDate = async () => {
    await updateCouple({ together_since: toISODate(tempDate) });
    setPicker(null);
  };

  const chooseMood = async (emoji: string, label: string) => {
    setMoodOpen(false);
    await updateProfile({
      mood_emoji: emoji,
      mood_label: label,
      mood_updated_at: new Date().toISOString(),
    });
  };

  const shareCode = async () => {
    if (!couple) return;
    await Share.share({
      message: t('home.shareMessage', { code: couple.invite_code }),
    });
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.creme }}>
      {/* Fond photo plein écran */}
      {bgUrl ? (
        <>
          <Image source={{ uri: bgUrl }} style={StyleSheet.absoluteFill} contentFit="cover" />
          <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(27,27,58,0.35)' }]} />
        </>
      ) : null}

      <ScrollView
        scrollEnabled={!dragging}
        contentContainerStyle={{ paddingTop: insets.top + spacing.sm, paddingBottom: 150 }}
      >
        <View style={{ padding: spacing.lg, gap: spacing.md }}>
          {/* Présence en direct de la moitié */}
          {partner && presence ? (
            <View style={styles.presence}>
              <View style={[styles.presenceDot, { backgroundColor: presence.online ? colors.sauge : colors.texteGris }]} />
              <ThemedText variant="body" color={colors.texteGris}>
                {partner.display_name} · {presence.online ? t('home.online') : presence.text}
              </ThemedText>
            </View>
          ) : null}

          {/* Carte festive le jour d'un mensiversaire / anniversaire */}
          {milestone ? <MilestoneCard milestone={milestone} /> : null}

          {/* Invitation */}
          {!partner && couple && (
            <Card color={colors.prune}>
              <ThemedText variant="title" color={colors.creme}>
                {t('home.inviteTitle')}
              </ThemedText>
              <Pressable
                onPress={() => { Clipboard.setStringAsync(couple.invite_code); toast(t('home.codeCopied')); }}
                style={styles.codeBox}
              >
                <Text style={styles.codeText}>{couple.invite_code}</Text>
                <ThemedText variant="label" color={colors.texteGris}>
                  {t('home.tapToCopy')}
                </ThemedText>
              </Pressable>
              <Button title={t('home.shareCode')} onPress={shareCode} />
            </Card>
          )}

          {/* Blocs réorganisables : appui long, puis on fait glisser la poignée ↕ */}
          <HomeSections
            editing={editing}
            onEditing={setEditing}
            onDragging={setDragging}
            sections={[
              {
                key: 'countdowns',
                node: (
                  <>
                    {/* Comptes à rebours (retrouvailles) — tout en haut */}
                    <CountdownsCard />

                  </>
                ),
              },
              {
                key: 'sky',
                node: (
                  <>
                    {/* Vos deux ciels : heure, météo et série, en bulle sous le compte à rebours */}
                    <TwinSky
                      streak={streak}
                      me={{
                        name: profile?.display_name ?? t('home.me'),
                        city: profile?.city_name ?? null,
                        timezone: profile?.timezone ?? null,
                        weather: myWeather,
                      }}
                      partner={{
                        name: partner?.display_name ?? t('common.partner'),
                        city: partner?.city_name ?? null,
                        timezone: partner?.timezone ?? null,
                        weather: partnerWeather,
                      }}
                    />

                  </>
                ),
              },
              {
                key: 'moods',
                node: (
                  <>
                    {/* Humeurs */}
                    <Card>
                      <ThemedText variant="label" color={colors.texteGris}>
                        {t('home.moodsTitle')}
                      </ThemedText>
                      <View style={styles.moodRow}>
                        <Pressable style={styles.moodChip} onPress={() => setMoodOpen(true)}>
                          <Text style={styles.moodEmoji}>{profile?.mood_emoji ?? '＋'}</Text>
                          <View style={{ flex: 1 }}>
                            <ThemedText variant="bodyMedium" numberOfLines={1}>
                              {moodLabel(profile?.mood_label) ?? t('home.yourMood')}
                            </ThemedText>
                            <ThemedText variant="label" color={colors.corail}>
                              {t('common.you').toUpperCase()}
                            </ThemedText>
                          </View>
                        </Pressable>
                        <PartnerMoodChip me={profile} partner={partner} />
                      </View>
                    </Card>

                  </>
                ),
              },
              {
                key: 'question',
                node: (
                  <>
                    {/* Question du jour */}
                    <QuestionCard />

                  </>
                ),
              },
              {
                key: 'together',
                node: (
                  <>
                    {/* Ensemble depuis */}
                    <View style={styles.togetherCard}>
                      {togetherUrl ? (
                        <>
                          <Image source={{ uri: togetherUrl }} style={styles.togetherBg} contentFit="cover" transition={250} />
                          <LinearGradient
                            colors={['rgba(27,27,58,0.15)', 'rgba(27,27,58,0.75)']}
                            style={StyleSheet.absoluteFill}
                          />
                        </>
                      ) : null}
                      <View style={styles.togetherContent}>
                        <ThemedText variant="label" color={togetherUrl ? colors.cremeDoux : colors.texteGris}>
                          {t('home.togetherSince')}
                        </ThemedText>
                        {couple?.together_since && together ? (
                          <>
                            <View style={styles.countRow}>
                              <CountUnit value={together.years} label={t('home.unitYears', { count: together.years })} light={!!togetherUrl} />
                              <CountUnit value={together.months} label={t('home.unitMonths', { count: together.months })} light={!!togetherUrl} />
                              <CountUnit value={together.days} label={t('home.unitDays', { count: together.days })} light={!!togetherUrl} />
                            </View>
                            <ThemedText
                              variant="body"
                              color={togetherUrl ? colors.cremeDoux : colors.texteGris}
                              style={{ marginTop: 6 }}
                            >
                              {t('home.sinceDate', { date: formatDate(new Date(couple.together_since)) })}
                            </ThemedText>
                          </>
                        ) : (
                          <ThemedText
                            variant="body"
                            color={togetherUrl ? colors.cremeDoux : colors.texteGris}
                            style={{ marginTop: 6 }}
                          >
                            {t('home.setDateHint')}
                          </ThemedText>
                        )}
                        <Pressable onPress={openTogether} style={{ marginTop: spacing.sm }}>
                          <ThemedText variant="bodyMedium" color={colors.corail}>
                            {couple?.together_since ? t('home.editDate') : t('home.chooseDate')}
                          </ThemedText>
                        </Pressable>
                      </View>
                    </View>

                  </>
                ),
              },
              {
                key: 'tiles',
                node: (
                  <View style={{ gap: spacing.md }}>
                    {/* Nos espaces à deux, en grille compacte */}
                    <ThemedText variant="label" color={colors.texteGris} style={{ marginTop: spacing.xs }}>
                      {t('home.tilesTitle')}
                    </ThemedText>
                    <View style={styles.tileGrid}>
                      {NAV_TILES.map((tile) => {
                        const count = badges[tile.route.slice(1) as HomeSection] ?? 0;
                        return (
                        <Pressable
                          key={tile.route}
                          onPress={() => router.push(tile.route as never)}
                          style={[styles.tile, { backgroundColor: tile.color }]}
                        >
                          {count > 0 ? (
                            <View style={styles.badge}>
                              <Text style={styles.badgeText}>{count > 9 ? '9+' : count}</Text>
                            </View>
                          ) : null}
                          <Text style={styles.tileEmoji}>{tile.emoji}</Text>
                          <View>
                            <ThemedText variant="bodyMedium" color={tile.dark ? colors.encre : colors.creme}>
                              {t(`home.tiles.${tile.id}.label`)}
                            </ThemedText>
                            <ThemedText
                              variant="body"
                              color={tile.dark ? colors.encre : colors.creme}
                              style={{ opacity: 0.8, fontSize: 13, lineHeight: 17, marginTop: 1 }}
                              numberOfLines={2}
                            >
                              {t(`home.tiles.${tile.id}.sub`)}
                            </ThemedText>
                          </View>
                        </Pressable>
                        );
                      })}
                    </View>

                  </View>
                ),
              },
            ]}
          />

          {/* Paramètres (page dédiée) */}
          <Pressable onPress={() => router.push('/parametres')}>
            <Card>
              <View style={styles.settingRow}>
                <View style={{ flex: 1 }}>
                  <ThemedText variant="bodyMedium">{t('home.settings')}</ThemedText>
                  <ThemedText variant="body" color={colors.texteGris}>
                    {t('home.settingsSub')}
                  </ThemedText>
                </View>
                <Text style={{ fontSize: 22, color: colors.texteGris }}>›</Text>
              </View>
            </Card>
          </Pressable>
        </View>
      </ScrollView>

      {/* Mode « organiser » : bandeau avec le bouton pour terminer */}
      {editing ? (
        <View style={[styles.editBar, { top: insets.top + 6 }]}>
          <Text style={styles.editHint}>{t('home.dragHint')}</Text>
          <Pressable onPress={() => setEditing(false)} style={styles.editDone} hitSlop={8}>
            <Text style={styles.editDoneTxt}>{t('common.done')}</Text>
          </Pressable>
        </View>
      ) : null}

      {/* Sélecteur d'humeur */}
      <Modal visible={moodOpen} transparent animationType="slide" onRequestClose={() => setMoodOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setMoodOpen(false)} />
        <View style={styles.sheet}>
          <ThemedText variant="title" center>
            {t('home.moodPickerTitle')}
          </ThemedText>
          <View style={styles.moodGrid}>
            {MOODS.map((m) => (
              <Pressable key={m.label} style={styles.moodOption} onPress={() => chooseMood(m.emoji, m.label)}>
                <Text style={{ fontSize: 32 }}>{m.emoji}</Text>
                <ThemedText variant="label" center color={colors.texteGris}>
                  {t(`moods.${m.id}`)}
                </ThemedText>
              </Pressable>
            ))}
          </View>
        </View>
      </Modal>

      {/* Sélecteur de date */}
      <Modal visible={picker !== null} transparent animationType="slide" onRequestClose={() => setPicker(null)}>
        <Pressable style={styles.backdrop} onPress={() => setPicker(null)} />
        <View style={styles.sheet}>
          <ThemedText variant="title" center>
            {t('home.datePickerTitle')}
          </ThemedText>
          <View style={{ alignItems: 'center' }}>
            <DateTimePicker
              themeVariant="light"
              accentColor={colors.corail}
              value={tempDate}
              mode="date"
              display={Platform.OS === 'ios' ? 'inline' : 'default'}
              maximumDate={new Date()}
              onChange={(_e, d) => d && setTempDate(d)}
            />
          </View>
          <Button title={t('common.save')} onPress={saveDate} />
        </View>
      </Modal>
    </View>
  );
}

function CountUnit({
  value,
  label,
  light,
}: {
  value: number;
  label: string;
  light?: boolean;
}) {
  return (
    <View style={styles.countUnit}>
      <Text style={[styles.countValue, light && { color: colors.creme }]}>
        {String(value).padStart(2, '0')}
      </Text>
      <Text style={[styles.countLabel, light && { color: colors.cremeDoux }]}>
        {label}
      </Text>
    </View>
  );
}

/** Durée écoulée en années / mois / jours depuis une date. */
function useElapsed(dateStr: string | null) {
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 60000);
    return () => clearInterval(t);
  }, []);
  if (!dateStr) return null;
  const start = new Date(dateStr);
  const now = new Date();
  let years = now.getFullYear() - start.getFullYear();
  let months = now.getMonth() - start.getMonth();
  let days = now.getDate() - start.getDate();
  if (days < 0) {
    months -= 1;
    days += new Date(now.getFullYear(), now.getMonth(), 0).getDate();
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }
  return { years: Math.max(0, years), months: Math.max(0, months), days: Math.max(0, days) };
}

function toISODate(d: Date): string {
  return d.toISOString().slice(0, 10);
}
function formatDate(d: Date): string {
  return new Intl.DateTimeFormat(lang(), {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(d);
}

const styles = StyleSheet.create({
  presence: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    alignSelf: 'center',
    backgroundColor: colors.cremeDoux,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 5,
  },
  presenceDot: { width: 9, height: 9, borderRadius: 5 },
  tileGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  tile: {
    width: '48%',
    minHeight: 116,
    borderRadius: radius.lg,
    padding: spacing.md,
    justifyContent: 'space-between',
  },
  tileEmoji: { fontSize: 30 },
  badge: {
    position: 'absolute',
    top: 8,
    right: 8,
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    paddingHorizontal: 5,
    backgroundColor: '#E5484D',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: colors.creme,
  },
  badgeText: { fontFamily: fonts.bodyBold, fontSize: 12, color: '#fff' },
  togetherCard: {
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: colors.creme,
    minHeight: 120,
  },
  togetherBg: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  togetherContent: { padding: spacing.lg },
  moodRow: { flexDirection: 'row', gap: spacing.sm, marginTop: 6 },
  moodChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.cremeDoux,
    borderRadius: radius.md,
    paddingVertical: 8,
    paddingHorizontal: 10,
  },
  moodEmoji: { fontSize: 26 },
  editBar: {
    position: 'absolute',
    left: spacing.lg,
    right: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.encre,
    borderRadius: 22,
    paddingLeft: 16,
    paddingRight: 6,
    paddingVertical: 6,
  },
  editHint: { color: colors.creme, fontFamily: fonts.bodyMedium, fontSize: 14 },
  editDone: {
    backgroundColor: colors.ambre,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  editDoneTxt: { color: colors.encre, fontFamily: fonts.bodySemiBold, fontSize: 14 },
  moodGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: spacing.md,
    marginTop: spacing.sm,
  },
  moodOption: { width: '22%', alignItems: 'center', gap: 4, paddingVertical: spacing.sm },
  settingRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  codeBox: {
    backgroundColor: colors.encreDoux,
    borderRadius: radius.md,
    paddingVertical: spacing.md,
    alignItems: 'center',
    marginVertical: spacing.md,
  },
  codeText: { fontFamily: fonts.monoMedium, fontSize: 34, letterSpacing: 6, color: colors.ambre },
  countRow: { flexDirection: 'row', gap: spacing.md, marginTop: 8 },
  countUnit: { alignItems: 'center' },
  countValue: { fontFamily: fonts.monoMedium, fontSize: 36, color: colors.prune },
  countLabel: { fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.texteGris },
  backdrop: { flex: 1, backgroundColor: colors.overlay },
  sheet: {
    backgroundColor: colors.creme,
    padding: spacing.lg,
    paddingBottom: spacing.xxl,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    gap: spacing.md,
  },
});
