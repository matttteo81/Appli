import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import * as Notifications from 'expo-notifications';
import { decode } from 'base64-arraybuffer';
import DateTimePicker from '@react-native-community/datetimepicker';
import { Button, EmptyState, Screen, ThemedText } from '../src/components/ui';
import { colors } from '../src/theme/colors';
import { fonts, radius, spacing } from '../src/theme/typography';
import { useCoupleTable } from '../src/hooks/useCoupleTable';
import { useAuth } from '../src/store/auth';
import { supabase } from '../src/lib/supabase';
import { markSeen } from '../src/lib/homeBadges';
import { pushToPartner } from '../src/lib/push';
import type { LoveNote } from '../src/types/db';
import { t as tr, useT } from '../src/i18n';
import { longDate, timeOf } from '../src/i18n/format';

function frDate(iso: string) {
  const d = new Date(iso);
  return tr('notes.dateAt', { date: longDate(d, false), time: timeOf(d) });
}

export default function Notes() {
  const router = useRouter();
  const t = useT();
  const couple = useAuth((s) => s.couple);
  const profile = useAuth((s) => s.profile);
  const partner = useAuth((s) => s.partner);
  const { rows, loading } = useCoupleTable<LoveNote>('love_notes', 'created_at', false);
  useEffect(() => { markSeen('notes'); }, []);

  const [composing, setComposing] = useState(false);
  const [body, setBody] = useState('');
  const [scheduled, setScheduled] = useState(false);
  const [revealAt, setRevealAt] = useState<Date>(() => new Date(Date.now() + 24 * 3600 * 1000));
  const [pickerOpen, setPickerOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [opened, setOpened] = useState<LoveNote | null>(null);
  const [pic, setPic] = useState<{ base64: string; ext: string; uri: string } | null>(null);
  const [urls, setUrls] = useState<Record<string, string>>({});

  const now = Date.now();
  const isLocked = (n: LoveNote) => n.reveal_at != null && new Date(n.reveal_at).getTime() > Date.now();

  // Liens des photos qu'on a le droit de voir (les miennes, et celles déjà ouvrables).
  useEffect(() => {
    const paths = rows
      .filter((n) => n.image_path && (n.author_id === profile?.id || !isLocked(n)))
      .map((n) => n.image_path as string)
      .filter((p) => !urls[p]);
    if (paths.length === 0) return;
    let active = true;
    supabase.storage
      .from('photos')
      .createSignedUrls(paths, 60 * 60)
      .then(({ data }) => {
        if (!active || !data) return;
        setUrls((prev) => {
          const next = { ...prev };
          data.forEach((d) => { if (d.signedUrl && d.path) next[d.path] = d.signedUrl; });
          return next;
        });
      });
    return () => { active = false; };
  }, [rows]); // eslint-disable-line react-hooks/exhaustive-deps

  // Rappel local : prévient quand une capsule qui m'est adressée s'ouvre.
  useEffect(() => {
    (async () => {
      try {
        const { status } = await Notifications.getPermissionsAsync();
        if (status !== 'granted') return;
        for (const n of rows) {
          if (n.author_id === profile?.id || !n.reveal_at) continue;
          const when = new Date(n.reveal_at);
          if (when.getTime() <= Date.now() + 60000) continue;
          await Notifications.scheduleNotificationAsync({
            identifier: `capsule-${n.id}`,
            content: {
              title: t('capsules.notifOpenTitle'),
              body: t('capsules.notifOpenBody', { name: partner?.display_name ?? t('common.partner') }),
              data: { type: 'capsule' },
            },
            trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: when },
          });
        }
      } catch {}
    })();
  }, [rows, profile?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const pickImage = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert(t('capsules.permDeniedTitle'), t('capsules.permDeniedBody'));
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8, base64: true });
    if (res.canceled || !res.assets[0]?.base64) return;
    const a = res.assets[0];
    const ext = (a.uri.split('.').pop() || 'jpg').toLowerCase();
    setPic({ base64: a.base64!, ext: ext === 'png' ? 'png' : 'jpg', uri: a.uri });
  };

  const send = async () => {
    const text = body.trim();
    if ((!text && !pic) || !couple || !profile) return;
    setSending(true);
    try {
      let image_path: string | null = null;
      if (pic) {
        const path = `${couple.id}/capsules/${Date.now()}.${pic.ext}`;
        const up = await supabase.storage
          .from('photos')
          .upload(path, decode(pic.base64), { contentType: pic.ext === 'png' ? 'image/png' : 'image/jpeg' });
        if (up.error) throw up.error;
        image_path = path;
      }
      const { error } = await supabase.from('love_notes').insert({
        couple_id: couple.id,
        author_id: profile.id,
        to_id: partner?.id ?? null,
        body: text,
        image_path,
        reveal_at: scheduled ? revealAt.toISOString() : null,
      });
      if (error) throw error;
      pushToPartner(
        partner?.id,
        `💌 ${profile.display_name}`,
        scheduled ? t('notes.pushSealed') : t('notes.pushSent'),
      );
      setBody('');
      setPic(null);
      setScheduled(false);
      setComposing(false);
    } catch (e: any) {
      Alert.alert(t('common.oops'), e?.message ?? t('capsules.createError'));
    } finally {
      setSending(false);
    }
  };

  const openNote = async (n: LoveNote) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    if (!n.opened) {
      await supabase
        .from('love_notes')
        .update({ opened: true, opened_at: new Date().toISOString() })
        .eq('id', n.id);
    }
    setOpened({ ...n, opened: true });
  };

  const remove = (n: LoveNote) => {
    Alert.alert(t('capsules.deleteConfirm'), undefined, [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: async () => {
          await supabase.from('love_notes').delete().eq('id', n.id);
          if (n.image_path) supabase.storage.from('photos').remove([n.image_path]).catch(() => {});
        },
      },
    ]);
  };

  /** Petite vignette de la photo jointe, quand on a le droit de la voir. */
  const thumb = (n: LoveNote) =>
    n.image_path && urls[n.image_path] ? (
      <Image source={{ uri: urls[n.image_path] }} style={styles.thumb} contentFit="cover" />
    ) : null;

  const renderNote = (n: LoveNote) => {
    const mine = n.author_id === profile?.id;
    const locked = n.reveal_at != null && new Date(n.reveal_at).getTime() > now;

    // Note que J'AI envoyée : je vois son statut, pas de mystère.
    if (mine) {
      return (
        <Pressable onLongPress={() => remove(n)} style={[styles.env, styles.sent]}>
          <Text style={styles.stamp}>➤</Text>
          <View style={{ flex: 1 }}>
            <ThemedText variant="label" color={colors.texteGris}>
              {t('notes.sentTo', { name: partner?.display_name?.toUpperCase() ?? '❤' })}
            </ThemedText>
            {n.body ? (
              <ThemedText variant="body" color={colors.texteSombre} numberOfLines={2} style={{ marginTop: 2 }}>
                {n.body}
              </ThemedText>
            ) : null}
            <ThemedText variant="body" color={locked ? colors.corail : colors.sauge} style={{ marginTop: 4, fontSize: 13 }}>
              {locked
                ? t('notes.sealedUntil', { date: frDate(n.reveal_at!) })
                : n.opened
                ? t('notes.openedOn', { date: n.opened_at ? frDate(n.opened_at) : '' })
                : t('notes.notOpenedYet')}
            </ThemedText>
          </View>
          {thumb(n)}
        </Pressable>
      );
    }

    // Note que J'AI reçue.
    if (locked) {
      return (
        <View style={[styles.env, styles.locked]}>
          <Text style={styles.stampBig}>🔒</Text>
          <View style={{ flex: 1 }}>
            <ThemedText variant="title" color={colors.creme}>{t('notes.sealedSurprise')}</ThemedText>
            <ThemedText variant="body" color={colors.creme} style={{ opacity: 0.85, marginTop: 2 }}>
              {t('notes.openableOn', { date: frDate(n.reveal_at!) })}
            </ThemedText>
          </View>
        </View>
      );
    }

    // Ouvrable maintenant.
    return (
      <Pressable onPress={() => openNote(n)} onLongPress={() => remove(n)} style={[styles.env, n.opened ? styles.read : styles.unread]}>
        <Text style={styles.stampBig}>{n.opened ? '💌' : '✉️'}</Text>
        <View style={{ flex: 1 }}>
          <ThemedText variant="title" color={n.opened ? colors.encre : colors.creme}>
            {n.opened ? t('notes.noteFrom', { name: partner?.display_name ?? '❤' }) : t('notes.noteWaiting')}
          </ThemedText>
          {n.opened ? (
            n.body ? (
              <ThemedText variant="body" color={colors.texteSombre} numberOfLines={2} style={{ marginTop: 2 }}>
                {n.body}
              </ThemedText>
            ) : null
          ) : (
            <ThemedText variant="body" color={colors.creme} style={{ opacity: 0.9, marginTop: 2 }}>
              {t('notes.tapToOpen')}
            </ThemedText>
          )}
        </View>
        {n.opened ? thumb(n) : null}
      </Pressable>
    );
  };

  return (
    <Screen edges={['top']}>
      <View style={styles.head}>
        <Pressable onPress={() => router.back()} hitSlop={12}>
          <ThemedText variant="bodyMedium" color={colors.corail}>‹ {t('common.back')}</ThemedText>
        </Pressable>
        <ThemedText variant="title">{t('capsules.title')} 🔒</ThemedText>
        <View style={{ width: 50 }} />
      </View>

      {loading ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={colors.prune} />
        </View>
      ) : rows.length === 0 ? (
        <EmptyState emoji="💌" title={t('notes.emptyTitle')} subtitle={t('notes.emptySubtitle')} />
      ) : (
        <FlatList
          data={rows}
          keyExtractor={(n) => n.id}
          contentContainerStyle={{ padding: spacing.lg, gap: spacing.sm, paddingBottom: 100 }}
          renderItem={({ item }) => renderNote(item)}
        />
      )}

      <Pressable style={styles.fab} onPress={() => setComposing(true)}>
        <Text style={{ fontSize: 26 }}>✍️</Text>
      </Pressable>

      {/* Rédaction */}
      <Modal visible={composing} animationType="slide" transparent onRequestClose={() => setComposing(false)}>
        <KeyboardAvoidingView style={styles.modalWrap} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={styles.sheet}>
            <ThemedText variant="title" center>{t('notes.noteFor', { name: partner?.display_name ?? '❤' })}</ThemedText>
            <TextInput
              placeholder={t('notes.bodyPlaceholder')}
              placeholderTextColor={colors.texteGris}
              value={body}
              onChangeText={setBody}
              multiline
              style={styles.area}
            />
            {pic ? (
              <View style={styles.picRow}>
                <Image source={{ uri: pic.uri }} style={styles.picPreview} contentFit="cover" />
                <Pressable onPress={() => setPic(null)} hitSlop={8}>
                  <ThemedText variant="bodyMedium" color={colors.corail}>{t('capsules.removePhoto')}</ThemedText>
                </Pressable>
              </View>
            ) : (
              <Pressable onPress={pickImage} style={styles.dateBtn}>
                <ThemedText variant="bodyMedium" color={colors.prune}>📷 {t('capsules.addPhoto')}</ThemedText>
              </Pressable>
            )}
            <View style={styles.switchRow}>
              <View style={{ flex: 1 }}>
                <ThemedText variant="bodyMedium">{t('notes.scheduleOpening')}</ThemedText>
                <ThemedText variant="body" color={colors.texteGris} style={{ fontSize: 13 }}>
                  {scheduled ? t('notes.sealedUntilShort', { date: frDate(revealAt.toISOString()) }) : t('notes.openableNow')}
                </ThemedText>
              </View>
              <Switch value={scheduled} onValueChange={setScheduled} trackColor={{ true: colors.ambre }} />
            </View>
            {scheduled ? (
              <Pressable onPress={() => setPickerOpen(true)} style={styles.dateBtn}>
                <ThemedText variant="bodyMedium" color={colors.prune}>📅 {frDate(revealAt.toISOString())}</ThemedText>
              </Pressable>
            ) : null}
            {pickerOpen ? (
              <DateTimePicker
                themeVariant="light"
                accentColor={colors.corail}
                value={revealAt}
                mode="datetime"
                minimumDate={new Date()}
                onChange={(_, d) => {
                  if (Platform.OS !== 'ios') setPickerOpen(false);
                  if (d) setRevealAt(d);
                }}
              />
            ) : null}
            <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm }}>
              <Button title={t('common.cancel')} variant="ghost" onPress={() => setComposing(false)} style={{ flex: 1 }} />
              <Button title={t('notes.seal')} onPress={send} loading={sending} disabled={!body.trim() && !pic} style={{ flex: 1 }} />
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Lecture d'une note ouverte */}
      <Modal visible={!!opened} animationType="fade" transparent onRequestClose={() => setOpened(null)}>
        <Pressable style={styles.readWrap} onPress={() => setOpened(null)}>
          <View style={styles.card}>
            {opened?.image_path && urls[opened.image_path] ? (
              <Image source={{ uri: urls[opened.image_path] }} style={styles.readImg} contentFit="cover" />
            ) : (
              <Text style={{ fontSize: 40, textAlign: 'center' }}>💌</Text>
            )}
            {opened?.body ? (
              <ThemedText variant="body" center color={colors.texteSombre} style={{ fontSize: 18, lineHeight: 28, marginVertical: spacing.md }}>
                {opened.body}
              </ThemedText>
            ) : <View style={{ height: spacing.md }} />}
            <ThemedText variant="label" center color={colors.texteGris}>
              — {partner?.display_name ?? '❤'}
            </ThemedText>
          </View>
        </Pressable>
      </Modal>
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
  env: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    borderRadius: radius.lg,
    padding: spacing.md,
  },
  sent: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: colors.bordure },
  locked: { backgroundColor: colors.prune },
  unread: { backgroundColor: colors.corail },
  read: { backgroundColor: colors.cremeDoux, borderWidth: 1, borderColor: colors.bordure },
  stamp: { fontSize: 20, color: colors.sauge },
  stampBig: { fontSize: 30 },
  fab: {
    position: 'absolute',
    right: spacing.lg,
    bottom: spacing.xl,
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: colors.ambre,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: colors.encre,
    shadowOpacity: 0.25,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 5,
  },
  modalWrap: { flex: 1, justifyContent: 'flex-end', backgroundColor: colors.overlay },
  sheet: {
    backgroundColor: colors.creme,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  area: {
    minHeight: 120,
    backgroundColor: '#FFFFFF',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.bordure,
    padding: spacing.md,
    fontFamily: fonts.bodyRegular,
    fontSize: 16,
    color: colors.texteSombre,
    textAlignVertical: 'top',
  },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.xs },
  dateBtn: {
    backgroundColor: colors.cremeDoux,
    borderRadius: radius.md,
    padding: spacing.md,
    alignItems: 'center',
  },
  thumb: { width: 52, height: 52, borderRadius: radius.md },
  picRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  picPreview: { width: 72, height: 72, borderRadius: radius.md },
  readImg: { width: '100%', aspectRatio: 1, borderRadius: radius.lg },
  readWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.overlay, padding: spacing.lg },
  card: {
    backgroundColor: colors.creme,
    borderRadius: radius.xl,
    padding: spacing.xl,
    width: '100%',
    maxWidth: 360,
  },
});
