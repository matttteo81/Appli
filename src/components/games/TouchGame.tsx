import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, LayoutChangeEvent, Pressable, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { colors } from '../../theme/colors';
import { fonts, radius, spacing } from '../../theme/typography';
import { useAuth } from '../../store/auth';
import { supabase } from '../../lib/supabase';
import { pushToPartner } from '../../lib/push';
import { t as tr, useT } from '../../i18n';

type Ripple = { id: number; x: number; y: number; mine: boolean };

const SEND_EVERY_MS = 70;
const PUSH_EVERY_MS = 60_000;

/**
 * Toucher à distance : quand l'un pose le doigt sur l'écran, l'autre voit un
 * halo au même endroit et sent une petite vibration. Le bouton cœur envoie un
 * battement de cœur (double vibration). Si l'autre n'est pas sur l'écran, il
 * reçoit une notification pour le rejoindre.
 */
export function TouchGame() {
  const t = useT();
  const couple = useAuth((s) => s.couple);
  const profile = useAuth((s) => s.profile);
  const partner = useAuth((s) => s.partner);
  const partnerName = partner?.display_name ?? t('common.partner');
  const [ripples, setRipples] = useState<Ripple[]>([]);
  const [here, setHere] = useState(false);
  const size = useRef({ w: 1, h: 1 });
  const channel = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const lastSend = useRef(0);
  const lastPush = useRef(0);
  const nextId = useRef(0);
  const beat = useRef(new Animated.Value(0)).current;

  const addRipple = useCallback((x: number, y: number, mine: boolean) => {
    const id = nextId.current++;
    setRipples((r) => [...r.slice(-14), { id, x, y, mine }]);
    setTimeout(() => setRipples((r) => r.filter((p) => p.id !== id)), 1300);
  }, []);

  const heartbeat = useCallback(() => {
    beat.setValue(0);
    Animated.sequence([
      Animated.timing(beat, { toValue: 1, duration: 140, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.timing(beat, { toValue: 0.4, duration: 120, useNativeDriver: true }),
      Animated.timing(beat, { toValue: 1, duration: 140, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.timing(beat, { toValue: 0, duration: 420, useNativeDriver: true }),
    ]).start();
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {});
    setTimeout(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {}), 260);
  }, [beat]);

  // Par identifiant : les objets changent à chaque rafraîchissement, et
  // rouvrir aussitôt un canal du même nom le laisserait muet.
  const coupleId = couple?.id;
  const myId = profile?.id;
  useEffect(() => {
    if (!coupleId || !myId) return;
    const ch = supabase.channel(`touch-${coupleId}`, { config: { presence: { key: myId } } });
    ch.on('broadcast', { event: 'touch' }, ({ payload }) => {
      if (payload?.from === myId) return;
      addRipple(payload.x * size.current.w, payload.y * size.current.h, false);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    })
      .on('broadcast', { event: 'beat' }, ({ payload }) => {
        if (payload?.from === myId) return;
        heartbeat();
      })
      .on('presence', { event: 'sync' }, () => {
        const state = ch.presenceState();
        setHere(Object.keys(state).some((k) => k !== myId));
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') ch.track({ at: Date.now() });
      });
    channel.current = ch;
    return () => {
      supabase.removeChannel(ch);
      channel.current = null;
    };
  }, [coupleId, myId, addRipple, heartbeat]);

  const invite = (kind: 'touch' | 'beat') => {
    if (here || Date.now() - lastPush.current < PUSH_EVERY_MS) return;
    lastPush.current = Date.now();
    const me = profile?.display_name ?? '';
    pushToPartner(
      partner?.id,
      kind === 'beat' ? tr('touch.pushBeatTitle', { name: me }) : tr('touch.pushTouchTitle', { name: me }),
      tr('touch.pushBody'),
      'touch',
    );
  };

  const onTouch = (x: number, y: number, force = false) => {
    addRipple(x, y, true);
    const now = Date.now();
    if (!force && now - lastSend.current < SEND_EVERY_MS) return;
    lastSend.current = now;
    channel.current?.send({
      type: 'broadcast',
      event: 'touch',
      payload: { from: profile?.id, x: x / size.current.w, y: y / size.current.h },
    });
    invite('touch');
  };

  const sendBeat = () => {
    heartbeat();
    channel.current?.send({ type: 'broadcast', event: 'beat', payload: { from: profile?.id } });
    invite('beat');
  };

  return (
    <View style={{ flex: 1, gap: spacing.md }}>
      <View style={[styles.status, here && styles.statusOn]}>
        <Text style={styles.statusTxt}>
          {here ? t('touch.here', { name: partnerName }) : t('touch.away', { name: partnerName })}
        </Text>
      </View>

      <View
        style={styles.pad}
        onLayout={(e: LayoutChangeEvent) => {
          size.current = { w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height };
        }}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderGrant={(e) => onTouch(e.nativeEvent.locationX, e.nativeEvent.locationY, true)}
        onResponderMove={(e) => onTouch(e.nativeEvent.locationX, e.nativeEvent.locationY)}
      >
        <Text style={styles.padHint} pointerEvents="none">
          {t('touch.hint')}
        </Text>
        {ripples.map((r) => (
          <RippleDot key={r.id} x={r.x} y={r.y} mine={r.mine} />
        ))}
        <Animated.Text
          pointerEvents="none"
          style={[
            styles.bigHeart,
            {
              opacity: beat,
              transform: [{ scale: beat.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1.25] }) }],
            },
          ]}
        >
          💓
        </Animated.Text>
      </View>

      <Pressable onPress={sendBeat} style={styles.beatBtn} accessibilityRole="button">
        <Text style={styles.beatTxt}>💓 {t('touch.sendBeat')}</Text>
      </Pressable>
      <Text style={styles.foot}>{t('touch.foot')}</Text>
    </View>
  );
}

function RippleDot({ x, y, mine }: { x: number; y: number; mine: boolean }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: 1200, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
  }, [v]);
  const color = mine ? 'rgba(251,246,239,0.9)' : colors.ambre;
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: x - 40,
        top: y - 40,
        width: 80,
        height: 80,
        borderRadius: 40,
        borderWidth: 3,
        borderColor: color,
        backgroundColor: mine ? 'rgba(251,246,239,0.15)' : 'rgba(242,166,90,0.3)',
        opacity: v.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
        transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1.6] }) }],
      }}
    />
  );
}

const styles = StyleSheet.create({
  status: {
    alignSelf: 'center',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: colors.cremeDoux,
  },
  statusOn: { backgroundColor: '#DCEFD3' },
  statusTxt: { fontFamily: fonts.bodySemiBold, fontSize: 14, color: colors.encre },
  pad: {
    flex: 1,
    borderRadius: radius.lg,
    backgroundColor: colors.encre,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  padHint: { fontFamily: fonts.bodyMedium, fontSize: 15, color: colors.cremeDoux, opacity: 0.5, textAlign: 'center', padding: spacing.lg },
  bigHeart: { position: 'absolute', fontSize: 120 },
  beatBtn: { backgroundColor: colors.corail, borderRadius: radius.lg, paddingVertical: 16, alignItems: 'center' },
  beatTxt: { fontFamily: fonts.bodyBold, fontSize: 17, color: colors.encre },
  foot: { fontFamily: fonts.bodyRegular, fontSize: 12, color: colors.texteGris, textAlign: 'center' },
});
