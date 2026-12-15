import { useCallback, useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from './supabase';

/** Une position dans le village, en unités du dessin (360 × 540). */
export type VPos = { x: number; y: number };

export const MY_HOME: VPos = { x: 150, y: 214 };
export const PARTNER_HOME: VPos = { x: 204, y: 218 };

/**
 * Le village « multijoueur » : chacun déplace son personnage en touchant
 * l'écran, et voit l'autre bouger en direct.
 *
 * - Realtime broadcast pour chaque déplacement (instantané) ;
 * - Realtime presence pour savoir si l'autre est dans le village et où il
 *   se trouve en arrivant (pas besoin de table en base) ;
 * - la dernière position de chacun est gardée sur le téléphone pour
 *   reprendre là où on s'était arrêté.
 */
export function useVillagePresence(coupleId: string | undefined, myId: string | undefined, partnerId: string | undefined) {
  const [me, setMe] = useState<VPos>(MY_HOME);
  const [partner, setPartner] = useState<VPos>(PARTNER_HOME);
  const [partnerHere, setPartnerHere] = useState(false);
  const chRef = useRef<RealtimeChannel | null>(null);
  const meRef = useRef<VPos>(MY_HOME);
  const key = coupleId ? `fil_village_pos2_${coupleId}` : null;

  // Dernières positions connues.
  useEffect(() => {
    if (!key) return;
    AsyncStorage.getItem(key)
      .then((raw) => {
        if (!raw) return;
        const saved = JSON.parse(raw) as { me?: VPos; partner?: VPos };
        if (saved.me) { meRef.current = saved.me; setMe(saved.me); }
        if (saved.partner) setPartner(saved.partner);
      })
      .catch(() => {});
  }, [key]);

  const save = useCallback(
    (patch: { me?: VPos; partner?: VPos }) => {
      if (!key) return;
      AsyncStorage.getItem(key)
        .then((raw) => AsyncStorage.setItem(key, JSON.stringify({ ...(raw ? JSON.parse(raw) : {}), ...patch })))
        .catch(() => {});
    },
    [key],
  );

  useEffect(() => {
    if (!coupleId || !myId) return;
    const ch = supabase.channel(`village-${coupleId}`, {
      config: { presence: { key: myId }, broadcast: { self: false } },
    });
    const fromPresence = () => {
      const state = ch.presenceState<VPos>();
      const theirs = partnerId ? state[partnerId]?.[0] : undefined;
      setPartnerHere(!!theirs);
      if (theirs && typeof theirs.x === 'number') {
        const p = { x: theirs.x, y: theirs.y };
        setPartner(p);
        save({ partner: p });
      }
    };
    ch.on('presence', { event: 'sync' }, fromPresence)
      .on('broadcast', { event: 'move' }, ({ payload }) => {
        if (!payload || payload.id === myId) return;
        const p = { x: Number(payload.x), y: Number(payload.y) };
        setPartner(p);
        setPartnerHere(true);
        save({ partner: p });
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') ch.track(meRef.current).catch(() => {});
      });
    chRef.current = ch;
    return () => {
      chRef.current = null;
      supabase.removeChannel(ch);
    };
  }, [coupleId, myId, partnerId, save]);

  /** Je me déplace : on prévient l'autre tout de suite. */
  const moveTo = useCallback(
    (p: VPos) => {
      meRef.current = p;
      setMe(p);
      save({ me: p });
      const ch = chRef.current;
      if (!ch) return;
      ch.send({ type: 'broadcast', event: 'move', payload: { id: myId, ...p } }).catch(() => {});
      ch.track(p).catch(() => {});
    },
    [myId, save],
  );

  return { me, partner, partnerHere, moveTo };
}
