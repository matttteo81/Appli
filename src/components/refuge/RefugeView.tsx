import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Easing, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { captureRef } from 'react-native-view-shot';
import { Image } from 'expo-image';
import { Toast } from '../Toast';
import { Critter } from './Critter';
import { KTile, TileCanvas, TILES, type TileCell } from './VillageScene';
import type { HerdBus } from '../../lib/villagePresence';
import { colors } from '../../theme/colors';
import { fonts, radius, spacing } from '../../theme/typography';
import { useT } from '../../i18n';
import { longDate } from '../../i18n/format';
import { toast } from '../../store/toast';
import {
  FOODS,
  GOODS,
  LOVED_FOODS,
  MOOD_EMOJI,
  PRODUCT_OF,
  animalMood,
  currentHappiness,
  seeded,
  type FoodId,
  type RefugeAnimal,
  type Species,
} from '../../lib/refuge';

const COLS = 8;

/**
 * Le refuge en grand : l'enclos vu de près, les animaux qui s'y promènent.
 * Toucher un animal ouvre sa fiche (nourrir, câliner, récolter, renommer).
 */
export function RefugeView({
  visible,
  onClose,
  animals,
  pantry,
  night,
  asleep,
  bus,
  selectedId,
  onSelect,
  onPet,
  onFeed,
  onHarvest,
  onRename,
  onGoMarket,
  onCapture,
}: {
  visible: boolean;
  onClose: () => void;
  animals: RefugeAnimal[];
  /** null tant que le garde-manger n'est pas installé sur le serveur. */
  pantry: Partial<Record<FoodId, number>> | null;
  night: boolean;
  /** Les animaux dorment (même réponse sur les deux téléphones). */
  asleep: boolean;
  /** Pour que l'enclos vive pareil chez l'autre. */
  bus: HerdBus;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onPet: (a: RefugeAnimal) => void;
  /** `food` null : repas simple, tant que le garde-manger n'existe pas. Renvoie vrai s'il a mangé. */
  onFeed: (a: RefugeAnimal, food: FoodId | null) => Promise<boolean>;
  onHarvest: (a: RefugeAnimal) => Promise<void>;
  onRename: (a: RefugeAnimal, name: string) => void;
  onGoMarket: () => void;
  /** Reçoit la photo (JPEG en base64) et la range dans la maison. */
  onCapture: (base64: string) => Promise<void>;
}) {
  const t = useT();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const tile = width / COLS;
  const rows = Math.ceil(height / tile);

  // L'enclos : herbe, clôture tout autour, abreuvoir, mangeoire, foin.
  const { ground, props } = useMemo(() => {
    const g: TileCell[] = [];
    const p: TileCell[] = [];
    const fe = TILES.fence;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < COLS; c++) {
        g.push({ s: 'town', t: TILES.grass[(c * 7 + r * 3) % TILES.grass.length], c, r });
      }
    }
    const top = Math.max(1, Math.round(insets.top / tile) + 1);
    const bot = rows - 2;
    for (let c = 0; c < COLS; c++) {
      p.push({ s: 'town', t: c === 0 ? fe.tl : c === COLS - 1 ? fe.tr : fe.t, c, r: top });
      p.push({ s: 'town', t: c === 0 ? fe.bl : c === COLS - 1 ? fe.br : fe.t, c, r: bot });
    }
    for (let r = top + 1; r < bot; r++) {
      p.push({ s: 'town', t: fe.l, c: 0, r });
      p.push({ s: 'town', t: fe.r, c: COLS - 1, r });
    }
    for (let c = 0; c < COLS; c++) if (c % 3 !== 1) p.push({ s: 'town', t: c % 2 ? TILES.tree : TILES.smallPine, c, r: top - 1 });
    p.push({ s: 'farm', t: TILES.troughWater[0], c: 1, r: bot - 1 }, { s: 'farm', t: TILES.troughWater[1], c: 2, r: bot - 1 });
    p.push({ s: 'farm', t: TILES.troughFood[0], c: 5, r: bot - 1 }, { s: 'farm', t: TILES.troughFood[1], c: 6, r: bot - 1 });
    p.push({ s: 'farm', t: TILES.hay, c: 6, r: top + 1 });
    p.push({ s: 'town', t: TILES.bush, c: 1, r: top + 1 });
    p.push({ s: 'farm', t: TILES.sunflower, c: 4, r: bot - 1 });
    return { ground: g, props: p, top, bot };
  }, [rows, tile, insets.top]);

  const area = useMemo(() => {
    const top = Math.max(1, Math.round(insets.top / tile) + 1);
    return { x0: tile * 1.2, x1: width - tile * 1.2, y0: (top + 2.1) * tile, y1: (rows - 3.2) * tile };
  }, [insets.top, tile, width, rows]);

  const selected = animals.find((a) => a.id === selectedId) ?? null;
  const size = tile * 1.5;
  const herd = useHerd(animals, area, size, asleep, !visible, selected?.id ?? null, bus);

  // « Capturer le moment » : une photo de l'enclos, rangée dans notre maison.
  const sceneRef = useRef<View>(null);
  const flash = useRef(new Animated.Value(0)).current;
  const [shooting, setShooting] = useState(false);
  const [shot, setShot] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const capture = async () => {
    if (shooting || !sceneRef.current) return;
    setShooting(true);
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
      // Laisse disparaître l'anneau de sélection avant la photo.
      await new Promise((r) => setTimeout(r, 60));
      const b64 = await captureRef(sceneRef, { format: 'jpg', quality: 0.85, result: 'base64' });
      flash.setValue(1);
      Animated.timing(flash, { toValue: 0, duration: 450, useNativeDriver: true }).start();
      setShot(b64);
    } catch {
      toast(t('refuge.view.captureFail'));
    } finally {
      setShooting(false);
    }
  };
  /** Rien n'est envoyé tant que la photo n'est pas validée. */
  const keepShot = async () => {
    if (!shot || saving) return;
    setSaving(true);
    try {
      await onCapture(shot);
      setShot(null);
    } catch {
      // Déjà signalée par onCapture : on garde l'aperçu pour réessayer.
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: '#7cc86a', overflow: 'hidden' }}>
        <View ref={sceneRef} collapsable={false} style={StyleSheet.absoluteFill}>
          <TileCanvas width={width} height={rows * tile} tile={tile} ground={ground} props={props} />
          {night ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(16,20,58,0.4)' }]} /> : null}

          {animals.map((a) =>
            herd.pos.get(a.id) ? (
              <BigWanderer
                key={a.id}
                animal={a}
                pos={herd.pos.get(a.id)!}
                hop={herd.hop.get(a.id)!}
                fx={herd.fx[a.id]}
                size={size}
                sleepy={night}
                selected={!shooting && a.id === selectedId}
                onPress={() => {
                  if (a.id === selectedId) return;
                  Haptics.selectionAsync().catch(() => {});
                  onSelect(a.id);
                }}
              />
            ) : null,
          )}
        </View>
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: '#fff', opacity: flash }]} />

        <View style={[styles.hud, { top: insets.top + spacing.xs }]}>
          <Pressable onPress={onClose} style={styles.back} accessibilityRole="button" accessibilityLabel={t('common.back')}>
            <Text style={styles.backTxt}>‹ {t('common.back')}</Text>
          </Pressable>
          <Pressable
            onPress={capture}
            disabled={shooting}
            style={[styles.back, styles.snap]}
            accessibilityRole="button"
            accessibilityLabel={t('refuge.view.capture')}
          >
            {shooting ? <ActivityIndicator size="small" color="#1B1B3A" /> : <Text style={styles.snapTxt}>📸 {t('refuge.view.capture')}</Text>}
          </Pressable>
        </View>

        {!selected && animals.length > 0 ? (
          <View style={[styles.hint, { bottom: insets.bottom + tile * 2.4 }]} pointerEvents="none">
            <Text style={styles.hintTxt}>{t('refuge.view.tapAnimal')}</Text>
          </View>
        ) : null}

        {selected ? (
          <AnimalCard
            key={selected.id}
            animal={selected}
            pantry={pantry}
            bottom={insets.bottom}
            onClose={() => onSelect(null)}
            onPet={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
              herd.react(selected.id, '❤️');
              onPet(selected);
            }}
            onFeed={async (f) => {
              if (await onFeed(selected, f)) herd.react(selected.id, '😋');
            }}
            onHarvest={() => onHarvest(selected)}
            onRename={(n) => onRename(selected, n)}
            onGoMarket={onGoMarket}
          />
        ) : null}

        {shot ? (
          <View style={[styles.preview, { paddingTop: insets.top + spacing.md, paddingBottom: insets.bottom + spacing.md }]}>
            <Text style={styles.previewTitle}>{t('refuge.view.previewTitle')}</Text>
            <View style={styles.previewFrame}>
              <Image source={{ uri: `data:image/jpeg;base64,${shot}` }} style={{ flex: 1 }} contentFit="contain" />
            </View>
            <View style={styles.actions}>
              <Pressable onPress={() => setShot(null)} disabled={saving} style={[styles.action, styles.discard]} accessibilityRole="button">
                <Text style={styles.actionTxt}>{t('refuge.view.discard')}</Text>
              </Pressable>
              <Pressable onPress={keepShot} disabled={saving} style={[styles.action, styles.harvest]} accessibilityRole="button">
                {saving ? <ActivityIndicator size="small" color="#1B1B3A" /> : <Text style={styles.actionTxt}>{t('refuge.view.keep')}</Text>}
              </Pressable>
            </View>
          </View>
        ) : null}
        <Toast top={insets.top + 64} />
      </View>
    </Modal>
  );
}

type Area = { x0: number; x1: number; y0: number; y1: number };
type Fx = { bubble?: string; left: boolean };

/**
 * La vie de l'enclos : chaque animal agit selon son humeur. Les heureux vont
 * jouer avec les autres, les tristes s'isolent, les grognons chargent et
 * font fuir les autres. Quand deux animaux se rencontrent, ils réagissent
 * selon leurs deux humeurs.
 *
 * Quand l'enclos est ouvert sur les deux téléphones, un seul décide (le
 * « meneur ») et envoie chaque geste à l'autre, qui le rejoue : on voit donc
 * la même scène. Les positions voyagent en proportion de l'enclos (0 à 1),
 * car les écrans n'ont pas tous la même taille.
 */
type Op =
  | { k: 'move'; id: string; x: number; y: number; ms: number }
  | { k: 'say'; id: string; b: string; ms: number }
  | { k: 'jump'; id: string; n: number }
  | { k: 'shake'; id: string }
  | { k: 'face'; id: string; left: boolean };
/** Sans nouvelles depuis ce délai, l'autre n'est plus dans l'enclos. */
const PEER_MS = 7000;

function useHerd(animals: RefugeAnimal[], area: Area, size: number, asleep: boolean, paused: boolean, heldId: string | null, bus: HerdBus) {
  const pos = useRef(new Map<string, Animated.ValueXY>()).current;
  const hop = useRef(new Map<string, Animated.Value>()).current;
  const at = useRef(new Map<string, { x: number; y: number }>()).current;
  const busy = useRef(new Map<string, number>()).current;
  /** Trajet en cours, pour savoir où est l'animal si on l'arrête en route. */
  const trip = useRef(new Map<string, { from: { x: number; y: number }; to: { x: number; y: number }; t0: number; dur: number }>()).current;
  const held = useRef(heldId);
  held.current = heldId;
  const [fx, setFx] = useState<Record<string, Fx>>({});
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  /** Les autres téléphones dans l'enclos : dernier signe de vie et animal choisi. */
  const peers = useRef(new Map<string, { at: number; held: string | null }>()).current;
  const outbox = useRef<Op[]>([]);
  /** Vrai pendant qu'on rejoue un geste reçu (pour ne pas le renvoyer). */
  const replaying = useRef(false);
  const livePeers = () => {
    const now = Date.now();
    peers.forEach((p, d) => { if (now - p.at > PEER_MS) peers.delete(d); });
    return [...peers.keys()];
  };
  const isLeader = () => livePeers().every((d) => bus.device < d);
  const heldByPeer = (id: string) => livePeers().some((d) => peers.get(d)?.held === id);
  /** Envoie un geste à l'autre ; ceux d'un même instant partent ensemble. */
  const share = (op: Op) => {
    if (replaying.current || livePeers().length === 0) return;
    outbox.current.push(op);
    if (outbox.current.length > 1) return;
    setTimeout(() => {
      const ops = outbox.current;
      outbox.current = [];
      bus.send({ t: 'ops', ops });
    }, 0);
  };
  const spanX = Math.max(1, area.x1 - size - area.x0);
  const spanY = Math.max(1, area.y1 - size - area.y0);
  const toShare = (p: { x: number; y: number }) => ({ x: (p.x - area.x0) / spanX, y: (p.y - area.y0) / spanY });

  // Positions de départ, en grille.
  animals.forEach((a, index) => {
    if (pos.has(a.id)) return;
    const cols = Math.min(3, Math.max(1, animals.length));
    const p = {
      x: area.x0 + ((index % cols) + 0.5) / cols * (area.x1 - area.x0 - size) + seeded(a.id, 1) * 20,
      y: area.y0 + Math.floor(index / cols) * size * 1.3 + seeded(a.id, 2) * 30,
    };
    pos.set(a.id, new Animated.ValueXY(p));
    hop.set(a.id, new Animated.Value(0));
    at.set(a.id, p);
  });

  const later = (ms: number, fn: () => void) => {
    timers.current.push(setTimeout(fn, ms));
  };
  const say = (id: string, bubble: string, ms = 2600) => {
    share({ k: 'say', id, b: bubble, ms });
    setFx((f) => ({ ...f, [id]: { ...(f[id] ?? { left: false }), bubble } }));
    later(ms, () => setFx((f) => (f[id]?.bubble === bubble ? { ...f, [id]: { ...f[id], bubble: undefined } } : f)));
  };
  const clamp = (p: { x: number; y: number }) => ({
    x: Math.max(area.x0, Math.min(area.x1 - size, p.x)),
    y: Math.max(area.y0, Math.min(area.y1 - size, p.y)),
  });
  /** Se déplacer vers un point ; renvoie la durée du trajet. */
  const move = (id: string, to0: { x: number; y: number }, speed = 1, force = false, fixedMs?: number) => {
    // On s'occupe de lui (ici ou sur l'autre téléphone) : il ne bouge pas.
    if (!force && (id === held.current || (!replaying.current && heldByPeer(id)))) return 0;
    const from = at.get(id)!;
    const to = clamp(to0);
    const dist = Math.hypot(to.x - from.x, to.y - from.y);
    const dur = fixedMs ?? Math.max(500, (dist * 16) / speed);
    share({ k: 'move', id, ...toShare(to), ms: Math.round(dur) });
    at.set(id, to);
    trip.set(id, { from, to, t0: Date.now(), dur });
    busy.set(id, Date.now() + dur + 600);
    if (Math.abs(to.x - from.x) > 4) setFx((f) => ({ ...f, [id]: { ...(f[id] ?? {}), left: to.x < from.x } }));
    Animated.timing(pos.get(id)!, { toValue: to, duration: dur, easing: Easing.inOut(Easing.sin), useNativeDriver: true }).start();
    return dur;
  };
  const jump = (id: string, times = 2) => {
    share({ k: 'jump', id, n: times });
    const v = hop.get(id)!;
    const one = [
      Animated.timing(v, { toValue: -size * 0.22, duration: 160, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.timing(v, { toValue: 0, duration: 160, easing: Easing.in(Easing.quad), useNativeDriver: true }),
    ];
    Animated.sequence(Array.from({ length: times }).flatMap(() => one)).start();
  };
  const shake = (id: string) => {
    share({ k: 'shake', id });
    const v = hop.get(id)!;
    Animated.sequence(
      [-3, 3, -3, 3, 0].map((y) => Animated.timing(v, { toValue: y, duration: 60, useNativeDriver: true })),
    ).start();
  };
  const face = (id: string, left: boolean) => {
    share({ k: 'face', id, left });
    setFx((f) => ({ ...f, [id]: { ...(f[id] ?? {}), left } }));
  };
  const randomSpot = () => ({
    x: area.x0 + Math.random() * (area.x1 - area.x0 - size),
    y: area.y0 + Math.random() * Math.max(10, area.y1 - area.y0 - size),
  });
  const awayFrom = (p: { x: number; y: number }, from: { x: number; y: number }, dist: number) => {
    const dx = p.x - from.x || 1;
    const dy = p.y - from.y || 1;
    const n = Math.hypot(dx, dy);
    return { x: p.x + (dx / n) * dist, y: p.y + (dy / n) * dist };
  };

  /** Deux animaux se rencontrent : chacun réagit selon son humeur et celle de l'autre. */
  const meet = (a: RefugeAnimal, b: RefugeAnimal) => {
    const ma = animalMood(a);
    const mb = animalMood(b);
    const pb = at.get(b.id)!;
    if (mb === 'angry') {
      say(b.id, '💢');
      shake(b.id);
      say(a.id, '😨');
      move(a.id, awayFrom(at.get(a.id)!, pb, size * 2.5), 2.2);
    } else if (mb === 'meh') {
      say(b.id, '😒');
      move(b.id, awayFrom(pb, at.get(a.id)!, size * 1.2), 0.8);
      say(a.id, ma === 'happy' ? '❓' : '😶');
    } else if (mb === 'sad') {
      say(a.id, '🤗');
      say(b.id, '🥹');
      jump(a.id, 1);
    } else {
      // Deux animaux de bonne humeur jouent ensemble.
      const both = ma === 'happy' && mb === 'happy';
      say(a.id, both ? '💕' : '👋');
      say(b.id, both ? '💕' : '🎵');
      jump(a.id, both ? 3 : 1);
      later(250, () => jump(b.id, both ? 3 : 1));
    }
  };

  /** Ce que fait un animal libre, selon son humeur. */
  const act = (a: RefugeAnimal) => {
    const mood = animalMood(a);
    const others = animals.filter((o) => o.id !== a.id);
    const friend = others.length ? others[Math.floor(Math.random() * others.length)] : null;
    const r = Math.random();
    const me = at.get(a.id)!;
    if (friend && ((mood === 'happy' && r < 0.55) || (mood === 'content' && r < 0.25))) {
      const pf = at.get(friend.id)!;
      const side = me.x < pf.x ? -1 : 1;
      const dur = move(a.id, { x: pf.x + side * size * 0.8, y: pf.y + 4 }, mood === 'happy' ? 1.4 : 1);
      if (mood === 'happy') say(a.id, '😄', dur);
      later(dur, () => {
        face(a.id, side > 0);
        meet(a, friend);
      });
      busy.set(friend.id, Date.now() + dur + 2500);
    } else if (mood === 'angry' && friend && r < 0.5) {
      // Il charge un autre animal, qui s'enfuit.
      say(a.id, '💢');
      const pf = at.get(friend.id)!;
      const dur = move(a.id, { x: pf.x - (me.x < pf.x ? 1 : -1) * size * 0.6, y: pf.y }, 2.4);
      later(Math.max(0, dur - 300), () => {
        say(friend.id, '😨');
        move(friend.id, awayFrom(pf, me, size * 3), 2.6);
      });
    } else if (mood === 'angry') {
      say(a.id, '😤');
      shake(a.id);
      busy.set(a.id, Date.now() + 1800);
    } else if (mood === 'sad') {
      // Il s'isole dans un coin, tout doucement.
      const corner = { x: Math.random() < 0.5 ? area.x0 : area.x1 - size, y: area.y0 + Math.random() * (area.y1 - area.y0 - size) };
      if (r < 0.5) move(a.id, corner, 0.45);
      else busy.set(a.id, Date.now() + 3000);
      if (r < 0.6) say(a.id, r < 0.3 ? '💧' : '😢', 3000);
    } else if (mood === 'meh') {
      // Il évite les autres.
      const near = others.map((o) => at.get(o.id)!).sort((p, q) => Math.hypot(p.x - me.x, p.y - me.y) - Math.hypot(q.x - me.x, q.y - me.y))[0];
      move(a.id, near ? awayFrom(me, near, size * 1.5) : randomSpot(), 0.7);
      if (r < 0.3) say(a.id, '😒');
    } else {
      // Heureux ou content : balade, petits bonds, chansonnette.
      if (mood === 'happy' && r > 0.85) {
        jump(a.id, 2);
        say(a.id, '✨');
        busy.set(a.id, Date.now() + 1500);
      } else {
        move(a.id, randomSpot(), mood === 'happy' ? 1.2 : 1);
        if (r > 0.8) say(a.id, '🎵');
      }
    }
  };

  /** Arrête l'animal choisi là où il est, et le remonte si la fiche le cacherait. */
  const hold = (id: string) => {
    const tr = trip.get(id);
    const v = pos.get(id);
    if (!v) return;
    v.stopAnimation();
    if (tr) {
      const p = Easing.inOut(Easing.sin)(Math.min(1, (Date.now() - tr.t0) / tr.dur));
      const here = { x: tr.from.x + (tr.to.x - tr.from.x) * p, y: tr.from.y + (tr.to.y - tr.from.y) * p };
      at.set(id, here);
      v.setValue(here);
    }
    const here = at.get(id)!;
    const maxY = area.y0 + (area.y1 - area.y0) * 0.4;
    if (here.y > maxY) move(id, { x: here.x, y: maxY }, 2.5, true);
    else if (tr && Date.now() - tr.t0 < tr.dur) share({ k: 'move', id, ...toShare(here), ms: 200 });
  };
  const holdRef = useRef(hold);
  holdRef.current = hold;
  useEffect(() => {
    if (heldId) holdRef.current(heldId);
  }, [heldId]);

  const react = (id: string, bubble: string) => {
    say(id, bubble);
    jump(id, 2);
  };

  const latest = useRef(act);
  latest.current = act;

  /** Rejoue les gestes décidés par l'autre téléphone. */
  const replay = (ops: Op[]) => {
    replaying.current = true;
    try {
      ops.forEach((op) => {
        if (!pos.has(op.id)) return; // animal pas encore chargé ici
        if (op.k === 'move') move(op.id, { x: area.x0 + op.x * spanX, y: area.y0 + op.y * spanY }, 1, false, op.ms);
        else if (op.k === 'say') say(op.id, op.b, op.ms);
        else if (op.k === 'jump') jump(op.id, op.n);
        else if (op.k === 'shake') shake(op.id);
        else face(op.id, op.left);
      });
    } finally {
      replaying.current = false;
    }
  };
  /** Où en est chaque animal, pour un téléphone qui arrive. */
  const snapshot = (): Op[] =>
    [...at.entries()].map(([id, p]) => {
      const tr = trip.get(id);
      return { k: 'move', id, ...toShare(p), ms: Math.max(500, tr ? Math.round(tr.t0 + tr.dur - Date.now()) : 0) };
    });
  const brain = useRef({ replay, snapshot, isLeader, heldByPeer });
  brain.current = { replay, snapshot, isLeader, heldByPeer };

  // Signes de vie entre les deux téléphones tant que l'enclos est ouvert.
  useEffect(() => {
    if (paused) return;
    const ping = (hi: boolean) => bus.send({ t: 'on', hi, held: held.current });
    const stop = bus.listen((m) => {
      const from = String(m.d ?? '');
      if (!from) return;
      if (m.t === 'off') {
        peers.delete(from);
      } else if (m.t === 'on') {
        // Celui qui arrive reprend la scène de celui qui était déjà là.
        const leads = brain.current.isLeader();
        peers.set(from, { at: Date.now(), held: typeof m.held === 'string' ? m.held : null });
        if (m.hi) {
          ping(false);
          if (leads) bus.send({ t: 'ops', ops: brain.current.snapshot() });
        }
      } else if (m.t === 'ops' && Array.isArray(m.ops)) {
        brain.current.replay(m.ops as Op[]);
      }
    });
    ping(true);
    const beat = setInterval(() => ping(false), 2500);
    return () => {
      stop();
      clearInterval(beat);
      bus.send({ t: 'off' });
      peers.clear();
    };
  }, [paused, bus, peers]);

  // L'autre sait tout de suite de quel animal je m'occupe.
  useEffect(() => {
    if (!paused) bus.send({ t: 'on', hi: false, held: heldId });
  }, [heldId, paused, bus]);
  useEffect(() => {
    if (asleep || paused || animals.length === 0) return;
    let alive = true;
    const tick = () => {
      if (!alive) return;
      const now = Date.now();
      const free = animals.filter((a) => a.id !== held.current && !brain.current.heldByPeer(a.id) && (busy.get(a.id) ?? 0) < now);
      if (free.length && brain.current.isLeader()) latest.current(free[Math.floor(Math.random() * free.length)]);
      next = setTimeout(tick, 900 + Math.random() * 1400);
    };
    let next = setTimeout(tick, 1200); // laisse à l'autre le temps de se signaler
    return () => {
      alive = false;
      clearTimeout(next);
    };
  }, [asleep, paused, animals, busy]);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  return { pos, hop, fx, react };
}

/** Un animal en grand dans l'enclos (déplacé par useHerd). */
function BigWanderer({
  animal, pos, hop, fx, size, sleepy, selected, onPress,
}: {
  animal: RefugeAnimal;
  pos: Animated.ValueXY;
  hop: Animated.Value;
  fx: Fx | undefined;
  size: number;
  sleepy: boolean;
  selected: boolean;
  onPress: () => void;
}) {
  const left = fx?.left ?? seeded(animal.id, 3) > 0.5;
  return (
    <Animated.View style={[styles.wanderer, { width: size + 40, transform: [{ translateX: Animated.add(pos.x, -20) }, { translateY: pos.y }] }]}>
      {/* Dès que le doigt se pose : l'animal bouge, un appui complet pourrait le manquer. */}
      <Pressable onPressIn={onPress} onPress={onPress} hitSlop={14} accessibilityRole="button" accessibilityLabel={animal.name ?? animal.species}>
        {selected ? <View style={[styles.ring, { width: size * 0.9, left: size * 0.05, top: size * 0.82 }]} /> : null}
        <Animated.View style={{ transform: [{ translateY: hop }] }}>
          <Critter species={animal.species} color={animal.color} size={size} flip={left} sleepy={sleepy} />
        </Animated.View>
      </Pressable>
      {fx?.bubble ? (
        <View style={styles.bubble} pointerEvents="none">
          <Text style={styles.bubbleTxt}>{fx.bubble}</Text>
        </View>
      ) : null}
      {animal.name ? (
        <Text style={styles.name} numberOfLines={1}>
          {animal.name}
        </Text>
      ) : null}
    </Animated.View>
  );
}

/** La fiche d'un animal : bonheur, nourrir avec le garde-manger, câlin, récolte. */
function AnimalCard({
  animal, pantry, bottom, onClose, onPet, onFeed, onHarvest, onRename, onGoMarket,
}: {
  animal: RefugeAnimal;
  pantry: Partial<Record<FoodId, number>> | null;
  bottom: number;
  onClose: () => void;
  onPet: () => void;
  onFeed: (f: FoodId | null) => Promise<void>;
  onHarvest: () => Promise<void>;
  onRename: (name: string) => void;
  onGoMarket: () => void;
}) {
  const t = useT();
  const joy = currentHappiness(animal);
  const mood = animalMood(animal);
  const joyColor = joy >= 70 ? '#7BBF6A' : joy >= 35 ? colors.ambre : colors.corail;
  const [edit, setEdit] = useState(false);
  const [name, setName] = useState(animal.name ?? '');
  const [busy, setBusy] = useState(false);
  const loved = LOVED_FOODS[animal.species as Species] ?? [];
  const stock = FOODS.filter((f) => (pantry?.[f.id] ?? 0) > 0);
  const product = PRODUCT_OF[animal.species as Species];
  const good = GOODS.find((g) => g.id === product);
  const run = async (fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={[styles.card, { paddingBottom: bottom + spacing.md }]}>
      <View style={styles.cardHead}>
        <Critter species={animal.species} color={animal.color} size={56} />
        <View style={{ flex: 1 }}>
          {edit ? (
            <TextInput
              value={name}
              onChangeText={setName}
              autoFocus
              maxLength={24}
              style={styles.nameInput}
              placeholder={t('refuge.visit.namePlaceholder')}
              placeholderTextColor={colors.texteGris}
              onSubmitEditing={() => {
                setEdit(false);
                onRename(name);
              }}
              onBlur={() => {
                setEdit(false);
                if (name !== (animal.name ?? '')) onRename(name);
              }}
            />
          ) : (
            <Pressable onPress={() => setEdit(true)}>
              <Text style={styles.cardName}>
                {animal.name || t(`refuge.species.${animal.species}.name`)} <Text style={styles.pencil}>✎</Text>
              </Text>
            </Pressable>
          )}
          <Text style={styles.meta}>
            {t(`refuge.species.${animal.species}.name`)} · {t(`refuge.origin.${animal.origin}`, { date: longDate(animal.adopted_at) })}
          </Text>
          <View style={styles.joyRow} accessibilityLabel={`${t('refuge.care.happiness')} ${joy}%`}>
            <Text style={styles.mood}>
              {MOOD_EMOJI[mood]} {t(`refuge.mood.${mood}`)}
            </Text>
            <View style={styles.joyTrack}>
              <View style={[styles.joyFill, { width: `${joy}%`, backgroundColor: joyColor }]} />
            </View>
          </View>
        </View>
        <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('common.close')}>
          <Text style={styles.x}>✕</Text>
        </Pressable>
      </View>

      <View style={styles.actions}>
        <Pressable onPress={onPet} style={styles.action} accessibilityRole="button">
          <Text style={styles.actionTxt}>🤲 {t('refuge.care.pet')}</Text>
        </Pressable>
        {good ? (
          <Pressable onPress={() => run(onHarvest)} style={[styles.action, styles.harvest]} accessibilityRole="button">
            <Text style={styles.actionTxt}>
              {good.emoji} {t(`refuge.goods.${good.id}.collect`)}
            </Text>
          </Pressable>
        ) : null}
      </View>

      <Text style={styles.label}>{t('refuge.care.feed')}</Text>
      {pantry === null ? (
        <Pressable onPress={() => run(() => onFeed(null))} style={[styles.action, { flex: 0 }]} accessibilityRole="button">
          <Text style={styles.actionTxt}>🥕 {t('refuge.care.feed')}</Text>
        </Pressable>
      ) : stock.length === 0 ? (
        <Pressable onPress={onGoMarket} style={styles.empty} accessibilityRole="button">
          <Text style={styles.emptyTxt}>{t('refuge.view.pantryEmpty')}</Text>
        </Pressable>
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 8 }}>
          {stock.map((f) => (
            <Pressable key={f.id} onPress={() => run(() => onFeed(f.id))} style={styles.food} accessibilityRole="button">
              {loved.includes(f.id) ? <Text style={styles.heart}>❤️</Text> : null}
              <KTile sheet="farm" tile={f.tile} size={36} />
              <Text style={styles.foodTxt}>
                {t(`refuge.food.${f.id}`)} ×{pantry?.[f.id]}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      )}
      {!good ? <Text style={styles.note}>{t('refuge.view.noProduct')}</Text> : null}
    </View>
  );
}

const INK = '#26203a';
const styles = StyleSheet.create({
  hud: { position: 'absolute', left: spacing.md, right: spacing.md, flexDirection: 'row', justifyContent: 'space-between' },
  back: { backgroundColor: 'rgba(27,27,58,0.72)', borderRadius: 16, paddingHorizontal: 12, paddingVertical: 6 },
  backTxt: { fontFamily: fonts.bodySemiBold, fontSize: 15, color: '#FBF6EF' },
  hint: { position: 'absolute', alignSelf: 'center', backgroundColor: 'rgba(27,27,58,0.72)', borderRadius: 14, paddingHorizontal: 14, paddingVertical: 7 },
  hintTxt: { fontFamily: fonts.bodySemiBold, fontSize: 14, color: '#FBF6EF' },
  wanderer: { position: 'absolute', left: 0, top: 0, alignItems: 'center' },
  ring: { position: 'absolute', height: 14, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.55)', borderWidth: 2, borderColor: '#F2D06B' },
  snap: { backgroundColor: '#F2D06B', borderWidth: 2, borderColor: INK, minWidth: 60, alignItems: 'center' },
  snapTxt: { fontFamily: fonts.bodyBold, fontSize: 14, color: '#1B1B3A' },
  bubble: {
    position: 'absolute',
    top: -22,
    right: 6,
    backgroundColor: '#fff',
    borderRadius: 14,
    borderWidth: 2,
    borderColor: INK,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  bubbleTxt: { fontSize: 18 },
  name: {
    marginTop: -6,
    backgroundColor: '#f3ece1',
    borderWidth: 1.5,
    borderColor: INK,
    borderRadius: 3,
    paddingHorizontal: 6,
    overflow: 'hidden',
    color: '#1B1B3A',
    fontFamily: fonts.bodySemiBold,
    fontSize: 13,
  },
  card: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#F6E7C8',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderTopWidth: 4,
    borderColor: '#8A6D4B',
    padding: spacing.md,
    gap: spacing.sm,
  },
  cardHead: { flexDirection: 'row', gap: spacing.md, alignItems: 'center' },
  cardName: { fontFamily: fonts.bodyBold, fontSize: 18, color: colors.encre },
  pencil: { fontSize: 13, color: colors.texteGris },
  meta: { fontFamily: fonts.bodyRegular, fontSize: 12, color: colors.texteGris },
  nameInput: { fontFamily: fonts.bodyBold, fontSize: 18, color: colors.encre, borderBottomWidth: 1, borderBottomColor: colors.ambre },
  joyRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  mood: { fontFamily: fonts.bodySemiBold, fontSize: 12, color: colors.encre },
  joyTrack: { flex: 1, height: 8, borderRadius: 4, backgroundColor: 'rgba(27,27,58,0.12)', overflow: 'hidden' },
  joyFill: { height: 8, borderRadius: 4 },
  x: { fontSize: 18, color: colors.texteGris, paddingHorizontal: 4 },
  actions: { flexDirection: 'row', gap: 8 },
  action: { flex: 1, alignItems: 'center', backgroundColor: '#B9E0A5', borderRadius: 12, borderWidth: 2, borderColor: INK, paddingVertical: 8 },
  discard: { backgroundColor: '#f3ece1' },
  preview: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(16,16,40,0.94)', paddingHorizontal: spacing.lg, gap: spacing.md },
  previewTitle: { fontFamily: fonts.bodyBold, fontSize: 18, color: '#FBF6EF', textAlign: 'center' },
  previewFrame: { flex: 1 },
  harvest: { backgroundColor: '#F2D06B' },
  actionTxt: { fontFamily: fonts.bodySemiBold, fontSize: 14, color: colors.encre },
  label: { fontFamily: fonts.bodySemiBold, fontSize: 13, color: colors.texteGris },
  food: { alignItems: 'center', backgroundColor: '#FBF2DE', borderRadius: radius.md, borderWidth: 2, borderColor: '#8A6D4B', padding: 6, minWidth: 76 },
  heart: { position: 'absolute', right: 4, top: 2, fontSize: 11 },
  foodTxt: { fontFamily: fonts.bodySemiBold, fontSize: 12, color: colors.encre },
  empty: { backgroundColor: '#FBF2DE', borderRadius: radius.md, borderWidth: 2, borderColor: '#8A6D4B', padding: spacing.sm },
  emptyTxt: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.texteSombre, textAlign: 'center' },
  note: { fontFamily: fonts.bodyRegular, fontSize: 12, color: colors.texteGris, textAlign: 'center' },
});
