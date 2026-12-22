// The voice screen's orb (Arpit's reference, 22 Dec): a blob made of fine dots, pink on one side and
// violet on the other, turning slowly and swelling with the voice. Three shells of dots, each a
// static SVG drawn once (a deformed sphere seen at a tilt: near dots larger and brighter), each
// turned and breathed by transforms on the native driver; `level` (0..1, the microphone) springs
// their size. Nothing is redrawn per frame. With "Remove animations" on it holds still.

import { memo, useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { chat, mixHex, useMotionSettings } from '../core/theme';

export interface Shell {
  count: number;
  lobes: number; // bumps around the blob
  bump: number; // how far they stick out, of the radius
  seed: number;
  turnMs: number; // one full turn (negative: the other way)
  breathMs: number;
}

const SHELLS: readonly Shell[] = [
  { count: 520, lobes: 3, bump: 0.14, seed: 0.3, turnMs: 26_000, breathMs: 3600 },
  { count: 380, lobes: 4, bump: 0.11, seed: 1.7, turnMs: -34_000, breathMs: 4700 },
  { count: 260, lobes: 2, bump: 0.18, seed: 2.9, turnMs: 41_000, breathMs: 5900 },
];

export interface Dot {
  x: number;
  y: number;
  r: number;
  color: string;
  opacity: number;
}

/** A shell's dots in a 200×200 box: a Fibonacci sphere, bumped into a blob, tilted, near ones bigger. */
export function shellDots(s: Shell): Dot[] {
  const out: Dot[] = [];
  const golden = Math.PI * (3 - Math.sqrt(5));
  const tilt = 0.5;
  for (let i = 0; i < s.count; i++) {
    const y0 = 1 - (2 * (i + 0.5)) / s.count;
    const ring = Math.sqrt(1 - y0 * y0);
    const a = i * golden;
    let x = Math.cos(a) * ring;
    let z = Math.sin(a) * ring;
    let y = y0;
    const k = 1 + s.bump * Math.sin(s.lobes * a + s.seed) * Math.cos((s.lobes - 1) * Math.acos(y0) + s.seed * 2);
    x *= k;
    y *= k;
    z *= k;
    // Tilted towards the viewer a little, so the top shows.
    const yt = y * Math.cos(tilt) - z * Math.sin(tilt);
    const zt = y * Math.sin(tilt) + z * Math.cos(tilt);
    const near = (zt + 1.2) / 2.4; // 0 far .. 1 near
    const side = Math.min(1, Math.max(0, (x + 1) / 2)); // pink on the left, violet on the right
    out.push({
      x: 100 + x * 78,
      y: 100 + yt * 78,
      r: 0.55 + near * 0.95,
      color: mixHex(chat.folds[0]!, chat.folds[2]!, side),
      opacity: 0.18 + near * 0.82,
    });
  }
  return out;
}

const ShellArt = memo(function ShellArt({ dots, size }: { dots: Dot[]; size: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 200 200">
      {dots.map((d, i) => (
        <Circle key={i} cx={d.x} cy={d.y} r={d.r} fill={d.color} opacity={d.opacity} />
      ))}
    </Svg>
  );
});

export const DotOrb = memo(function DotOrb({ level, size = 260, busy = false }: { level: number; size?: number; busy?: boolean }) {
  const { reduceMotion } = useMotionSettings();
  const art = useMemo(() => SHELLS.map(shellDots), []);
  const voice = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    // Quick to swell, a little slower to settle: it follows the voice without jitter.
    Animated.spring(voice, { toValue: busy ? 0.15 : level, damping: 14, stiffness: 160, mass: 0.6, useNativeDriver: true }).start();
  }, [voice, level, busy]);
  return (
    <View style={{ width: size, height: size }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID="dot-orb">
      {SHELLS.map((s, i) => (
        <ShellLayer key={i} shell={s} dots={art[i]!} size={size} voice={voice} moving={!reduceMotion} />
      ))}
    </View>
  );
});

function ShellLayer({ shell, dots, size, voice, moving }: { shell: Shell; dots: Dot[]; size: number; voice: Animated.Value; moving: boolean }) {
  const turn = useRef(new Animated.Value(0)).current;
  const breath = useRef(new Animated.Value(0.5)).current;
  useEffect(() => {
    if (!moving) return;
    const spin = Animated.loop(Animated.timing(turn, { toValue: 1, duration: Math.abs(shell.turnMs), easing: Easing.linear, useNativeDriver: true }));
    const ease = Easing.inOut(Easing.sin);
    const swell = Animated.loop(
      Animated.sequence([
        Animated.timing(breath, { toValue: 1, duration: shell.breathMs, easing: ease, useNativeDriver: true }),
        Animated.timing(breath, { toValue: 0, duration: shell.breathMs, easing: ease, useNativeDriver: true }),
      ]),
    );
    spin.start();
    swell.start();
    return () => {
      spin.stop();
      swell.stop();
    };
  }, [turn, breath, moving, shell.turnMs, shell.breathMs]);
  const rotate = turn.interpolate({ inputRange: [0, 1], outputRange: shell.turnMs > 0 ? ['0deg', '360deg'] : ['360deg', '0deg'] });
  const scale = Animated.add(breath.interpolate({ inputRange: [0, 1], outputRange: [0.95, 1.03] }), voice.interpolate({ inputRange: [0, 1], outputRange: [0, 0.22] }));
  return (
    // Cached as a texture: the dots are drawn once, then only turned and scaled.
    <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ rotate }, { scale }] }]} renderToHardwareTextureAndroid shouldRasterizeIOS>
      <ShellArt dots={dots} size={size} />
    </Animated.View>
  );
}
