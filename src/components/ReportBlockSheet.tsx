import React, { useState } from 'react';
import { Alert, Modal, Pressable, StyleSheet, View } from 'react-native';
import { ThemedText } from './ui';
import { colors } from '../theme/colors';
import { radius, spacing } from '../theme/typography';
import { useAuth } from '../store/auth';
import { REPORT_REASONS, blockUser, reportUser } from '../lib/safety';

/**
 * Feuille d'actions de sécurité : Signaler (avec motif) + Bloquer.
 * Compatible web (Modal, pas Alert à boutons).
 */
export function ReportBlockSheet({
  visible,
  onClose,
  targetId,
  targetName,
  onBlocked,
}: {
  visible: boolean;
  onClose: () => void;
  targetId: string;
  targetName: string;
  onBlocked?: () => void;
}) {
  const meId = useAuth((s) => s.profile?.id);
  const [mode, setMode] = useState<'menu' | 'report'>('menu');
  const [busy, setBusy] = useState(false);

  const close = () => {
    setMode('menu');
    onClose();
  };

  const doReport = async (reason: string) => {
    if (!meId || busy) return;
    setBusy(true);
    try {
      await reportUser(meId, targetId, reason);
      // On bloque aussi par défaut après un signalement (protection immédiate).
      await blockUser(meId, targetId);
      close();
      Alert.alert(
        'Merci 🙏',
        'Signalement envoyé et la personne a été bloquée. Notre équipe examine chaque signalement.',
      );
      onBlocked?.();
    } catch {
      Alert.alert('Oups', "Échec de l'envoi. Réessaie.");
    } finally {
      setBusy(false);
    }
  };

  const doBlock = async () => {
    if (!meId || busy) return;
    setBusy(true);
    try {
      await blockUser(meId, targetId);
      close();
      onBlocked?.();
    } catch {
      Alert.alert('Oups', 'Échec du blocage. Réessaie.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={close}>
      <Pressable style={styles.backdrop} onPress={close}>
        <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
          {mode === 'menu' ? (
            <>
              <ThemedText variant="title" color={colors.encre} center style={{ marginBottom: 2 }}>
                {targetName}
              </ThemedText>
              <ThemedText variant="body" color={colors.texteGris} center style={{ marginBottom: spacing.md }}>
                Wingo, c'est pour apprendre — pas pour draguer.
              </ThemedText>

              <Pressable style={styles.row} onPress={() => setMode('report')}>
                <ThemedText variant="bodyMedium" color={colors.encre}>🚩 Signaler</ThemedText>
              </Pressable>
              <Pressable style={styles.row} onPress={doBlock}>
                <ThemedText variant="bodyMedium" color={colors.corail}>🚫 Bloquer {targetName}</ThemedText>
              </Pressable>
              <Pressable style={[styles.row, styles.cancel]} onPress={close}>
                <ThemedText variant="bodyMedium" color={colors.texteGris}>Annuler</ThemedText>
              </Pressable>
            </>
          ) : (
            <>
              <ThemedText variant="title" color={colors.encre} center style={{ marginBottom: spacing.md }}>
                Pourquoi signaler ?
              </ThemedText>
              {REPORT_REASONS.map((r) => (
                <Pressable key={r.key} style={styles.row} onPress={() => doReport(r.key)} disabled={busy}>
                  <ThemedText variant="bodyMedium" color={colors.encre}>{r.label}</ThemedText>
                </Pressable>
              ))}
              <Pressable style={[styles.row, styles.cancel]} onPress={() => setMode('menu')}>
                <ThemedText variant="bodyMedium" color={colors.texteGris}>← Retour</ThemedText>
              </Pressable>
            </>
          )}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'flex-end',
    padding: spacing.md,
  },
  sheet: {
    backgroundColor: colors.carte,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.sm,
    marginBottom: spacing.lg,
  },
  row: {
    paddingVertical: 15,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.fond,
  },
  cancel: { backgroundColor: 'transparent', alignItems: 'center' },
});
