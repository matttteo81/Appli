import React, { useState } from 'react';
import { FlatList, Modal, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { colors } from '../../theme/colors';
import { fonts } from '../../theme/typography';
import { useT } from '../../i18n';
import { STICKER_PACKS, packCodes, type StickerPack } from '../../lib/stickers';
import { Sticker } from './Sticker';

const COLS = 4;

type Props = {
  visible: boolean;
  onClose: () => void;
  /** Un dessin choisi : il part tout de suite. */
  onPick: (code: string) => void;
};

/** La panoplie de petits dessins animés, rangés par onglets. */
export function StickerPicker({ visible, onClose, onPick }: Props) {
  const t = useT();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [tab, setTab] = useState<StickerPack>('duo');
  const cell = Math.floor((width - 24) / COLS);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel={t('common.close')} />
      <View style={[styles.sheet, { height: Math.min(500, height * 0.58), paddingBottom: insets.bottom }]}>
        <View style={styles.handle} />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tabsBar} contentContainerStyle={styles.tabs}>
          {STICKER_PACKS.map((k) => (
            <Pressable
              key={k}
              onPress={() => setTab(k)}
              style={[styles.tab, tab === k && styles.tabOn]}
              accessibilityRole="tab"
              accessibilityState={{ selected: tab === k }}
              accessibilityLabel={t(`messages.stickerTab.${k}`)}
            >
              <Sticker code={`${k}/1`} size={34} play={tab === k} />
            </Pressable>
          ))}
        </ScrollView>
        <Text style={styles.title}>{t(`messages.stickerTab.${tab}`)}</Text>
        <FlatList
          key={tab}
          data={packCodes(tab)}
          keyExtractor={(c) => c}
          numColumns={COLS}
          contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 16 }}
          initialNumToRender={20}
          windowSize={3}
          removeClippedSubviews
          renderItem={({ item }) => (
            <Pressable
              onPress={() => {
                Haptics.selectionAsync().catch(() => {});
                onPick(item);
              }}
              style={({ pressed }) => [styles.cell, { width: cell, height: cell }, pressed && { transform: [{ scale: 0.9 }] }]}
              accessibilityRole="button"
            >
              <Sticker code={item} size={cell - 12} />
            </Pressable>
          )}
        />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: colors.overlay },
  sheet: {
    backgroundColor: colors.creme,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 8,
  },
  handle: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: colors.bordure, marginBottom: 8 },
  tabsBar: { flexGrow: 0 },
  tabs: { flexDirection: 'row', gap: 6, paddingHorizontal: 12 },
  tab: { width: 52, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  tabOn: { backgroundColor: 'rgba(74,59,107,0.12)' },
  title: { fontFamily: fonts.bodySemiBold, fontSize: 13, color: colors.texteGris, marginHorizontal: 16, marginTop: 8, marginBottom: 2 },
  cell: { alignItems: 'center', justifyContent: 'center' },
});
