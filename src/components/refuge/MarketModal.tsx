import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Toast } from '../Toast';
import { KTile } from './VillageScene';
import { colors } from '../../theme/colors';
import { fonts, radius, spacing } from '../../theme/typography';
import { useT } from '../../i18n';
import { FOODS, GOODS, type FoodId, type GoodId } from '../../lib/refuge';

/**
 * Le marché : un vieux fermier (ou une vieille fermière) passe un jour sur
 * deux vendre de la nourriture pour les animaux, contre nos graines. Ce
 * qu'on achète va dans le garde-manger de la maison.
 */
export function MarketModal({
  visible,
  onClose,
  seeds,
  pantry,
  open,
  lady,
  onBuy,
}: {
  visible: boolean;
  onClose: () => void;
  seeds: number;
  pantry: Partial<Record<FoodId, number>>;
  /** Le marchand est-il là aujourd'hui ? */
  open: boolean;
  lady: boolean;
  onBuy: (food: FoodId) => Promise<void>;
}) {
  const t = useT();
  const [busy, setBusy] = useState<string | null>(null);
  const run = async (key: string, fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(key);
    try {
      await fn();
    } finally {
      setBusy(null);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <View style={styles.sheet}>
        <View style={styles.head}>
          <Text style={styles.title}>{t('refuge.place.market')}</Text>
          <View style={styles.seeds}>
            <Text style={styles.seedsTxt}>🌱 {seeds}</Text>
          </View>
        </View>

        {!open ? (
          <View style={styles.closed}>
            <Text style={styles.closedIcon}>🪧</Text>
            <Text style={styles.closedTitle}>{t('refuge.vendor.closedTitle')}</Text>
            <Text style={styles.sub}>{t('refuge.vendor.closedBody')}</Text>
          </View>
        ) : (
          <>
            <Text style={styles.sub}>
              {t(lady ? 'refuge.vendor.lady' : 'refuge.vendor.man')} {t('refuge.shop.subtitle')}
            </Text>
            <ScrollView contentContainerStyle={styles.grid}>
              {FOODS.map((f) => (
                <View key={f.id} style={styles.card}>
                  <KTile sheet="farm" tile={f.tile} size={48} />
                  <Text style={styles.food}>{t(`refuge.food.${f.id}`)}</Text>
                  <Text style={styles.stock}>{t('refuge.shop.stock', { n: pantry[f.id] ?? 0 })}</Text>
                  <Pressable
                    onPress={() => run(`buy-${f.id}`, () => onBuy(f.id))}
                    disabled={!!busy}
                    style={[styles.btn, seeds < f.price && styles.btnOff]}
                    accessibilityRole="button"
                    accessibilityLabel={`${t('refuge.shop.buy')} ${t(`refuge.food.${f.id}`)}, ${f.price}`}
                  >
                    <Text style={styles.btnTxt}>
                      {t('refuge.shop.buy')} · 🌱{f.price}
                    </Text>
                  </Pressable>
                </View>
              ))}
            </ScrollView>
          </>
        )}
        <Text style={styles.tip}>{t('refuge.board.seedsTip')}</Text>
      </View>
      <Toast top={90} />
    </Modal>
  );
}

/**
 * Notre marché : on y vend ce que donnent nos animaux (œufs, laine, lard)
 * contre des graines.
 */
export function OurMarketModal({
  visible,
  onClose,
  seeds,
  goods,
  onSell,
}: {
  visible: boolean;
  onClose: () => void;
  seeds: number;
  goods: Partial<Record<GoodId, number>>;
  onSell: (good: GoodId) => Promise<void>;
}) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <View style={styles.sheet}>
        <View style={styles.head}>
          <Text style={styles.title}>{t('refuge.place.ourMarket')}</Text>
          <View style={styles.seeds}>
            <Text style={styles.seedsTxt}>🌱 {seeds}</Text>
          </View>
        </View>
        <Text style={styles.sub}>{t('refuge.ourMarket.body')}</Text>
        <View style={{ gap: 8 }}>
          {GOODS.map((g) => {
            const n = goods[g.id] ?? 0;
            return (
              <View key={g.id} style={styles.row}>
                <Text style={styles.goodIcon}>{g.emoji}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={styles.food}>
                    {t(`refuge.goods.${g.id}.name`)} ×{n}
                  </Text>
                  <Text style={styles.stock}>{t(`refuge.goods.${g.id}.from`)}</Text>
                </View>
                <Pressable
                  disabled={busy || n < 1}
                  onPress={async () => {
                    setBusy(true);
                    try {
                      await onSell(g.id);
                    } finally {
                      setBusy(false);
                    }
                  }}
                  style={[styles.btn, styles.sell, n < 1 && styles.btnOff]}
                  accessibilityRole="button"
                >
                  <Text style={styles.btnTxt}>
                    {t('refuge.ourMarket.sell')} · 🌱{g.price}
                  </Text>
                </Pressable>
              </View>
            );
          })}
        </View>
        <Text style={styles.tip}>{t('refuge.ourMarket.tip')}</Text>
      </View>
      <Toast top={90} />
    </Modal>
  );
}

/** Une petite fenêtre simple (notre marché, le panneau d'affichage). */
export function InfoModal({
  visible,
  onClose,
  title,
  children,
}: {
  visible: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
}) {
  const t = useT();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={[styles.backdrop, styles.center]} onPress={onClose}>
        <Pressable style={styles.board} onPress={() => {}}>
          <Text style={styles.boardTitle}>{title}</Text>
          <View style={styles.paper}>{children}</View>
          <Pressable onPress={onClose} style={[styles.btn, { alignSelf: 'center', paddingHorizontal: 22 }]} accessibilityRole="button">
            <Text style={styles.btnTxt}>{t('common.close')}</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const WOOD = '#8A6D4B';
const INK = '#26203a';

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: colors.overlay },
  center: { justifyContent: 'center', padding: spacing.lg },
  sheet: {
    maxHeight: '82%',
    backgroundColor: '#F6E7C8',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 4,
    borderColor: WOOD,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontFamily: fonts.displayBold, fontSize: 24, color: colors.encre },
  seeds: { backgroundColor: '#E4F3D6', borderRadius: 14, paddingHorizontal: 12, paddingVertical: 5, borderWidth: 2, borderColor: INK },
  seedsTxt: { fontFamily: fonts.bodyBold, fontSize: 15, color: colors.encre },
  sub: { fontFamily: fonts.bodyRegular, fontSize: 14, color: colors.texteSombre },
  label: { fontFamily: fonts.bodySemiBold, fontSize: 13, color: colors.texteGris, marginTop: 4 },
  who: {
    alignItems: 'center',
    width: 74,
    paddingVertical: 6,
    gap: 2,
    borderRadius: radius.md,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  whoOn: { borderColor: WOOD, backgroundColor: '#FBF2DE' },
  whoTxt: { fontFamily: fonts.bodySemiBold, fontSize: 12, color: colors.encre, maxWidth: 70 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingVertical: spacing.sm, justifyContent: 'space-between' },
  card: {
    width: '31%',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FBF2DE',
    borderRadius: radius.md,
    borderWidth: 2,
    borderColor: WOOD,
    padding: 8,
  },
  heart: { position: 'absolute', right: 6, top: 4, fontSize: 13 },
  food: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.encre },
  stock: { fontFamily: fonts.bodyRegular, fontSize: 12, color: colors.texteGris },
  btn: {
    alignSelf: 'stretch',
    alignItems: 'center',
    backgroundColor: '#F2D06B',
    borderRadius: 10,
    borderWidth: 2,
    borderColor: INK,
    paddingVertical: 4,
  },
  give: { backgroundColor: '#B9E0A5' },
  btnOff: { opacity: 0.45 },
  btnTxt: { fontFamily: fonts.bodySemiBold, fontSize: 12, color: colors.encre },
  closed: { alignItems: 'center', gap: 6, paddingVertical: spacing.lg },
  closedIcon: { fontSize: 40 },
  closedTitle: { fontFamily: fonts.bodyBold, fontSize: 17, color: colors.encre },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#FBF2DE', borderRadius: radius.md, borderWidth: 2, borderColor: WOOD, padding: 10 },
  goodIcon: { fontSize: 30 },
  sell: { alignSelf: 'center', paddingHorizontal: 12, backgroundColor: '#B9E0A5' },
  tip: { fontFamily: fonts.bodyRegular, fontSize: 12, color: colors.texteGris, textAlign: 'center', lineHeight: 17 },
  board: {
    backgroundColor: '#A9824F',
    borderRadius: 14,
    borderWidth: 4,
    borderColor: '#6c5235',
    padding: spacing.md,
    gap: spacing.md,
  },
  boardTitle: { fontFamily: fonts.displayBold, fontSize: 22, color: '#FBF6EF', textAlign: 'center' },
  paper: { backgroundColor: '#FBF6EF', borderRadius: 6, padding: spacing.md, gap: spacing.sm, transform: [{ rotate: '-0.6deg' }] },
});
