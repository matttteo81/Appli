import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { openLive } from './liveChannel';

/** Une position dans le village, en unités du dessin (360 × 540). */
export type VPos = { x: number; y: number };
/** La même, datée : la plus récente gagne. */
type Dated = VPos & { t: number };

export const MY_HOME: VPos = { x: 150, y: 214 };
export const PARTNER_HOME: VPos = { x: 204, y: 218 };

/** Durée d'affichage d'une bulle de parole. */
export const SAY_MS = 10_000;
/** Longueur maximale d'une bulle. */
export const SAY_MAX = 80;
/** Une bulle au-dessus d'une tête (id unique pour relancer l'animation). */
export type Said = { id: string; text: string };

/** Ce téléphone (un même compte peut être ouvert sur deux appareils). */
const DEVICE = Math.random().toString(36).slice(2, 10);

/** Messages de l'enclos (animaux), échangés sur le même canal. */
export type HerdBus = {
  device: string;
  send: (payload: Record<string, unknown>) => void;
  listen: (cb: (payload: Record<string, unknown>) => void) => () => void;
};

function read(v: unknown): Dated | null {
  const p = v as Partial<Dated> | null | undefined;
  if (!p) return null;
  const x = Number(p.x);
  const y = Number(p.y);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  return { x, y, t: Number(p.t) || 0 };
}

/**
 * Le village « multijoueur » : chacun déplace son personnage en touchant
 * l'écran, et voit l'autre bouger en direct.
 *
 * - broadcast « move » pour chaque déplacement (instantané) ;
 * - broadcast « hello » en arrivant : l'autre répond avec sa position ;
 * - presence seulement pour savoir si l'autre est là. On ne l'envoie qu'une
 *   fois par connexion : Supabase coupe le canal au-delà de quelques envois
 *   de presence par demi-minute ;
 * - broadcast « chat » : une bulle au-dessus de la tête, effacée au bout
 *   de 10 secondes ; rien n'est gardé ;
 * - la dernière position de chacun est gardée sur le téléphone.
 */
export function useVillagePresence(coupleId: string | undefined, myId: string | undefined) {
  const [me, setMe] = useState<VPos>(MY_HOME);
  const [partner, setPartner] = useState<VPos>(PARTNER_HOME);
  const [partnerHere, setPartnerHere] = useState(false);
  const live = useRef<ReturnType<typeof openLive> | null>(null);
  const meRef = useRef<Dated>({ ...MY_HOME, t: 0 });
  const themRef = useRef<Dated>({ ...PARTNER_HOME, t: 0 });
  const [said, setSaid] = useState<{ me: Said | null; partner: Said | null }>({ me: null, partner: null });
  const sayTimers = useRef<Record<'me' | 'partner', ReturnType<typeof setTimeout> | undefined>>({ me: undefined, partner: undefined });
  const herd = useRef(new Set<(p: Record<string, unknown>) => void>()).current;
  const key = coupleId ? `fil_village_pos2_${coupleId}` : null;

  const save = useCallback(() => {
    if (!key) return;
    AsyncStorage.setItem(key, JSON.stringify({ me: meRef.current, partner: themRef.current })).catch(() => {});
  }, [key]);

  // Dernières positions connues (sauf si on a déjà reçu plus récent).
  useEffect(() => {
    if (!key) return;
    AsyncStorage.getItem(key)
      .then((raw) => {
        if (!raw) return;
        const saved = JSON.parse(raw) as { me?: unknown; partner?: unknown };
        const mine = read(saved.me);
        const theirs = read(saved.partner);
        if (mine && meRef.current.t === 0) { meRef.current = mine; setMe({ x: mine.x, y: mine.y }); }
        if (theirs && themRef.current.t === 0) { themRef.current = theirs; setPartner({ x: theirs.x, y: theirs.y }); }
      })
      .catch(() => {});
  }, [key]);

  /** Affiche une bulle, puis l'efface au bout de 10 secondes. */
  const showSaid = useCallback((who: 'me' | 'partner', text: string) => {
    const id = Math.random().toString(36).slice(2, 10);
    clearTimeout(sayTimers.current[who]);
    setSaid((s) => ({ ...s, [who]: { id, text } }));
    sayTimers.current[who] = setTimeout(() => {
      setSaid((s) => (s[who]?.id === id ? { ...s, [who]: null } : s));
    }, SAY_MS);
  }, []);

  useEffect(() => () => {
    clearTimeout(sayTimers.current.me);
    clearTimeout(sayTimers.current.partner);
  }, []);

  useEffect(() => {
    if (!coupleId || !myId) return;

    /** Une position reçue, la mienne (autre appareil) ou celle de l'autre. */
    const receive = (id: unknown, raw: unknown) => {
      const p = read(raw);
      if (!p) return;
      if (id === myId) {
        if (p.t <= meRef.current.t) return;
        meRef.current = p;
        setMe({ x: p.x, y: p.y });
      } else {
        // Ancienne version de l'app : position sans date, toujours acceptée.
        if (p.t && p.t <= themRef.current.t) return;
        themRef.current = p;
        setPartner({ x: p.x, y: p.y });
      }
      save();
    };

    const channel = openLive(
      `village-${coupleId}`,
      { config: { presence: { key: myId }, broadcast: { self: false } } },
      (ch) => {
        ch.on('presence', { event: 'sync' }, () => {
          const theirs = Object.entries(ch.presenceState()).find(([id]) => id !== myId)?.[1];
          setPartnerHere(!!theirs?.length);
        })
          .on('broadcast', { event: 'move' }, ({ payload }) => {
            if (!payload || payload.d === DEVICE) return;
            receive(payload.id, payload);
            if (payload.id !== myId) setPartnerHere(true);
          })
          .on('broadcast', { event: 'hello' }, ({ payload }) => {
            if (!payload || payload.d === DEVICE) return;
            receive(payload.id, payload);
            // On répond avec notre position.
            channel.send('move', { id: myId, d: DEVICE, ...meRef.current });
          })
          .on('broadcast', { event: 'chat' }, ({ payload }) => {
            if (!payload || payload.d === DEVICE) return;
            const text = String(payload.text ?? '').trim().slice(0, SAY_MAX);
            // Message resté bloqué (téléphone en veille) : on ne l'affiche pas.
            // Marge d'une minute pour les horloges un peu décalées.
            if (!text || Math.abs(Date.now() - Number(payload.t || 0)) > 60_000) return;
            showSaid(payload.id === myId ? 'me' : 'partner', text);
            if (payload.id !== myId) setPartnerHere(true);
          })
          .on('broadcast', { event: 'herd' }, ({ payload }) => {
            if (!payload || payload.d === DEVICE) return;
            herd.forEach((cb) => cb(payload));
          });
      },
      (ch) => {
        ch.track({ ...meRef.current }).catch(() => {});
        channel.send('hello', { id: myId, d: DEVICE, ...meRef.current });
      },
    );
    live.current = channel;
    return () => {
      live.current = null;
      setPartnerHere(false);
      channel.close();
    };
  }, [coupleId, myId, save, herd, showSaid]);

  /** Je dis quelque chose : bulle au-dessus de ma tête, chez moi et chez l'autre. */
  const say = useCallback(
    (raw: string) => {
      const text = raw.replace(/\s+/g, ' ').trim().slice(0, SAY_MAX);
      if (!text) return;
      showSaid('me', text);
      live.current?.send('chat', { id: myId, d: DEVICE, text, t: Date.now() });
    },
    [myId, showSaid],
  );

  /** Je me déplace : on prévient l'autre tout de suite. */
  const moveTo = useCallback(
    (p: VPos) => {
      // Toujours plus récent que la position précédente, même si l'heure a changé.
      const next = { x: p.x, y: p.y, t: Math.max(Date.now(), meRef.current.t + 1) };
      meRef.current = next;
      setMe(p);
      save();
      live.current?.send('move', { id: myId, d: DEVICE, ...next });
    },
    [myId, save],
  );

  const bus = useMemo<HerdBus>(
    () => ({
      device: DEVICE,
      send: (payload) => live.current?.send('herd', { ...payload, d: DEVICE }),
      listen: (cb) => {
        herd.add(cb);
        return () => {
          herd.delete(cb);
        };
      },
    }),
    [herd],
  );

  return { me, partner, partnerHere, moveTo, bus, said, say };
}
