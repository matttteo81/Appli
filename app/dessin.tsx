import React, { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { Screen, ThemedText } from '../src/components/ui';
import {
  BRUSH_SIZES,
  BrushBar,
  CANVAS_BG,
  ERASER_SIZE,
  SharedCanvas,
} from '../src/components/SharedCanvas';
import { colors } from '../src/theme/colors';
import { fonts, spacing } from '../src/theme/typography';
import { useAuth } from '../src/store/auth';
import { supabase } from '../src/lib/supabase';
import { useT } from '../src/i18n';

const PALETTE = [
  colors.encre,
  colors.corail,
  colors.ambre,
  colors.sauge,
  colors.prune,
  '#FFFFFF',
];

export default function Dessin() {
  const t = useT();
  const router = useRouter();
  const couple = useAuth((s) => s.couple);
  const profile = useAuth((s) => s.profile);
  const [color, setColor] = useState<string>(colors.encre);
  const [size, setSize] = useState<number>(BRUSH_SIZES[1]);
  const [eraser, setEraser] = useState(false);

  const clearAll = () => {
    if (!couple) return;
    Alert.alert(t('drawing.clearConfirmTitle'), t('drawing.clearConfirmBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('drawing.clear'),
        style: 'destructive',
        onPress: async () => {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
          await supabase
            .from('drawing_strokes')
            .delete()
            .eq('couple_id', couple.id)
            .eq('board', 'free');
        },
      },
    ]);
  };

  return (
    <Screen edges={['top']}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} hitSlop={12}>
          <ThemedText variant="bodyMedium" color={colors.corail}>
            ‹ {t('common.back')}
          </ThemedText>
        </Pressable>
        <ThemedText variant="title">{t('drawing.title')} ✏️</ThemedText>
        <Pressable onPress={clearAll} hitSlop={12}>
          <ThemedText variant="bodyMedium" color={colors.texteGris}>
            {t('drawing.clear')}
          </ThemedText>
        </Pressable>
      </View>

      {couple && profile ? (
        <SharedCanvas
          coupleId={couple.id}
          authorId={profile.id}
          board="free"
          editable
          color={eraser ? CANVAS_BG : color}
          width={eraser ? ERASER_SIZE : size}
          style={{ marginHorizontal: spacing.md }}
        />
      ) : (
        <View style={{ flex: 1 }} />
      )}

      <ThemedText variant="body" color={colors.texteGris} center style={{ marginTop: spacing.sm }}>
        {t('drawing.hint')}
      </ThemedText>

      <BrushBar
        palette={PALETTE}
        color={color}
        onColor={(c) => {
          setColor(c);
          Haptics.selectionAsync();
        }}
        size={size}
        onSize={setSize}
        eraser={eraser}
        onEraser={setEraser}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  palette: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: spacing.md,
    paddingVertical: spacing.lg,
  },
  swatch: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.bordure,
  },
  swatchActive: {
    borderWidth: 3,
    borderColor: colors.encre,
    transform: [{ scale: 1.15 }],
  },
});
