// The chat's flowing glow (Arpit, 22 Dec: "like it's a curtain and it's flowing"): a few tall, soft
// folds of pink, magenta and violet hanging from the top, each swaying sideways and stretching
// down at its own slow pace, so together they ripple like a curtain in a draught. Each fold is
// one SVG ellipse with a radial fade (no hard edges), moved only by transforms on the native driver:
// nothing re-renders per frame. With "Remove animations" on, the folds hang still.

import { memo, useEffect, useId, useRef } from 'react';
import { Animated, Easing, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Defs, Ellipse, RadialGradient, Stop } from 'react-native-svg';

import { chat, useMotionSettings } from '../core/theme';

export interface Fold {
  color: string; // '#rrggbb', from tokens
  opacity: number; // at the fold's brightest
  x: number; // its centre, 0..1 of the width
  width: number; // of the width
  sway: number; // dp each way
  ms: number; // one way
  delay: number; // ms before it starts (so the folds never move in step)
}

/** The chat's folds: coral-pink, magenta, violet and a deep purple, overlapping. */
export const CHAT_FOLDS: readonly Fold[] = [
  { color: chat.folds[0]!, opacity: 0.55, x: 0.18, width: 0.62, sway: 26, ms: 7600, delay: 0 },
  { color: chat.folds[1]!, opacity: 0.5, x: 0.48, width: 0.58, sway: 34, ms: 9400, delay: 1800 },
  { color: chat.folds[2]!, opacity: 0.5, x: 0.8, width: 0.6, sway: 28, ms: 8300, delay: 900 },
  { color: chat.folds[3]!, opacity: 0.35, x: 0.6, width: 0.9, sway: 18, ms: 12000, delay: 3000 },
];

export const Curtain = memo(function Curtain({ folds = CHAT_FOLDS, style, testID = 'curtain' }: { folds?: readonly Fold[]; style?: StyleProp<ViewStyle>; testID?: string }) {
  const { reduceMotion } = useMotionSettings();
  return (
    <View style={[styles.box, style]} pointerEvents="none" testID={testID}>
      {folds.map((f, i) => (
        <FoldView key={i} fold={f} moving={!reduceMotion} />
      ))}
    </View>
  );
});

function FoldView({ fold, moving }: { fold: Fold; moving: boolean }) {
  const id = useId().replace(/:/g, '');
  const t = useRef(new Animated.Value(0.5)).current;
  useEffect(() => {
    if (!moving) {
      t.setValue(0.5);
      return;
    }
    const ease = Easing.inOut(Easing.sin);
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(t, { toValue: 1, duration: fold.ms, easing: ease, useNativeDriver: true }),
        Animated.timing(t, { toValue: 0, duration: fold.ms, easing: ease, useNativeDriver: true }),
      ]),
    );
    const start = setTimeout(() => loop.start(), fold.delay);
    return () => {
      clearTimeout(start);
      loop.stop();
    };
  }, [t, moving, fold.ms, fold.delay]);
  const transform = [
    { translateX: t.interpolate({ inputRange: [0, 1], outputRange: [-fold.sway, fold.sway] }) },
    // Longer at one end of the sway than the other: the hem rises and falls as it moves.
    { scaleY: t.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.86, 1.08, 0.92] }) },
  ];
  const left = `${(fold.x - fold.width / 2) * 100}%` as const;
  const width = `${fold.width * 100}%` as const;
  return (
    <Animated.View style={[styles.fold, { left, width, transform }]} testID={moving ? 'curtain-fold-moving' : 'curtain-fold-still'}>
      <Svg width="100%" height="100%">
        <Defs>
          {/* Brightest near the top (where it hangs from), fading out to the sides and down. */}
          <RadialGradient id={id} cx="50%" cy="20%" rx="50%" ry="80%" gradientUnits="objectBoundingBox">
            <Stop offset="0" stopColor={fold.color} stopOpacity={fold.opacity} />
            <Stop offset="0.55" stopColor={fold.color} stopOpacity={fold.opacity * 0.4} />
            <Stop offset="1" stopColor={fold.color} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Ellipse cx="50%" cy="20%" rx="50%" ry="80%" fill={`url(#${id})`} />
      </Svg>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  box: { position: 'absolute', left: 0, right: 0, overflow: 'hidden' },
  // Hung from above the box, so its top is never seen as an edge; scaleY pivots on its centre.
  fold: { position: 'absolute', top: '-30%', height: '130%' },
});
