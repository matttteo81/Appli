import React, { useEffect, useRef, useState } from 'react';
import {
  AppState,
  LayoutChangeEvent,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { colors } from '../theme/colors';
import { supabase } from '../lib/supabase';
import type { DrawingStroke } from '../types/db';
import { useAuth } from '../store/auth';
import { pushToPartner } from '../lib/push';
import { t as tr, useT } from '../i18n';

/** Notification « dessine sur votre toile » : 4 s après le dernier trait, au plus une par minute. */
const DRAW_PUSH_IDLE = 4000;
const DRAW_PUSH_EVERY = 60000;

const STROKE_WIDTH = 4;
/** Fond de la toile : la gomme dessine avec cette couleur. */
export const CANVAS_BG = colors.cremeDoux;
/** Tailles de trait proposées (fin, moyen, épais) et taille de la gomme. */
export const BRUSH_SIZES = [3, 6, 12];
export const ERASER_SIZE = 24;
type Pt = [number, number];

function toPath(points: Pt[]): string {
  if (points.length === 0) return '';
  if (points.length === 1) {
    const [x, y] = points[0];
    return `M ${x} ${y} L ${x + 0.1} ${y + 0.1}`;
  }
  return points.map(([x, y], i) => `${i === 0 ? 'M' : 'L'} ${x} ${y}`).join(' ');
}

type Props = {
  coupleId: string;
  authorId: string;
  board: 'free' | 'game';
  editable: boolean;
  color: string;
  /** Épaisseur du trait (4 par défaut). */
  width?: number;
  style?: ViewStyle;
};

/**
 * Toile de dessin partagée en temps réel, pour un « board » donné
 * ('free' = dessin libre, 'game' = Dessine & devine). Les points sont
 * normalisés 0..1 pour un rendu identique sur les deux téléphones.
 */
export function SharedCanvas({ coupleId, authorId, board, editable, color, width = STROKE_WIDTH, style }: Props) {
  const [strokes, setStrokes] = useState<DrawingStroke[]>([]);
  const [current, setCurrent] = useState<Pt[]>([]);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const currentRef = useRef<Pt[]>([]);
  const sizeRef = useRef(size);
  const colorRef = useRef(color);
  const widthRef = useRef(width);
  sizeRef.current = size;
  colorRef.current = color;
  widthRef.current = width;
  // Trait que ta moitié est en train de tracer (reçu en direct, pas encore enregistré).
  const [remote, setRemote] = useState<{ c: string; w: number; p: Pt[] } | null>(null);
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const lastLive = useRef(0);
  // Traits en cours d'enregistrement : on ne relit pas la base pendant ce temps.
  const saving = useRef(0);
  const partnerId = useAuth((s) => s.partner?.id);
  const myName = useAuth((s) => s.profile?.display_name);
  const pushTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastPush = useRef(0);
  const pushRef = useRef<() => void>(() => {});
  // Seul le dessin libre a un widget : c'est lui qui prévient ta moitié. La
  // notification réveille son téléphone, qui redessine aussitôt le widget.
  pushRef.current = () => {
    if (board !== 'free' || !partnerId) return;
    if (pushTimer.current) clearTimeout(pushTimer.current);
    const wait = Math.max(DRAW_PUSH_IDLE, lastPush.current + DRAW_PUSH_EVERY - Date.now());
    pushTimer.current = setTimeout(() => {
      pushTimer.current = null;
      lastPush.current = Date.now();
      pushToPartner(partnerId, `✏️ ${myName ?? tr('common.partner')}`, tr('drawing.pushDrawing'), 'drawing');
    }, wait);
  };
  // En quittant la toile, on n'attend pas : la notification part tout de suite.
  const flushRef = useRef<() => void>(() => {});
  flushRef.current = () => {
    if (!pushTimer.current || !partnerId) return;
    clearTimeout(pushTimer.current);
    pushTimer.current = null;
    pushToPartner(partnerId, `✏️ ${myName ?? tr('common.partner')}`, tr('drawing.pushDrawing'), 'drawing');
  };
  useEffect(() => () => flushRef.current(), []);

  useEffect(() => {
    let active = true;
    const load = async () => {
      const { data } = await supabase
        .from('drawing_strokes')
        .select('*')
        .eq('couple_id', coupleId)
        .eq('board', board)
        .order('created_at', { ascending: true });
      if (active && data) setStrokes(data as DrawingStroke[]);
    };
    load();

    const channel = supabase
      .channel(`canvas-${board}-${coupleId}`, { config: { broadcast: { self: false } } })
      // Trait en cours chez ta moitié : affiché tout de suite, sans passer par la base.
      .on('broadcast', { event: 'live' }, ({ payload }) => {
        if (!payload || payload.a === authorId) return;
        setRemote({ c: payload.c, w: payload.w, p: payload.p });
      })
      // Trait terminé : on l'ajoute sans attendre la base.
      .on('broadcast', { event: 'stroke' }, ({ payload }) => {
        const s = payload as DrawingStroke;
        if (!s?.id) return;
        setRemote(null);
        setStrokes((prev) => (prev.some((p) => p.id === s.id) ? prev : [...prev, s]));
      })
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'drawing_strokes', filter: `couple_id=eq.${coupleId}` },
        (payload) => {
          const s = payload.new as DrawingStroke;
          if (s.board !== board) return;
          setRemote(null);
          setStrokes((prev) => (prev.some((p) => p.id === s.id) ? prev : [...prev, s]));
        },
      )
      // Un effacement n'indique pas le couple concerné (pas de filtre possible) :
      // on recharge simplement la toile.
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'drawing_strokes' }, () => {
        load();
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') load();
      });
    channelRef.current = channel;

    // Filets de sécurité : retour au premier plan + relecture régulière.
    const appSub = AppState.addEventListener('change', (st) => {
      if (st === 'active') load();
    });
    const poll = setInterval(() => {
      if (AppState.currentState === 'active' && currentRef.current.length === 0 && saving.current === 0) load();
    }, 4000);

    return () => {
      active = false;
      channelRef.current = null;
      appSub.remove();
      clearInterval(poll);
      supabase.removeChannel(channel);
    };
  }, [coupleId, board, authorId]);

  const normalize = (pts: Pt[]) => {
    const { w, h } = sizeRef.current;
    return pts.map(([x, y]) => [
      Math.round(Math.max(0, Math.min(1, x / w)) * 1000) / 1000,
      Math.round(Math.max(0, Math.min(1, y / h)) * 1000) / 1000,
    ]);
  };

  /** Envoie le trait en cours à ta moitié (au plus ~12 fois par seconde). */
  const sendLive = (pts: Pt[]) => {
    const now = Date.now();
    if (now - lastLive.current < 80 || sizeRef.current.w === 0) return;
    lastLive.current = now;
    channelRef.current
      ?.send({
        type: 'broadcast',
        event: 'live',
        payload: { a: authorId, c: colorRef.current, w: widthRef.current, p: normalize(pts) },
      })
      .catch(() => {});
  };

  const commit = async (pts: Pt[]) => {
    const { w, h } = sizeRef.current;
    if (w === 0 || h === 0 || pts.length === 0) return;
    const norm = normalize(pts);
    saving.current += 1;
    const { data } = await supabase
      .from('drawing_strokes')
      .insert({
        couple_id: coupleId,
        author_id: authorId,
        color: colorRef.current,
        width: widthRef.current,
        points: norm,
        board,
      })
      .select()
      .single();
    saving.current -= 1;
    if (data) {
      pushRef.current();
      channelRef.current
        ?.send({ type: 'broadcast', event: 'stroke', payload: data })
        .catch(() => {});
      setStrokes((prev) =>
        prev.some((p) => p.id === (data as DrawingStroke).id) ? prev : [...prev, data as DrawingStroke],
      );
    }
  };

  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => editable,
      onMoveShouldSetPanResponder: () => editable,
      onPanResponderGrant: (e) => {
        currentRef.current = [[e.nativeEvent.locationX, e.nativeEvent.locationY]];
        setCurrent(currentRef.current);
      },
      onPanResponderMove: (e) => {
        currentRef.current = [...currentRef.current, [e.nativeEvent.locationX, e.nativeEvent.locationY]];
        setCurrent(currentRef.current);
        sendLive(currentRef.current);
      },
      onPanResponderRelease: () => {
        const pts = currentRef.current;
        currentRef.current = [];
        setCurrent([]);
        commit(pts);
      },
      onPanResponderTerminate: () => {
        const pts = currentRef.current;
        currentRef.current = [];
        setCurrent([]);
        commit(pts);
      },
    }),
  ).current;

  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setSize({ w: width, h: height });
  };

  const { w, h } = size;

  return (
    <View style={[styles.canvas, style]} onLayout={onLayout} {...(editable ? pan.panHandlers : {})}>
      <Svg width="100%" height="100%">
        {w > 0 &&
          strokes.map((s) => (
            <Path
              key={s.id}
              d={toPath(s.points.map(([x, y]) => [x * w, y * h] as Pt))}
              stroke={s.color}
              strokeWidth={s.width}
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
          ))}
        {w > 0 && remote && remote.p.length > 0 && (
          <Path
            d={toPath(remote.p.map(([x, y]) => [x * w, y * h] as Pt))}
            stroke={remote.c}
            strokeWidth={remote.w}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        )}
        {current.length > 0 && (
          <Path
            d={toPath(current)}
            stroke={color}
            strokeWidth={width}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        )}
      </Svg>
    </View>
  );
}

/**
 * Barre d'outils : couleurs, gomme et taille du trait. La gomme dessine avec
 * la couleur du fond, plus large.
 */
export function BrushBar({
  palette,
  color,
  onColor,
  size,
  onSize,
  eraser,
  onEraser,
}: {
  palette: string[];
  color: string;
  onColor: (c: string) => void;
  size: number;
  onSize: (n: number) => void;
  eraser: boolean;
  onEraser: (on: boolean) => void;
}) {
  const t = useT();
  return (
    <View style={styles.bar}>
      <View style={styles.barRow}>
        {palette.map((c) => (
          <Pressable
            key={c}
            onPress={() => {
              onEraser(false);
              onColor(c);
            }}
            accessibilityLabel={t('drawing.color')}
            style={[styles.swatch, { backgroundColor: c }, !eraser && color === c && styles.toolOn]}
          />
        ))}
        <Pressable
          onPress={() => onEraser(!eraser)}
          accessibilityLabel={t('drawing.eraser')}
          style={[styles.swatch, styles.eraser, eraser && styles.toolOn]}
        >
          <Text style={{ fontSize: 17 }}>🧽</Text>
        </Pressable>
      </View>
      <View style={styles.barRow}>
        {BRUSH_SIZES.map((n) => (
          <Pressable
            key={n}
            onPress={() => {
              onEraser(false);
              onSize(n);
            }}
            accessibilityLabel={t('drawing.size', { n })}
            style={[styles.sizeBtn, !eraser && size === n && styles.toolOn]}
          >
            <View
              style={{ width: n + 4, height: n + 4, borderRadius: n, backgroundColor: colors.encre }}
            />
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { gap: 10, paddingVertical: 12, alignItems: 'center' },
  barRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 12 },
  swatch: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: colors.bordure,
    alignItems: 'center',
    justifyContent: 'center',
  },
  eraser: { backgroundColor: colors.creme },
  sizeBtn: {
    width: 44,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: colors.bordure,
    backgroundColor: colors.creme,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toolOn: { borderWidth: 3, borderColor: colors.encre },
  canvas: {
    flex: 1,
    borderRadius: 16,
    backgroundColor: CANVAS_BG,
    borderWidth: 1,
    borderColor: colors.bordure,
    overflow: 'hidden',
  },
});
