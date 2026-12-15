import React, { useEffect, useRef } from 'react';
import { Animated, Easing, View } from 'react-native';
import Svg, { Defs, Ellipse, RadialGradient, Stop } from 'react-native-svg';

const RAYS = require('../../../assets/refuge/rays.png');

/**
 * Halo de récompense : rayons dorés qui tournent lentement et une lueur qui
 * respire, posés derrière ce qu'on veut mettre en valeur.
 */
export function RewardLight({ size }: { size: number }) {
  const turn = useRef(new Animated.Value(0)).current;
  const pulse = useRef(new Animated.Value(0)).current;
  const appear = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(appear, { toValue: 1, duration: 700, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    const spin = Animated.loop(
      Animated.timing(turn, { toValue: 1, duration: 9000, easing: Easing.linear, useNativeDriver: true }),
    );
    const breathe = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 1300, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: 1300, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    spin.start();
    breathe.start();
    return () => {
      spin.stop();
      breathe.stop();
    };
  }, [turn, pulse, appear]);

  return (
    <Animated.View
      pointerEvents="none"
      style={{
        width: size,
        height: size,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: appear,
        transform: [{ scale: appear.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }],
      }}
    >
      <Animated.Image
        source={RAYS}
        style={{
          position: 'absolute',
          width: size,
          height: size,
          transform: [{ rotate: turn.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }],
        }}
      />
      {/* Second jeu de rayons, en sens inverse, pour que ça scintille. */}
      <Animated.Image
        source={RAYS}
        style={{
          position: 'absolute',
          width: size * 0.8,
          height: size * 0.8,
          opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.25, 0.6] }),
          transform: [{ rotate: turn.interpolate({ inputRange: [0, 1], outputRange: ['15deg', '-345deg'] }) }],
        }}
      />
      <Animated.View
        style={{
          position: 'absolute',
          opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] }),
          transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1.06] }) }],
        }}
      >
        <View style={{ width: size * 0.62, height: size * 0.62 }}>
          <Svg width="100%" height="100%" viewBox="-100 -100 200 200">
            <Defs>
              <RadialGradient id="glow" cx="0" cy="0" r="100" gradientUnits="userSpaceOnUse">
                <Stop offset="0" stopColor="#fffdc2" stopOpacity={1} />
                <Stop offset="0.5" stopColor="#fffedb" stopOpacity={0.5} />
                <Stop offset="1" stopColor="#fffff3" stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Ellipse cx={0} cy={0} rx={100} ry={100} fill="url(#glow)" />
          </Svg>
        </View>
      </Animated.View>
    </Animated.View>
  );
}
