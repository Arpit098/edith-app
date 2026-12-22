// The silk curtain at the top of Home and the chat (Arpit's reference, 22 Dec), drawn from the model
// fitted to it pixel by pixel (tokens `chat.silk`): a colour ramp across a tilted fold (black under
// it, then salmon, coral, magenta and pink), a pink wash in the top-left corner, a hot-magenta patch
// near the top, all fading to the page by about 60% of the width down. It hangs from the very top,
// behind the status bar and the clear header.
//
// It flows like cloth: the fold slides slowly across, the hot patch and the corner wash drift and
// swell on their own loops, and the fade stays put so the bottom edge never jumps. Only transforms
// move (native driver); every layer is drawn once. With "Remove animations" on it holds still.

import { memo, useEffect, useId, useRef } from 'react';
import { Animated, Easing, StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Defs, Ellipse, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';

import { chat, useMotionSettings, type SilkPatch, type SilkSpec } from '../core/theme';

/** The box's height, in widths: the colour is gone before its bottom. */
export const SILK_HEIGHT = 0.62;
/** The fold's layer reaches this far past each side, so its slide never shows an edge. */
const BLEED = 0.15;

/** How each moving layer flows: dp each way (x, y), the swell, and one way's ms. */
const FLOW = {
  band: { dx: 0.035, dy: -0.022, scale: 0, ms: 9000 },
  hot: { dx: 0.045, dy: 0.018, scale: 0.08, ms: 7000 },
  wash: { dx: 0.03, dy: 0.012, scale: 0.06, ms: 11000 },
} as const;
type Flow = (typeof FLOW)[keyof typeof FLOW];

export const Silk = memo(function Silk({ spec = chat.silk }: { spec?: SilkSpec }) {
  const { width } = useWindowDimensions();
  const { reduceMotion } = useMotionSettings();
  const height = Math.round(width * SILK_HEIGHT);
  const moving = !reduceMotion;
  const bleed = Math.round(width * BLEED);
  return (
    <View style={[styles.box, { height }]} pointerEvents="none" testID="silk">
      <Flowing flow={FLOW.band} width={width} moving={moving} style={{ left: -bleed, right: -bleed, top: -bleed, bottom: -bleed }}>
        <Band spec={spec.band} width={width + bleed * 2} height={height + bleed * 2} shift={bleed} />
      </Flowing>
      <Flowing flow={FLOW.wash} width={width} moving={moving} style={StyleSheet.absoluteFill}>
        <Patch p={spec.wash} width={width} height={height} />
      </Flowing>
      <Flowing flow={FLOW.hot} width={width} moving={moving} style={StyleSheet.absoluteFill}>
        <Patch p={spec.hot} width={width} height={height} />
      </Flowing>
      <View style={StyleSheet.absoluteFill}>
        <Fade spec={spec} width={width} height={height} />
      </View>
    </View>
  );
});

function Flowing({ flow, width, moving, style, children }: { flow: Flow; width: number; moving: boolean; style: object; children: React.ReactNode }) {
  const t = useRef(new Animated.Value(0.5)).current;
  useEffect(() => {
    if (!moving) {
      t.setValue(0.5);
      return;
    }
    const ease = Easing.inOut(Easing.sin);
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(t, { toValue: 1, duration: flow.ms, easing: ease, useNativeDriver: true }),
        Animated.timing(t, { toValue: 0, duration: flow.ms, easing: ease, useNativeDriver: true }),
      ]),
    );
    // No start delay: the loops' different lengths keep them out of step.
    loop.start();
    return () => loop.stop();
  }, [t, moving, flow.ms]);
  const transform = [
    { translateX: t.interpolate({ inputRange: [0, 1], outputRange: [-flow.dx * width, flow.dx * width] }) },
    { translateY: t.interpolate({ inputRange: [0, 1], outputRange: [-flow.dy * width, flow.dy * width] }) },
    { scale: t.interpolate({ inputRange: [0, 1], outputRange: [1 - flow.scale / 2, 1 + flow.scale / 2] }) },
  ];
  return (
    <Animated.View style={[styles.layer, style, { transform }]} renderToHardwareTextureAndroid testID={moving ? 'silk-moving' : 'silk-still'}>
      {children}
    </Animated.View>
  );
}

/** The fold: the colour ramp across it, at its angle (in a layer `shift` dp bigger on every side). */
function Band({ spec, width, height, shift }: { spec: SilkSpec['band']; width: number; height: number; shift: number }) {
  const id = useId().replace(/:/g, '');
  const w = width - shift * 2; // the screen's width: the model's unit
  const rad = (spec.angle * Math.PI) / 180;
  const n = [Math.cos(rad), -Math.sin(rad)];
  const s0 = spec.stops[0]![0];
  const s1 = spec.stops[spec.stops.length - 1]![0];
  const at = (s: number) => [shift + (spec.x + s * n[0]!) * w, shift + (spec.y + s * n[1]!) * w];
  const [x1, y1] = at(s0);
  const [x2, y2] = at(s1);
  return (
    <Svg width={width} height={height}>
      <Defs>
        <LinearGradient id={id} gradientUnits="userSpaceOnUse" x1={x1} y1={y1} x2={x2} y2={y2}>
          {spec.stops.map(([s, c], i) => (
            <Stop key={i} offset={(s - s0) / (s1 - s0)} stopColor={c} />
          ))}
        </LinearGradient>
      </Defs>
      <Rect width={width} height={height} fill={`url(#${id})`} />
    </Svg>
  );
}

function PatchEllipse({ p, width, id }: { p: SilkPatch; width: number; id: string }) {
  const cx = p.x * width;
  const cy = p.y * width;
  return <Ellipse cx={cx} cy={cy} rx={p.rx * width} ry={p.ry * width} transform={`rotate(${p.rot} ${cx} ${cy})`} fill={`url(#${id})`} />;
}

function PatchStops({ p, id }: { p: SilkPatch; id: string }) {
  return (
    <RadialGradient id={id} cx="50%" cy="50%" r="50%">
      <Stop offset={0} stopColor={p.c} stopOpacity={p.a} />
      <Stop offset={p.m} stopColor={p.c} stopOpacity={p.a * p.k} />
      <Stop offset={1} stopColor={p.c} stopOpacity={0} />
    </RadialGradient>
  );
}

function Patch({ p, width, height }: { p: SilkPatch; width: number; height: number }) {
  const id = useId().replace(/:/g, '');
  return (
    <Svg width={width} height={height}>
      <Defs>
        <PatchStops p={p} id={id} />
      </Defs>
      <PatchEllipse p={p} width={width} id={id} />
    </Svg>
  );
}

/** The fade to the page (and the bottom-right shade): still, so the lower edge never moves. */
function Fade({ spec, width, height }: { spec: SilkSpec; width: number; height: number }) {
  const id = useId().replace(/:/g, '');
  const f = spec.fade;
  const page = spec.corner.c;
  return (
    <Svg width={width} height={height}>
      <Defs>
        <LinearGradient id={`${id}f`} gradientUnits="userSpaceOnUse" x1={0} y1={f.y1 * width} x2={0} y2={f.y2 * width}>
          {f.stops.map(([o, a], i) => (
            <Stop key={i} offset={o} stopColor={page} stopOpacity={a} />
          ))}
        </LinearGradient>
        <PatchStops p={spec.corner} id={`${id}c`} />
      </Defs>
      <Rect width={width} height={height} fill={`url(#${id}f)`} />
      <PatchEllipse p={spec.corner} width={width} id={`${id}c`} />
    </Svg>
  );
}

const styles = StyleSheet.create({
  box: { position: 'absolute', top: 0, left: 0, right: 0, overflow: 'hidden' },
  layer: { position: 'absolute' },
});
