import React, { useEffect, useRef, useState } from 'react';
import { Animated, PanResponder, Pressable, StyleSheet, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import { colors } from '../theme/colors';
import { spacing } from '../theme/typography';
import { useT } from '../i18n';

const ORDER_KEY = 'fil_home_order_v1';
const GAP = spacing.md;

export type HomeSection = { key: string; node: React.ReactNode };

/**
 * Les blocs de l'accueil, réorganisables comme les icônes d'un iPhone :
 * un appui long sur un bloc passe en mode « organiser », puis on fait glisser
 * la poignée ↕ d'un bloc pour le déplacer. L'ordre est mémorisé sur l'appareil.
 */
export function HomeSections({
  sections,
  editing,
  onEditing,
  onDragging,
}: {
  sections: HomeSection[];
  editing: boolean;
  onEditing: (on: boolean) => void;
  /** Pour bloquer le défilement de la page pendant qu'on déplace un bloc. */
  onDragging: (on: boolean) => void;
}) {
  const t = useT();
  const [saved, setSaved] = useState<string[]>([]);
  const [dragKey, setDragKey] = useState<string | null>(null);
  const dragY = useRef(new Animated.Value(0)).current;
  const heights = useRef<Record<string, number>>({});
  const offset = useRef(0);

  useEffect(() => {
    AsyncStorage.getItem(ORDER_KEY)
      .then((v) => {
        const parsed = v ? JSON.parse(v) : null;
        if (Array.isArray(parsed)) setSaved(parsed.filter((k) => typeof k === 'string'));
      })
      .catch(() => {});
  }, []);

  // Ordre affiché : celui mémorisé, puis les blocs qu'il ne connaît pas encore.
  const keys = sections.map((s) => s.key);
  const order = [
    ...saved.filter((k) => keys.includes(k)),
    ...keys.filter((k) => !saved.includes(k)),
  ];
  const orderRef = useRef(order);
  orderRef.current = order;

  const persist = (next: string[]) => {
    AsyncStorage.setItem(ORDER_KEY, JSON.stringify(next)).catch(() => {});
  };

  const responders = useRef<Record<string, ReturnType<typeof PanResponder.create>>>({});
  const responderFor = (key: string) => {
    if (!responders.current[key]) {
      responders.current[key] = PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: () => {
          offset.current = 0;
          dragY.setValue(0);
          setDragKey(key);
          onDragging(true);
          Haptics.selectionAsync().catch(() => {});
        },
        onPanResponderMove: (_e, g) => {
          let t = g.dy - offset.current;
          const list = orderRef.current;
          const i = list.indexOf(key);
          // Dépassé la moitié du bloc voisin → on échange leurs places.
          const next = list[i + 1];
          const prev = list[i - 1];
          const swap = (a: number, b: number) => {
            const copy = [...list];
            [copy[a], copy[b]] = [copy[b], copy[a]];
            orderRef.current = copy;
            setSaved(copy);
            Haptics.selectionAsync().catch(() => {});
          };
          if (next && t > 0) {
            const h = (heights.current[next] ?? 0) + GAP;
            if (h > GAP && t > h / 2) {
              swap(i, i + 1);
              offset.current += h;
              t -= h;
            }
          } else if (prev && t < 0) {
            const h = (heights.current[prev] ?? 0) + GAP;
            if (h > GAP && -t > h / 2) {
              swap(i, i - 1);
              offset.current -= h;
              t += h;
            }
          }
          dragY.setValue(t);
        },
        onPanResponderRelease: () => finish(),
        onPanResponderTerminate: () => finish(),
      });
    }
    return responders.current[key];
  };

  const finish = () => {
    persist(orderRef.current);
    onDragging(false);
    Animated.spring(dragY, { toValue: 0, useNativeDriver: false, bounciness: 4 }).start(() =>
      setDragKey(null),
    );
  };

  const byKey = Object.fromEntries(sections.map((s) => [s.key, s.node]));

  return (
    <View style={{ gap: GAP }}>
      {order.map((key) => {
        const dragging = dragKey === key;
        return (
          <Animated.View
            key={key}
            onLayout={(e) => {
              heights.current[key] = e.nativeEvent.layout.height;
            }}
            style={[
              dragging && {
                transform: [{ translateY: dragY }, { scale: 1.02 }],
                zIndex: 10,
                elevation: 10,
                shadowColor: '#000',
                shadowOpacity: 0.25,
                shadowRadius: 14,
                shadowOffset: { width: 0, height: 8 },
              },
            ]}
          >
            <Pressable
              onLongPress={() => {
                if (editing) return;
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
                onEditing(true);
              }}
              delayLongPress={450}
            >
              {/* En mode « organiser », les blocs ne réagissent plus aux touches. */}
              <View pointerEvents={editing ? 'none' : 'auto'}>
                {byKey[key]}
              </View>
            </Pressable>
            {editing ? (
              <View
                {...responderFor(key).panHandlers}
                style={styles.grip}
                accessibilityLabel={t('home.moveBlock')}
              >
                <Text style={styles.gripTxt}>↕</Text>
              </View>
            ) : null}
          </Animated.View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  grip: {
    position: 'absolute',
    top: -8,
    right: -6,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.encre,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.creme,
  },
  gripTxt: { color: colors.creme, fontSize: 20, fontWeight: '700' },
});
