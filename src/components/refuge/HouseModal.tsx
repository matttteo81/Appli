import React, { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { KTile } from './VillageScene';
import { supabase } from '../../lib/supabase';
import { colors } from '../../theme/colors';
import { fonts, spacing } from '../../theme/typography';
import { useT } from '../../i18n';
import { FOODS, GOODS, type FoodId, type GoodId } from '../../lib/refuge';

type Frame = { id: string; url: string };

/**
 * L'intérieur de notre maison : nos vraies photos de l'album dans des cadres,
 * et la boîte aux lettres avec les capsules qui nous attendent.
 */
export function HouseModal({
  visible,
  onClose,
  coupleId,
  myId,
  onOpenCapsules,
  pantry,
  goods,
}: {
  visible: boolean;
  onClose: () => void;
  coupleId: string;
  myId: string;
  onOpenCapsules: () => void;
  pantry: Partial<Record<FoodId, number>>;
  goods: Partial<Record<GoodId, number>>;
}) {
  const t = useT();
  const [frames, setFrames] = useState<Frame[] | null>(null);
  const [zoom, setZoom] = useState<number | null>(null);
  const [mail, setMail] = useState<{ ready: number; waiting: number } | null>(null);

  useEffect(() => {
    if (!visible) return;
    let alive = true;
    (async () => {
      const [ph, notes] = await Promise.all([
        // Seulement les moments capturés au refuge (pas l'album du couple).
        supabase.storage
          .from('photos')
          .list(`${coupleId}/refuge`, { limit: 40, sortBy: { column: 'name', order: 'desc' } }),
        supabase
          .from('love_notes')
          .select('id, reveal_at')
          .eq('couple_id', coupleId)
          .neq('author_id', myId)
          .eq('opened', false),
      ]);
      const rows = (ph.data ?? [])
        .filter((o) => o.name.endsWith('.jpg'))
        .map((o) => ({ id: o.name, storage_path: `${coupleId}/refuge/${o.name}` }));
      let list: Frame[] = [];
      if (rows.length) {
        const { data } = await supabase.storage.from('photos').createSignedUrls(rows.map((r) => r.storage_path), 60 * 60);
        list = rows
          .map((r, i) => ({ id: r.id, url: data?.[i]?.signedUrl ?? '' }))
          .filter((f) => !!f.url);
      }
      const now = Date.now();
      const n = (notes.data as { reveal_at: string | null }[] | null) ?? [];
      if (!alive) return;
      setFrames(list);
      setMail({
        ready: n.filter((x) => !x.reveal_at || Date.parse(x.reveal_at) <= now).length,
        waiting: n.filter((x) => x.reveal_at && Date.parse(x.reveal_at) > now).length,
      });
    })().catch(() => {
      if (alive) {
        setFrames([]);
        setMail({ ready: 0, waiting: 0 });
      }
    });
    return () => {
      alive = false;
    };
  }, [visible, coupleId, myId]);

  const mailLine = !mail
    ? '…'
    : mail.ready > 0
      ? t('refuge.house.ready', { count: mail.ready })
      : mail.waiting > 0
        ? t('refuge.house.waiting', { count: mail.waiting })
        : t('refuge.house.empty');

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.room} onPress={() => {}}>
          {/* Mur avec papier peint */}
          <View style={styles.wall}>
            {Array.from({ length: 9 }).map((_, i) => (
              <View key={i} style={[styles.stripe, { left: `${i * 12 + 4}%` }]} />
            ))}
            <Text style={styles.title}>{t('refuge.place.house')}</Text>

            {/* Les cadres */}
            <View style={styles.frames}>
              {frames && frames.length === 0 ? (
                <View style={[styles.frame, styles.frameEmpty]}>
                  <Text style={styles.emptyTxt}>{t('refuge.house.noPhotos')}</Text>
                </View>
              ) : (
                (frames ?? []).slice(0, 4).map((f, i) => (
                  <Pressable
                    key={f.id}
                    onPress={() => setZoom(i)}
                    accessibilityRole="imagebutton"
                    accessibilityLabel={t('refuge.house.photos')}
                    style={[styles.frame, { transform: [{ rotate: `${[-2, 1.5, 1, -1.5][i] ?? 0}deg` }] }]}
                  >
                    <Image source={{ uri: f.url }} style={styles.photo} contentFit="cover" />
                    {i === 3 && frames && frames.length > 4 ? (
                      <View style={styles.more}>
                        <Text style={styles.moreTxt}>+{frames.length - 4}</Text>
                      </View>
                    ) : null}
                  </Pressable>
                ))
              )}
            </View>
          </View>

          {/* L'étagère du garde-manger */}
          <View style={styles.shelf}>
            <Text style={styles.shelfTitle}>{t('refuge.house.pantry')}</Text>
            {FOODS.some((f) => (pantry[f.id] ?? 0) > 0) || GOODS.some((g) => (goods[g.id] ?? 0) > 0) ? (
              <View style={styles.shelfRow}>
                {FOODS.filter((f) => (pantry[f.id] ?? 0) > 0).map((f) => (
                  <View key={f.id} style={styles.jar}>
                    <KTile sheet="farm" tile={f.tile} size={30} />
                    <Text style={styles.jarTxt}>×{pantry[f.id]}</Text>
                  </View>
                ))}
                {GOODS.filter((g) => (goods[g.id] ?? 0) > 0).map((g) => (
                  <View key={g.id} style={styles.jar}>
                    <Text style={{ fontSize: 22 }}>{g.emoji}</Text>
                    <Text style={styles.jarTxt}>×{goods[g.id]}</Text>
                  </View>
                ))}
              </View>
            ) : (
              <Text style={styles.shelfEmpty}>{t('refuge.house.pantryEmpty')}</Text>
            )}
            <View style={styles.plankShelf} />
          </View>

          {/* Le plancher, la plante et la boîte aux lettres */}
          <View style={styles.floor}>
            {Array.from({ length: 5 }).map((_, i) => (
              <View key={i} style={[styles.plank, { top: i * 22 }]} />
            ))}
            <View style={styles.rug} />
            <View style={styles.furniture}>
              <KTile sheet="farm" tile={83} size={56} />
              <Pressable onPress={onOpenCapsules} style={styles.mailbox} accessibilityRole="button">
                <Text style={styles.mailIcon}>{mail && mail.ready > 0 ? '📬' : '📪'}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={styles.mailTitle}>{t('refuge.house.mailbox')}</Text>
                  <Text style={styles.mailTxt}>{mailLine}</Text>
                </View>
                <Text style={styles.chev}>›</Text>
              </Pressable>
              <KTile sheet="farm" tile={85} size={48} />
            </View>
          </View>

          <Pressable onPress={onClose} style={styles.close} accessibilityRole="button">
            <Text style={styles.closeTxt}>{t('common.close')}</Text>
          </Pressable>
        </Pressable>
      </Pressable>
      {zoom !== null && frames?.[zoom] ? (
        <Pressable style={styles.zoom} onPress={() => setZoom(null)} accessibilityRole="button" accessibilityLabel={t('common.close')}>
          <Image source={{ uri: frames[zoom].url }} style={styles.zoomImg} contentFit="contain" />
          {frames.length > 1 ? (
            <View style={styles.zoomNav}>
              <Pressable onPress={() => setZoom((zoom + frames.length - 1) % frames.length)} hitSlop={12} style={styles.navBtn}>
                <Text style={styles.navTxt}>‹</Text>
              </Pressable>
              <Text style={styles.navCount}>
                {zoom + 1} / {frames.length}
              </Text>
              <Pressable onPress={() => setZoom((zoom + 1) % frames.length)} hitSlop={12} style={styles.navBtn}>
                <Text style={styles.navTxt}>›</Text>
              </Pressable>
            </View>
          ) : null}
        </Pressable>
      ) : null}
    </Modal>
  );
}

const INK = '#26203a';

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: colors.overlay, justifyContent: 'center', padding: spacing.md },
  room: { borderRadius: 18, overflow: 'hidden', borderWidth: 4, borderColor: '#6c5235', backgroundColor: '#E9C9A1' },
  wall: { backgroundColor: '#F1D9B5', paddingTop: spacing.md, paddingBottom: spacing.lg, paddingHorizontal: spacing.md, gap: spacing.md },
  stripe: { position: 'absolute', top: 0, bottom: 0, width: 6, backgroundColor: 'rgba(192, 88, 78, 0.12)' },
  title: { fontFamily: fonts.displayBold, fontSize: 24, color: colors.encre, textAlign: 'center' },
  frames: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 14 },
  frame: {
    width: '42%',
    aspectRatio: 1,
    backgroundColor: '#FBF6EF',
    borderWidth: 6,
    borderColor: '#8A6D4B',
    padding: 3,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 3 },
  },
  more: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(27,27,58,0.45)', alignItems: 'center', justifyContent: 'center' },
  moreTxt: { fontFamily: fonts.bodyBold, fontSize: 20, color: '#fff' },
  zoom: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(10,10,25,0.92)', alignItems: 'center', justifyContent: 'center' },
  zoomImg: { width: '94%', height: '75%' },
  zoomNav: { flexDirection: 'row', alignItems: 'center', gap: 24, marginTop: spacing.md },
  navBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.15)', alignItems: 'center', justifyContent: 'center' },
  navTxt: { fontSize: 28, color: '#fff', marginTop: -3 },
  navCount: { fontFamily: fonts.bodySemiBold, fontSize: 15, color: '#fff' },
  frameEmpty: { width: '90%', aspectRatio: 2.2, justifyContent: 'center', padding: spacing.md },
  emptyTxt: { fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.texteSombre, textAlign: 'center' },
  photo: { flex: 1 },
  shelf: { backgroundColor: '#E7C79C', paddingHorizontal: spacing.md, paddingTop: spacing.sm, gap: 6 },
  shelfTitle: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.encre },
  shelfRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  jar: { alignItems: 'center', backgroundColor: '#FBF2DE', borderRadius: 8, borderWidth: 2, borderColor: '#8A6D4B', paddingHorizontal: 6, paddingVertical: 3, minWidth: 44 },
  jarTxt: { fontFamily: fonts.bodySemiBold, fontSize: 11, color: colors.encre },
  shelfEmpty: { fontFamily: fonts.bodyRegular, fontSize: 12, color: colors.texteSombre },
  plankShelf: { height: 8, marginHorizontal: -spacing.md, backgroundColor: '#8A6D4B', borderTopWidth: 2, borderTopColor: '#6c5235' },
  floor: { height: 120, backgroundColor: '#B98A58', borderTopWidth: 4, borderTopColor: '#6c5235' },
  plank: { position: 'absolute', left: 0, right: 0, height: 2, backgroundColor: 'rgba(80, 50, 25, 0.25)' },
  rug: { position: 'absolute', left: '18%', right: '18%', bottom: 10, height: 34, borderRadius: 40, backgroundColor: '#C0584E', borderWidth: 3, borderColor: '#9c443c' },
  furniture: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', paddingHorizontal: spacing.sm, marginTop: 14 },
  mailbox: {
    flex: 1,
    marginHorizontal: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FBF6EF',
    borderRadius: 12,
    borderWidth: 2,
    borderColor: INK,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  mailIcon: { fontSize: 26 },
  mailTitle: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.encre },
  mailTxt: { fontFamily: fonts.bodyRegular, fontSize: 12, color: colors.texteSombre },
  chev: { fontFamily: fonts.bodyBold, fontSize: 22, color: colors.texteGris },
  close: { alignSelf: 'center', marginVertical: spacing.md, backgroundColor: '#F2D06B', borderRadius: 12, borderWidth: 2, borderColor: INK, paddingHorizontal: 22, paddingVertical: 6 },
  closeTxt: { fontFamily: fonts.bodySemiBold, fontSize: 14, color: colors.encre },
});
