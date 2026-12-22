// Design tokens (PLAN.md §4.11, "Graphite"; Arpit, 21 Dec: the glass look is gone): flat, opaque
// dark-grey surfaces on a near-black background, white text, and white as the one accent (light
// pills with dark text, like the reference). Every colour in the app comes from here; screens never
// use raw colour values (src/__tests__/no-raw-colours.test.ts checks).

/** The logo's colours (measured from app/assets/brand/edith-logo-source.jpg). */
export const brand = {
  blue: '#7CAEDC', // the rings' soft blue: the status orb and small marks
  ink: '#10171D', // the source's background: icon background layer and splash
} as const;

export const colors = {
  bg: '#0B0B0C', // near-black app background
  text: '#F4F4F5',
  textDim: 'rgba(244, 244, 245, 0.60)',
  textFaint: 'rgba(244, 244, 245, 0.38)',
  textSecondary: '#C9C9CE', // secondary text on a card: opaque, never faded
  accent: '#F4F4F5', // white pills (New chat, Send)
  accentText: '#0B0B0C', // text on an accent fill
  accentSoft: 'rgba(255, 255, 255, 0.12)',
  ok: '#8BD3A6',
  warn: '#E8C27A',
  warnSoft: 'rgba(232, 194, 122, 0.20)',
  danger: '#F08A8A',
  dangerSoft: 'rgba(240, 138, 138, 0.18)',
  hairline: 'rgba(255, 255, 255, 0.08)',
  scrim: 'rgba(0, 0, 0, 0.55)',
  ripple: 'rgba(255, 255, 255, 0.08)',
  // Surfaces, all opaque: the header and sheets, cards, and a card that stands out.
  surface: '#161618', // the header, menus, sheets, the composer
  card: '#1C1C1F', // cards and rows (the home tiles, conversations)
  cardRaised: '#26262A', // a card that stands out (system messages, a pressed or current row)
  input: '#232327', // text fields and the search box
  userBubble: '#2A2A2E', // Arpit's messages
  assistantBubble: '#18181B', // EDITH's messages
  code: 'rgba(0, 0, 0, 0.35)',
  diffAdd: 'rgba(139, 211, 166, 0.14)',
  diffAddText: '#A7E3BD',
  diffDel: 'rgba(240, 138, 138, 0.14)',
  diffDelText: '#F5B0B0',
  diffHunk: '#A9CBEF',
  overlay: 'rgba(11, 11, 12, 0.66)', // over a thumbnail while it uploads
  overlayStrong: 'rgba(11, 11, 12, 0.8)', // small controls on a thumbnail (remove)
} as const;

/** 'rgba(r, g, b, a)' or '#rrggbb' → [r, g, b, a] in 0..1, for colour maths. */
export function rgbaOf(css: string): number[] {
  const hex = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(css);
  if (hex) return [parseInt(hex[1]!, 16) / 255, parseInt(hex[2]!, 16) / 255, parseInt(hex[3]!, 16) / 255, 1];
  const m = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)$/.exec(css);
  if (!m) return [0, 0, 0, 0];
  return [Number(m[1]) / 255, Number(m[2]) / 255, Number(m[3]) / 255, m[4] === undefined ? 1 : Number(m[4])];
}

/** A token as an SVG gradient stop: an opaque '#rrggbb' and its opacity (stops take alpha apart). */
export function stopOf(css: string): { color: string; opacity: number } {
  const [r, g, b, a] = rgbaOf(css);
  const hex = (v: number) => Math.round(v * 255).toString(16).padStart(2, '0');
  return { color: `#${hex(r!)}${hex(g!)}${hex(b!)}`, opacity: a! };
}

/** A soft ellipse of the silk curtain (ui/Silk): sizes in widths of the screen. */
export interface SilkPatch {
  c: string; // '#rrggbb'
  x: number; // centre
  y: number;
  rx: number;
  ry: number;
  rot: number; // degrees
  a: number; // opacity at the centre
  m: number; // where the middle stop sits (0..1)
  k: number; // opacity there, of `a`
}

/**
 * The silk curtain (Arpit's reference, 22 Dec), fitted to it pixel by pixel: a colour ramp across a
 * fold tilted `angle` degrees (black, salmon, coral, magenta, pink: [distance across, colour]), a
 * pink wash in the top-left corner, a hot-magenta patch near the top, a fade to the page from `y1`
 * to `y2` ([offset, opacity]) and a soft shade in the bottom-right corner. In widths of the screen;
 * the box is SILK_HEIGHT widths tall.
 */
export interface SilkSpec {
  band: { angle: number; x: number; y: number; stops: readonly (readonly [number, string])[] };
  wash: SilkPatch;
  hot: SilkPatch;
  fade: { y1: number; y2: number; stops: readonly (readonly [number, number])[] };
  corner: SilkPatch;
}

const SILK: SilkSpec = {
  band: {
    angle: 41,
    x: 0.0258,
    y: -0.0171,
    stops: [[-0.04, '#080607'], [0.03, '#482A2C'], [0.072, '#905255'], [0.118, '#B9686E'], [0.166, '#C06574'], [0.219, '#C65F83'], [0.289, '#C33D8C'], [0.36, '#BD3F8A'], [0.46, '#BC4A90'], [0.6, '#BB5491'], [0.7, '#B9548E']],
  },
  wash: { c: '#B63783', x: 0.204, y: 0.0045, rx: 0.347, ry: 0.253, rot: 8, a: 1, m: 0.45, k: 0.625 },
  hot: { c: '#BA0496', x: 0.593, y: 0.0564, rx: 0.314, ry: 0.154, rot: 21.3, a: 1, m: 0.45, k: 0.865 },
  fade: { y1: 0.37, y2: 0.6, stops: [[0, 0], [0.18, 0.06], [0.38, 0.24], [0.58, 0.55], [0.79, 0.85], [1, 1]] },
  corner: { c: '#080607', x: 1.05, y: 0.55, rx: 0.38, ry: 0.22, rot: 0, a: 0.45, m: 0.5, k: 0.5 },
};


/**
 * The chat's colours (Arpit's reference, 22 Dec): a near-black page with a pink-to-violet glow at the
 * top, Arpit's messages on a coral-pink to violet gradient (white text), EDITH's on dark grey.
 */
export const chat = {
  bg: '#060607',
  gradient: ['#C2406F', '#A62FB3', '#8A1FCF'] as readonly string[], // left to right: Arpit's bubbles, Send
  mine: '#A62FB3', // the gradient's middle: Arpit's bubble where a flat colour is needed
  edith: '#222225',
  ink: '#FFFFFF', // on the gradient (Send's arrow)
  folds: ['#E0557F', '#C23BC0', '#8F2BE0', '#5B22B8'] as readonly string[], // coral-pink, magenta, violet, deep purple (the voice orb)
  silk: SILK, // the silk curtain (ui/Silk), fitted to Arpit's reference
} as const;

export const radius = { s: 10, m: 16, l: 22, pill: 999 } as const;

export const space = { xs: 4, s: 8, m: 12, l: 16, xl: 24 } as const;

export const type = {
  mono: 'monospace',
  size: { caption: 11, small: 13, body: 15, title: 17, heading: 22 },
} as const;

/**
 * Motion (PLAN.md §4.11): durations for fades, and springs for anything that moves.
 * All run on the UI thread (Reanimated); with "Remove animations" on they jump to the end.
 */
export const motion = {
  fast: 120,
  normal: 220,
  slow: 360,
  spring: { damping: 18, stiffness: 180, mass: 1 },
  press: { damping: 15, stiffness: 420, mass: 0.6 }, // squish on press: quick in, a small rebound out
  settle: { damping: 16, stiffness: 220, mass: 1 }, // a new bubble settling into place
  grow: { damping: 17, stiffness: 260, mass: 0.9 }, // a sheet growing out of its trigger
  pressScale: 0.95,
  orbMs: 9000, // one cycle of the thinking orb's swirl (the edge breathes twice in it)
  swipe: { damping: 20, stiffness: 320, mass: 0.7 }, // a swiped message springing back
} as const;

/** The header the shell lays over the content (screens pad by it; see useChrome()). */
export const chrome = { headerHeight: 52 } as const;

/**
 * The thinking orb (ui/ThinkingBubble), a Siri-style orb in the app icon's colours
 * (app/assets/icon.png). Arpit, 31 Oct: "like the new Siri bubble, which is not transparent from
 * inside". It's an opaque sphere, deep indigo at the edge and the logo's blue in the middle, filled with
 * soft colour blobs and ribbons of light. It has a soft-lit rim, a glossy highlight at the top-left
 * and a gentle blue glow round it.
 */
export const orb = {
  centre: '#4F7FDA', // the body, brightest in the middle
  mid: '#2E46AE',
  edge: '#151B5E', // deep indigo at the edge
  blobs: ['rgba(98, 70, 206, 0.75)', 'rgba(124, 174, 220, 0.95)', 'rgba(182, 166, 240, 0.9)', 'rgba(139, 224, 238, 0.9)'], // violet, the logo's blue, lavender, icy cyan (orbShape.BLOBS)
  ribbons: ['rgba(236, 246, 255, 0.7)', 'rgba(150, 232, 244, 0.6)', 'rgba(206, 194, 255, 0.55)'], // icy white, cyan, lavender (orbShape.RIBBONS)
  shade: 'rgba(14, 18, 72, 0.55)', // the sphere's edge falling away into shadow
  rimLit: 'rgba(226, 238, 255, 0.85)', // the soft-lit rim, brightest at the top-left
  rimMid: 'rgba(124, 174, 220, 0.2)',
  rimFar: 'rgba(139, 224, 238, 0.75)', // icy cyan bounce light at the bottom-right
  gloss: 'rgba(255, 255, 255, 0.9)', // the glossy highlight
  glow: 'rgba(124, 174, 220, 0.55)', // the outer glow, fading out
} as const;

/** Two '#rrggbb' colours mixed: t = 0 gives `a`, 1 gives `b` (the voice orb's dots). */
export function mixHex(a: string, b: string, t: number): string {
  const [ar, ag, ab] = rgbaOf(a);
  const [br, bg, bb] = rgbaOf(b);
  const hex = (x: number, y: number) => Math.round((x + (y - x) * t) * 255).toString(16).padStart(2, '0');
  return `#${hex(ar!, br!)}${hex(ag!, bg!)}${hex(ab!, bb!)}`;
}
