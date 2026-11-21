import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Easing, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Critter } from './Critter';
import { colors } from '../../theme/colors';
import { fonts, radius, spacing } from '../../theme/typography';
import { PHRASES, type RefugeVisit, type Vote } from '../../lib/refuge';
import { useT } from '../../i18n';

/**
 * Un animal errant s'approche : petite animation, une phrase, et le vote
 * (accueillir / refuser / attendre l'avis de l'autre).
 */
export function VisitModal({
  visit,
  myId,
  partnerName,
  onVote,
  onName,
  onClose,
}: {
  visit: RefugeVisit | null;
  myId: string;
  partnerName: string;
  onVote: (v: Vote) => Promise<void>;
  onName: (animalId: string, name: string) => Promise<void>;
  onClose: () => void;
}) {
  const t = useT();
  const walk = useRef(new Animated.Value(0)).current;
  const bob = useRef(new Animated.Value(0)).current;
  const [busy, setBusy] = useState<Vote | null>(null);
  const [name, setName] = useState('');
  const [naming, setNaming] = useState(false);
  const shownId = visit?.id;

  useEffect(() => {
    if (!shownId) return;
    walk.setValue(0);
    setName('');
    Animated.timing(walk, { toValue: 1, duration: 2400, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    const l = Animated.loop(
      Animated.sequence([
        Animated.timing(bob, { toValue: 1, duration: 260, useNativeDriver: true }),
        Animated.timing(bob, { toValue: 0, duration: 260, useNativeDriver: true }),
      ]),
    );
    l.start();
    return () => l.stop();
  }, [shownId, walk, bob]);

  if (!visit) return null;
  const sp = visit.species;
  const A = t(`refuge.species.${sp}.A`);
  const mine = visit.votes?.[myId];
  const theirs = Object.entries(visit.votes ?? {}).find(([id]) => id !== myId)?.[1];
  const hoursLeft = Math.max(1, Math.round((Date.parse(visit.expires_at) - Date.now()) / 3600000));

  const vote = async (v: Vote) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setBusy(v);
    try {
      await onVote(v);
    } finally {
      setBusy(null);
    }
  };

  const saveName = async () => {
    if (!visit.animal_id) return onClose();
    setNaming(true);
    try {
      if (name.trim()) await onName(visit.animal_id, name.trim());
    } finally {
      setNaming(false);
      onClose();
    }
  };

  let body: React.ReactNode;
  if (visit.status === 'adopted') {
    body = (
      <>
        <Text style={styles.big}>🎉</Text>
        <Text style={styles.phrase}>{t('refuge.visit.adopted', { A })}</Text>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder={t('refuge.visit.namePlaceholder')}
          placeholderTextColor={colors.texteGris}
          style={styles.input}
          maxLength={24}
        />
        <Pressable onPress={saveName} style={[styles.btn, styles.yes]}>
          {naming ? <ActivityIndicator color={colors.encre} /> : <Text style={styles.btnTxt}>{t('refuge.visit.nameSave')}</Text>}
        </Pressable>
      </>
    );
  } else if (visit.status === 'left') {
    body = (
      <>
        <Text style={styles.phrase}>{t('refuge.visit.left', { A })}</Text>
        <Pressable onPress={onClose} style={[styles.btn, styles.yes]}>
          <Text style={styles.btnTxt}>{t('common.ok')}</Text>
        </Pressable>
      </>
    );
  } else if (mine === 'yes') {
    body = (
      <>
        <Text style={styles.phrase}>{t('refuge.visit.youSaidYes', { name: partnerName })}</Text>
        <Text style={styles.meta}>{t('refuge.visit.timeLeft', { count: hoursLeft })}</Text>
        <Pressable onPress={onClose} style={[styles.btn, styles.yes]}>
          <Text style={styles.btnTxt}>{t('common.ok')}</Text>
        </Pressable>
      </>
    );
  } else {
    body = (
      <>
        <Text style={styles.phrase}>{t(`refuge.phrase.${visit.phrase % PHRASES}`, { A })}</Text>
        <Text style={styles.ask}>{t('refuge.visit.ask')}</Text>
        {theirs ? (
          <Text style={styles.partner}>
            {theirs === 'yes'
              ? t('refuge.visit.partnerYes', { name: partnerName })
              : t('refuge.visit.partnerWait', { name: partnerName })}
          </Text>
        ) : null}
        <Pressable onPress={() => vote('yes')} disabled={!!busy} style={[styles.btn, styles.yes]}>
          {busy === 'yes' ? <ActivityIndicator color={colors.encre} /> : <Text style={styles.btnTxt}>{t('refuge.visit.yes')}</Text>}
        </Pressable>
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <Pressable onPress={() => vote('no')} disabled={!!busy} style={[styles.btn, styles.ghost, { flex: 1 }]}>
            <Text style={styles.ghostTxt}>{t('refuge.visit.no')}</Text>
          </Pressable>
          <Pressable
            onPress={() => (mine === 'wait' ? onClose() : vote('wait'))}
            disabled={!!busy}
            style={[styles.btn, styles.ghost, { flex: 1.4 }]}
          >
            <Text style={styles.ghostTxt} numberOfLines={2}>
              {t('refuge.visit.wait', { name: partnerName })}
            </Text>
          </Pressable>
        </View>
        <Text style={styles.meta}>{t('refuge.visit.timeLeft', { count: hoursLeft })}</Text>
      </>
    );
  }

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.scene}>
            <View style={styles.ground} />
            <Animated.View
              style={{
                transform: [
                  { translateX: walk.interpolate({ inputRange: [0, 1], outputRange: [-220, 0] }) },
                  {
                    translateY: Animated.multiply(
                      bob.interpolate({ inputRange: [0, 1], outputRange: [0, -6] }),
                      walk.interpolate({ inputRange: [0, 0.95, 1], outputRange: [1, 1, 0.3] }),
                    ),
                  },
                ],
              }}
            >
              <Critter species={sp} color={visit.color} size={120} />
            </Animated.View>
          </View>
          <View style={{ gap: spacing.sm, padding: spacing.lg }}>{body}</View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: colors.overlay, justifyContent: 'center', padding: spacing.lg },
  card: { backgroundColor: colors.creme, borderRadius: radius.xl ?? 24, overflow: 'hidden' },
  scene: { height: 170, backgroundColor: '#CFE9F7', alignItems: 'center', justifyContent: 'flex-end', overflow: 'hidden' },
  ground: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 52, backgroundColor: '#A6D98A' },
  phrase: { fontFamily: fonts.displayMedium, fontSize: 19, lineHeight: 26, color: colors.encre, textAlign: 'center' },
  ask: { fontFamily: fonts.bodySemiBold, fontSize: 15, color: colors.encre, textAlign: 'center' },
  partner: {
    fontFamily: fonts.bodyMedium,
    fontSize: 14,
    color: colors.encre,
    textAlign: 'center',
    backgroundColor: '#FDE8D2',
    borderRadius: radius.md,
    padding: 8,
    overflow: 'hidden',
  },
  meta: { fontFamily: fonts.bodyRegular, fontSize: 12, color: colors.texteGris, textAlign: 'center' },
  big: { fontSize: 40, textAlign: 'center' },
  btn: { borderRadius: radius.lg, paddingVertical: 13, paddingHorizontal: 10, alignItems: 'center', justifyContent: 'center' },
  yes: { backgroundColor: colors.ambre },
  btnTxt: { fontFamily: fonts.bodyBold, fontSize: 16, color: colors.encre },
  ghost: { borderWidth: 1, borderColor: colors.bordure },
  ghostTxt: { fontFamily: fonts.bodySemiBold, fontSize: 14, color: colors.texteSombre, textAlign: 'center' },
  input: {
    backgroundColor: colors.cremeDoux,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontFamily: fonts.bodyRegular,
    fontSize: 16,
    color: colors.texteSombre,
    borderWidth: 1,
    borderColor: colors.bordure,
  },
});
