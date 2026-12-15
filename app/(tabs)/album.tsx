import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { decode } from 'base64-arraybuffer';
import { gpsFromExif } from '../../src/lib/exifgps';
import {
  Button,
  EmptyState,
  Input,
  Screen,
  ScreenHeader,
  ThemedText,
} from '../../src/components/ui';
import { colors } from '../../src/theme/colors';
import { radius, spacing } from '../../src/theme/typography';
import { useCoupleTable } from '../../src/hooks/useCoupleTable';
import { useAuth } from '../../src/store/auth';
import { useTabBarSpace } from '../../src/theme/tabBar';
import { supabase } from '../../src/lib/supabase';
import { pushToPartner } from '../../src/lib/push';
import { syncMediaWidgets } from '../../src/lib/widgets';
import { markSeen } from '../../src/lib/homeBadges';
import { useBadgeRefresh } from '../../src/store/badges';
import type { Photo } from '../../src/types/db';
import { DAY_SLOTS, slotTag, todayKey } from '../../src/lib/dayphotos';
import { toast } from '../../src/store/toast';
import { lang, t, useT } from '../../src/i18n';
import { shortDate } from '../../src/i18n/format';

/** Marque une photo envoyée pour le widget de ta moitié (colonne `challenge`). */
export const WIDGET_TAG = 'widget';

function photoDate(iso: string) {
  const d = new Date(iso);
  const day = new Intl.DateTimeFormat(lang(), { day: 'numeric', month: 'long', year: 'numeric' }).format(d);
  const time = new Intl.DateTimeFormat(lang(), { hour: '2-digit', minute: '2-digit' }).format(d);
  return t('album.photoDateAt', { day, time });
}
import { fonts } from '../../src/theme/typography';

const GAP = 4;
const COLS = 3;
const SIZE = (Dimensions.get('window').width - spacing.md * 2 - GAP * (COLS - 1)) / COLS;

export default function Album() {
  const t = useT();
  const tabSpace = useTabBarSpace();
  const { rows, loading, reload } = useCoupleTable<Photo>('photos');
  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = async () => { setRefreshing(true); await reload(); setRefreshing(false); };
  const couple = useAuth((s) => s.couple);
  const profile = useAuth((s) => s.profile);
  const partner = useAuth((s) => s.partner);

  const [urls, setUrls] = useState<Record<string, string>>({});

  // Ouvert depuis le widget « Dernière photo » (fil:///album?camera=1) :
  // on lance directement l'appareil photo.
  const router = useRouter();
  const { camera } = useLocalSearchParams<{ camera?: string }>();
  useEffect(() => {
    if (camera !== '1') return;
    router.setParams({ camera: '' });
    // Pas de nettoyage : vider le paramètre relance cet effet, ce qui
    // annulerait l'ouverture de l'appareil photo.
    setTimeout(() => pick(undefined, undefined, true, true), 350);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camera]);
  const [uploading, setUploading] = useState(false);
  // Photo destinée au widget de ta moitié (et non simple ajout à l'album).
  const [pendingWidget, setPendingWidget] = useState(false);
  const [pending, setPending] = useState<{
    base64: string;
    ext: string;
    lat: number | null;
    lng: number | null;
  } | null>(null);
  const [caption, setCaption] = useState('');
  const [viewer, setViewer] = useState<Photo | null>(null);
  const [pendingChallenge, setPendingChallenge] = useState<string | null>(null);
  const [dayOpen, setDayOpen] = useState(true);

  // Mémorise l'état plié/déplié du défi « journée à deux ».
  useEffect(() => {
    AsyncStorage.getItem('fil_album_day_open').then((v) => {
      if (v === '0') setDayOpen(false);
    });
  }, []);
  const toggleDay = () => {
    setDayOpen((o) => {
      const next = !o;
      AsyncStorage.setItem('fil_album_day_open', next ? '1' : '0');
      return next;
    });
  };

  // À l'ouverture de l'Album : on marque comme vu + on efface la pastille.
  useFocusEffect(
    React.useCallback(() => {
      markSeen('album');
      useBadgeRefresh.getState().refresh();
    }, []),
  );

  const dayKey = todayKey();
  // Photos de la journée, rangées par créneau : { slotKey: { mine, theirs } }
  const dayPhotos = React.useMemo(() => {
    const map: Record<string, { mine?: Photo; theirs?: Photo }> = {};
    for (const slot of DAY_SLOTS) map[slot.key] = {};
    for (const p of rows) {
      if (!p.challenge || !p.challenge.startsWith(`${dayKey}#`)) continue;
      const slotKey = p.challenge.split('#')[1];
      if (!map[slotKey]) continue;
      if (p.author_id === profile?.id) map[slotKey].mine = p;
      else if (p.author_id === partner?.id) map[slotKey].theirs = p;
    }
    return map;
  }, [rows, dayKey, profile?.id, partner?.id]);

  // On génère des URLs signées pour afficher les photos (bucket privé).
  useEffect(() => {
    const paths = rows.map((r) => r.storage_path).filter((p) => !urls[p]);
    if (paths.length === 0) return;
    (async () => {
      const { data } = await supabase.storage
        .from('photos')
        .createSignedUrls(paths, 60 * 60);
      if (data) {
        setUrls((prev) => {
          const next = { ...prev };
          data.forEach((d) => {
            if (d.signedUrl && d.path) next[d.path] = d.signedUrl;
          });
          return next;
        });
      }
    })();
  }, [rows, urls]);

  const pick = async (
    slotKey?: string,
    slotLabel?: string,
    fromCamera = false,
    forWidget = false,
  ) => {
    const perm = fromCamera
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert(
        fromCamera ? t('album.cameraDeniedTitle') : t('album.photosDeniedTitle'),
        t('album.permissionDeniedBody'),
      );
      return;
    }
    const options = {
      mediaTypes: ['images'] as ImagePicker.MediaType[],
      quality: 0.6,
      base64: true,
      exif: true,
    };
    let res: ImagePicker.ImagePickerResult;
    try {
      res = fromCamera
        ? await ImagePicker.launchCameraAsync(options)
        : await ImagePicker.launchImageLibraryAsync(options);
    } catch {
      // Pas d'appareil photo (simulateur, web) : on retombe sur la photothèque.
      if (!fromCamera) return;
      res = await ImagePicker.launchImageLibraryAsync(options);
    }
    if (res.canceled || !res.assets[0]?.base64) return;
    const asset = res.assets[0];
    const ext = (asset.uri.split('.').pop() || 'jpg').toLowerCase();

    // Où la photo a-t-elle été prise ? EXIF d'abord, sinon la position actuelle.
    let loc = gpsFromExif(asset.exif);
    if (!loc) {
      try {
        const perm = await Location.getForegroundPermissionsAsync();
        if (perm.granted) {
          const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
          loc = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        }
      } catch {}
    }

    setPending({
      base64: asset.base64!,
      ext: ext === 'png' ? 'png' : 'jpg',
      lat: loc?.lat ?? null,
      lng: loc?.lng ?? null,
    });
    setPendingWidget(forWidget);
    setPendingChallenge(forWidget ? WIDGET_TAG : slotKey ? slotTag(slotKey) : null);
    setCaption(slotLabel ?? '');
  };

  // Ajout simple à l'album : appareil photo ou photothèque.
  const addToAlbum = () => {
    Alert.alert(t('album.addToAlbumTitle'), undefined, [
      { text: t('album.takePhoto'), onPress: () => pick(undefined, undefined, true) },
      { text: t('album.chooseFromLibrary'), onPress: () => pick() },
      { text: t('common.cancel'), style: 'cancel' },
    ]);
  };

  const removePhoto = (photo: Photo) => {
    Alert.alert(t('album.deleteConfirmTitle'), t('album.deleteConfirmBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: async () => {
          setViewer(null);
          const { error } = await supabase.from('photos').delete().eq('id', photo.id);
          if (error) {
            Alert.alert(t('common.oops'), t('album.deleteFailed'));
            return;
          }
          supabase.storage.from('photos').remove([photo.storage_path]).then(() => {}, () => {});
          reload();
        },
      },
    ]);
  };

  const shareToChat = async (photo: Photo) => {
    if (!couple || !profile) return;
    setViewer(null);
    const { error } = await supabase.from('messages').insert({
      couple_id: couple.id,
      author_id: profile.id,
      body: null,
      // « photo:<chemin> » : la conversation affiche la photo de l'album.
      image_url: `photo:${photo.storage_path}`,
    });
    if (error) {
      Alert.alert(t('common.oops'), t('album.shareFailed'));
      return;
    }
    pushToPartner(partner?.id, `💬 ${profile.display_name}`, t('album.pushSharedPhoto'), 'message');
    toast(t('album.sharedToChatToast'));
  };

  const upload = async () => {
    if (!pending || !couple || !profile) return;
    setUploading(true);
    try {
      const path = `${couple.id}/${Date.now()}.${pending.ext}`;
      const { error: upErr } = await supabase.storage
        .from('photos')
        .upload(path, decode(pending.base64), {
          contentType: pending.ext === 'png' ? 'image/png' : 'image/jpeg',
        });
      if (upErr) throw upErr;

      const { error: insErr } = await supabase.from('photos').insert({
        couple_id: couple.id,
        author_id: profile.id,
        storage_path: path,
        caption: caption.trim() || null,
        challenge: pendingChallenge,
        lat: pending.lat,
        lng: pending.lng,
      });
      if (insErr) throw insErr;
      const legend = caption.trim();
      if (pendingWidget) {
        // Photo « pour son widget » : le téléphone de ta moitié la télécharge
        // à la réception de la notification et l'affiche sur l'écran d'accueil.
        let widgetUrl: string | undefined;
        try {
          const { data: signed } = await supabase.storage
            .from('photos')
            .createSignedUrl(path, 60 * 60 * 24);
          widgetUrl = signed?.signedUrl ?? undefined;
        } catch {}
        pushToPartner(
          partner?.id,
          `📸 ${profile.display_name}`,
          legend || t('album.pushWidgetPhoto'),
          'photo',
          {
            widget_photo_url: widgetUrl,
            widget_photo_caption: legend,
            widget_photo_from: profile.display_name,
          },
        );
        toast(t('album.sentToWidgetToast', { name: partner?.display_name ?? t('common.partner') }));
      } else {
        pushToPartner(
          partner?.id,
          `📸 ${profile.display_name}`,
          legend || t('album.pushAddedPhoto'),
          'photo',
        );
      }
      // Met aussi à jour tes propres widgets.
      syncMediaWidgets(couple.id, partner?.widget_photo_path, {
        id: profile.id,
        partnerName: partner?.display_name,
      });
      setPending(null);
      setCaption('');
      setPendingChallenge(null);
    } catch (e: any) {
      Alert.alert(t('album.uploadFailedTitle'), e?.message ?? t('album.tryAgain'));
    } finally {
      setUploading(false);
    }
  };

  return (
    <Screen>
      <ScreenHeader title={t('album.title')} subtitle={t('album.subtitle')} />
      <FlatList
        data={rows}
        keyExtractor={(p) => p.id}
        numColumns={COLS}
        columnWrapperStyle={{ gap: GAP }}
        contentContainerStyle={{ gap: GAP, padding: spacing.md, paddingBottom: tabSpace + 110 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.prune} />}
        ListHeaderComponent={
          <View style={styles.routineCard}>
            <Pressable onPress={toggleDay} style={styles.routineHead}>
              <View style={{ flex: 1 }}>
                <Text style={styles.challengeTag}>📸 {t('album.dayTitle')}</Text>
                <ThemedText variant="body" color={colors.cremeDoux} style={{ marginTop: 2 }}>
                  {dayOpen ? t('album.dayOpenHint') : t('album.dayClosedHint')}
                </ThemedText>
              </View>
              <Text style={styles.routineChevron}>{dayOpen ? '⌃' : '⌄'}</Text>
            </Pressable>
            {dayOpen && DAY_SLOTS.map((slot) => {
              const mine = dayPhotos[slot.key]?.mine;
              const theirs = dayPhotos[slot.key]?.theirs;
              return (
                <View key={slot.key} style={styles.slotRow}>
                  <View style={styles.slotHeader}>
                    <Text style={{ fontSize: 18 }}>{slot.emoji}</Text>
                    <Text style={styles.slotRowLabel} numberOfLines={1}>
                      {slot.label}
                    </Text>
                  </View>
                  <View style={styles.slotThumbs}>
                    <ChallengeSlot
                      label={t('common.you')}
                      photo={mine}
                      url={mine ? urls[mine.storage_path] : undefined}
                      onAdd={() => pick(slot.key, slot.label)}
                      onView={() => mine && setViewer(mine)}
                      isMine
                    />
                    <ChallengeSlot
                      label={partner?.display_name ?? t('common.partner')}
                      photo={theirs}
                      url={theirs ? urls[theirs.storage_path] : undefined}
                      onView={() => theirs && setViewer(theirs)}
                    />
                  </View>
                </View>
              );
            })}
          </View>
        }
        ListEmptyComponent={
          loading ? (
            <ActivityIndicator color={colors.prune} style={{ marginTop: 40 }} />
          ) : (
            <EmptyState
              emoji="📸"
              title={t('album.emptyTitle')}
              subtitle={t('album.emptySubtitle')}
            />
          )
        }
        renderItem={({ item }) => (
          <Pressable onPress={() => setViewer(item)}>
            <Image
              source={{ uri: urls[item.storage_path] }}
              style={styles.thumb}
              contentFit="cover"
              transition={200}
            />
            <Text style={styles.thumbDate}>
              {shortDate(item.created_at)}
            </Text>
            {item.challenge === WIDGET_TAG ? <Text style={styles.thumbTag}>📲</Text> : null}
          </Pressable>
        )}
      />

      <View style={[styles.addBar, { bottom: tabSpace }]}>
        <Button
          title="📸 Widget"
          onPress={() => pick(undefined, undefined, true, true)}
          style={{ flex: 1 }}
        />
        <Button
          title="＋ Album"
          variant="secondary"
          onPress={addToAlbum}
          style={{ flex: 1 }}
        />
      </View>

      {/* Aperçu + légende avant envoi */}
      <Modal visible={!!pending} transparent animationType="slide">
        <Pressable style={styles.backdrop} onPress={() => setPending(null)} />
        <View style={styles.sheet}>
          <ThemedText variant="title" center>
            {pendingWidget ? t('album.forWidgetOf', { name: partner?.display_name ?? t('common.partner') }) : t('album.addCaption')}
          </ThemedText>
          {pending ? (
            <Image
              source={{ uri: `data:image/${pending.ext};base64,${pending.base64}` }}
              style={styles.preview}
              contentFit="cover"
            />
          ) : null}
          <Input
            placeholder={t('album.captionPlaceholder')}
            value={caption}
            onChangeText={setCaption}
          />
          <Button
            title={pendingWidget ? t('album.sendToWidget') : t('album.addToAlbum')}
            onPress={upload}
            loading={uploading}
          />
        </View>
      </Modal>

      {/* Visionneuse plein écran */}
      <Modal visible={!!viewer} transparent animationType="fade">
        <Pressable style={styles.viewer} onPress={() => setViewer(null)}>
          {viewer ? (
            <>
              <Image
                source={{ uri: urls[viewer.storage_path] }}
                style={styles.full}
                contentFit="contain"
              />
              {viewer.caption ? (
                <Text style={styles.viewerCaption}>{viewer.caption}</Text>
              ) : null}
              <Text style={styles.viewerMeta}>
                {photoDate(viewer.created_at)} ·{' '}
                {viewer.author_id === profile?.id ? t('album.byYou') : t('album.byName', { name: partner?.display_name ?? t('common.partner') })}
                {viewer.challenge === WIDGET_TAG ? ` · ${t('album.widgetPhoto')}` : ''}
              </Text>
              <View style={styles.viewerActions}>
                <Pressable style={styles.viewerBtn} onPress={() => shareToChat(viewer)}>
                  <Text style={styles.viewerBtnTxt}>💬 {t('album.shareToChat')}</Text>
                </Pressable>
                <Pressable
                  style={[styles.viewerBtn, styles.viewerBtnDanger]}
                  onPress={() => removePhoto(viewer)}
                >
                  <Text style={styles.viewerBtnTxt}>🗑️ {t('common.delete')}</Text>
                </Pressable>
              </View>
            </>
          ) : null}
        </Pressable>
      </Modal>
    </Screen>
  );
}

function ChallengeSlot({
  label,
  photo,
  url,
  onAdd,
  onView,
  isMine,
}: {
  label: string;
  photo?: Photo;
  url?: string;
  onAdd?: () => void;
  onView?: () => void;
  isMine?: boolean;
}) {
  const t = useT();
  return (
    <View style={styles.slot}>
      {photo ? (
        <Pressable onPress={onView}>
          <Image source={{ uri: url }} style={styles.slotImg} contentFit="cover" transition={200} />
        </Pressable>
      ) : isMine ? (
        <Pressable onPress={onAdd} style={[styles.slotImg, styles.slotEmpty]}>
          <Text style={{ fontSize: 26 }}>＋</Text>
          <Text style={styles.slotAddTxt}>{t('album.takeChallenge')}</Text>
        </Pressable>
      ) : (
        <View style={[styles.slotImg, styles.slotEmpty]}>
          <Text style={{ fontSize: 22, opacity: 0.6 }}>⏳</Text>
          <Text style={styles.slotWaitTxt}>{t('album.waiting')}</Text>
        </View>
      )}
      <Text style={styles.slotLabel} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  routineCard: {
    backgroundColor: colors.prune,
    borderRadius: radius.lg,
    padding: spacing.lg,
    marginBottom: spacing.md,
  },
  routineHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  routineChevron: {
    fontSize: 22,
    color: colors.cremeDoux,
    fontWeight: '700',
    paddingHorizontal: 4,
  },
  challengeTag: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 12,
    letterSpacing: 1,
    color: colors.ambre,
  },
  slotRow: {
    marginTop: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.bordureClaire,
  },
  slotHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  slotRowLabel: { fontFamily: fonts.bodySemiBold, fontSize: 15, color: colors.creme, flex: 1 },
  slotThumbs: { flexDirection: 'row', gap: spacing.md },
  slot: { flex: 1, alignItems: 'center', gap: 6 },
  slotImg: {
    width: '100%',
    height: 90,
    borderRadius: radius.md,
    backgroundColor: colors.encreDoux,
  },
  slotEmpty: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.bordureClaire,
    borderStyle: 'dashed',
  },
  slotAddTxt: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.creme, marginTop: 2 },
  slotWaitTxt: { fontFamily: fonts.bodyRegular, fontSize: 13, color: colors.cremeDoux, marginTop: 2 },
  slotLabel: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.creme },
  thumb: { width: SIZE, height: SIZE, borderRadius: 6, backgroundColor: colors.cremeDoux },
  addBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    flexDirection: 'row',
    gap: spacing.sm,
  },
  backdrop: { flex: 1, backgroundColor: colors.overlay },
  sheet: {
    backgroundColor: colors.creme,
    padding: spacing.lg,
    paddingBottom: spacing.xxl,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    gap: spacing.md,
  },
  preview: { width: '100%', height: 260, borderRadius: radius.md },
  viewer: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.92)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  full: { width: '100%', height: '68%' },
  viewerMeta: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 13,
    textAlign: 'center',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
  },
  viewerActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: spacing.sm,
    padding: spacing.md,
  },
  viewerBtn: {
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  viewerBtnDanger: { backgroundColor: 'rgba(239,140,124,0.35)' },
  viewerBtnTxt: { color: '#fff', fontSize: 14, fontFamily: fonts.bodyMedium },
  thumbDate: {
    position: 'absolute',
    left: 4,
    bottom: 4,
    backgroundColor: 'rgba(0,0,0,0.5)',
    borderRadius: 6,
    paddingHorizontal: 5,
    paddingVertical: 1,
    overflow: 'hidden',
    color: '#fff',
    fontSize: 10,
  },
  thumbTag: { position: 'absolute', right: 4, top: 4, fontSize: 13 },
  viewerCaption: {
    color: '#fff',
    fontSize: 16,
    padding: spacing.lg,
    textAlign: 'center',
  },
});
