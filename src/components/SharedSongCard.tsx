import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Image } from 'expo-image';
import * as Clipboard from 'expo-clipboard';
import { colors } from '../theme/colors';
import { fonts, radius, spacing } from '../theme/typography';
import { useAuth } from '../store/auth';
import { toast } from '../store/toast';
import { supabase } from '../lib/supabase';
import { useT } from '../i18n';
import { ago } from '../i18n/format';

type SongRow = {
  id: string;
  author_id: string;
  url: string;
  title: string | null;
  artist: string | null;
  art_url: string | null;
  note: string | null;
  created_at: string;
};

/**
 * En haut de la Playlist : le dernier morceau que ta moitié t'a envoyé
 * (« Partager → Fil » depuis Spotify, Apple Music, Deezer, YouTube Music…),
 * et de quoi en envoyer un toi-même en collant un lien.
 */
export function SharedSongCard({
  onAdd,
}: {
  /** Ajouter le morceau à votre playlist commune. */
  onAdd: (t: { title: string; artist: string; artwork: string | null }) => void;
}) {
  const t = useT();
  const couple = useAuth((s) => s.couple);
  const profile = useAuth((s) => s.profile);
  const partnerName = useAuth((s) => s.partner?.display_name) ?? t('common.partner');
  const [theirs, setTheirs] = useState<SongRow | null>(null);
  const [mine, setMine] = useState<SongRow | null>(null);
  const [loading, setLoading] = useState(true);
  const [composing, setComposing] = useState(false);
  const [link, setLink] = useState('');
  const [note, setNote] = useState('');
  const [sending, setSending] = useState(false);

  const load = useCallback(async () => {
    if (!couple) return;
    const { data } = await supabase
      .from('shared_songs')
      .select('*')
      .eq('couple_id', couple.id)
      .order('created_at', { ascending: false })
      .limit(20);
    const rows = (data as SongRow[] | null) ?? [];
    setTheirs(rows.find((r) => r.author_id !== profile?.id) ?? null);
    setMine(rows.find((r) => r.author_id === profile?.id) ?? null);
    setLoading(false);
  }, [couple, profile?.id]);

  useEffect(() => {
    if (!couple) return;
    load();
    const ch = supabase
      .channel(`songs-${couple.id}-${Math.random().toString(36).slice(2, 8)}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'shared_songs', filter: `couple_id=eq.${couple.id}` },
        () => load(),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [couple, load]);

  const openComposer = async () => {
    setComposing(true);
    // Un lien de musique déjà copié ? On le colle tout seul.
    try {
      const clip = await Clipboard.getStringAsync();
      if (/https?:\/\/\S*(spotify|apple\.com|deezer|youtu|dzr|tidal|soundcloud|amazon)/i.test(clip)) setLink(clip.trim());
    } catch {
      // presse-papiers inaccessible
    }
  };

  const send = async () => {
    const url = link.trim();
    if (!url || sending) return;
    setSending(true);
    try {
      const { data, error } = await supabase.functions.invoke('widget-feed', {
        body: { action: 'share', url, note: note.trim() },
      });
      if (error || !data?.ok) throw error ?? new Error('share');
      toast(t('music.sentToast', { name: partnerName }));
      setLink('');
      setNote('');
      setComposing(false);
      load();
    } catch {
      toast(t('music.notRecognised'));
    } finally {
      setSending(false);
    }
  };

  const s = theirs;
  return (
    <View style={styles.card}>
      <Text style={styles.label}>🎧 {t('music.fromPartner', { name: partnerName }).toUpperCase()}</Text>

      {loading ? (
        <ActivityIndicator color={colors.ambre} style={{ marginVertical: spacing.md }} />
      ) : s?.title ? (
        <Pressable
          onPress={() => Linking.openURL(s.url).catch(() => {})}
          style={styles.trackRow}
          accessibilityRole="link"
          accessibilityLabel={t('music.openA11y', { title: s.title, artist: s.artist ?? '' })}
        >
          {s.art_url ? (
            <Image source={{ uri: s.art_url }} style={styles.art} contentFit="cover" transition={200} />
          ) : (
            <View style={[styles.art, styles.artEmpty]}>
              <Text style={{ fontSize: 26 }}>🎵</Text>
            </View>
          )}
          <View style={{ flex: 1 }}>
            <Text style={styles.title} numberOfLines={1}>
              {s.title}
            </Text>
            {s.artist ? (
              <Text style={styles.artist} numberOfLines={1}>
                {s.artist}
              </Text>
            ) : null}
            {s.note ? (
              <Text style={styles.note} numberOfLines={2}>
                « {s.note} »
              </Text>
            ) : null}
            <Text style={styles.status}>{t('music.sharedAgo', { when: ago(s.created_at) })}</Text>
          </View>
        </Pressable>
      ) : (
        <Text style={styles.empty}>{t('music.emptyPartner', { name: partnerName })}</Text>
      )}

      {s?.title ? (
        <Pressable
          onPress={() => onAdd({ title: s.title!, artist: s.artist ?? '', artwork: s.art_url ?? null })}
          style={styles.addBtn}
        >
          <Text style={styles.addTxt}>＋ {t('music.addToPlaylist')}</Text>
        </Pressable>
      ) : null}

      <View style={styles.meBox}>
        {composing ? (
          <View style={{ gap: spacing.sm }}>
            <TextInput
              value={link}
              onChangeText={setLink}
              placeholder={t('music.linkPlaceholder')}
              placeholderTextColor="rgba(251,246,239,0.45)"
              style={styles.input}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType={Platform.OS === 'ios' ? 'url' : 'default'}
            />
            <TextInput
              value={note}
              onChangeText={setNote}
              placeholder={t('music.notePlaceholder')}
              placeholderTextColor="rgba(251,246,239,0.45)"
              style={styles.input}
              maxLength={200}
            />
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <Pressable onPress={() => setComposing(false)} style={[styles.btn, styles.btnGhost]}>
                <Text style={styles.btnGhostTxt}>{t('common.cancel')}</Text>
              </Pressable>
              <Pressable onPress={send} disabled={!link.trim() || sending} style={[styles.btn, styles.btnMain, (!link.trim() || sending) && { opacity: 0.5 }]}>
                {sending ? <ActivityIndicator color={colors.encre} /> : <Text style={styles.btnMainTxt}>{t('music.send', { name: partnerName })}</Text>}
              </Pressable>
            </View>
          </View>
        ) : (
          <>
            <Text style={styles.tip}>{t('music.howTo')}</Text>
            {mine?.title ? (
              <Text style={styles.meTxt} numberOfLines={1}>
                {t('music.youSent', { title: mine.title, when: ago(mine.created_at) })}
              </Text>
            ) : null}
            <Pressable onPress={openComposer} style={styles.pasteBtn}>
              <Text style={styles.pasteTxt}>🔗 {t('music.pasteLink')}</Text>
            </Pressable>
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.encre,
    borderRadius: radius.lg,
    padding: spacing.md,
    marginBottom: spacing.md,
    gap: spacing.sm,
  },
  label: { fontFamily: fonts.bodySemiBold, fontSize: 11, letterSpacing: 1, color: colors.ambre },
  trackRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  art: { width: 64, height: 64, borderRadius: 10 },
  artEmpty: { backgroundColor: colors.encreDoux, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: fonts.bodySemiBold, fontSize: 16, color: colors.creme },
  artist: { fontFamily: fonts.bodyRegular, fontSize: 14, color: colors.cremeDoux, opacity: 0.85 },
  note: { fontFamily: fonts.bodyRegular, fontSize: 13, color: colors.creme, marginTop: 3, fontStyle: 'italic' },
  status: { fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.cremeDoux, marginTop: 3, opacity: 0.8 },
  empty: { fontFamily: fonts.bodyRegular, fontSize: 14, color: colors.cremeDoux, lineHeight: 20 },
  addBtn: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(251,246,239,0.12)',
    borderRadius: radius.md,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  addTxt: { fontFamily: fonts.bodySemiBold, fontSize: 13, color: colors.creme },
  meBox: {
    borderTopWidth: 1,
    borderTopColor: 'rgba(251,246,239,0.12)',
    paddingTop: spacing.sm,
    gap: 6,
  },
  tip: { fontFamily: fonts.bodyRegular, fontSize: 12, color: colors.cremeDoux, opacity: 0.8, lineHeight: 17 },
  meTxt: { fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.cremeDoux },
  pasteBtn: {
    backgroundColor: colors.ambre,
    borderRadius: 22,
    paddingVertical: 10,
    alignItems: 'center',
    marginTop: 2,
  },
  pasteTxt: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.encre },
  input: {
    backgroundColor: 'rgba(251,246,239,0.1)',
    borderRadius: radius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: colors.creme,
    fontFamily: fonts.bodyRegular,
    fontSize: 14,
  },
  btn: { flex: 1, borderRadius: 22, paddingVertical: 10, alignItems: 'center', justifyContent: 'center' },
  btnGhost: { borderWidth: 1, borderColor: 'rgba(251,246,239,0.25)' },
  btnGhostTxt: { fontFamily: fonts.bodySemiBold, fontSize: 14, color: colors.creme },
  btnMain: { backgroundColor: colors.ambre },
  btnMainTxt: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.encre },
});
