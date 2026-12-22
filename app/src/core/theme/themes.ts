// The background (Settings → Background, the one appearance choice left; Arpit, 21 Dec): a look in
// the app's own neutral colours, a gradient preset, one built with "Custom…", or a photo. Pure data
// and maths: core/theme/index.ts provides the active theme to the app, ui/Ambient draws it. Every
// surface on top is flat and opaque (tokens.ts), so only text drawn straight on the background
// needs the contrast checks here.

import { composite, contrast, luminance, type Rgb } from './contrast';
import { anglePoints, GRADIENT_BACKGROUNDS, hexOf, MAX_CUSTOM, normalizeGradient, radialCenter, tame, type CustomGradient, type GradientSpec } from './gradients';
import { isPhotoBackground, normalizePhotoBackground, normalizePhotos, PHOTO_DIM_LIMIT, type Photo, type PhotoBackground, type PhotoFocus } from './photos';
import { chat, colors, rgbaOf } from './tokens';

export * from './gradients';
export * from './photos';

export interface ThemePreset {
  id: string;
  name: string;
  bg: string; // the app's background, opaque '#rrggbb'
  glow: string; // the ambient glow's colour (top-left), opaque
  glow2: string; // the second glow (bottom-right), opaque
  glowAlpha: number; // how strong the glows are, 0..1 (0: none)
  accent: string; // opaque '#rrggbb'
}

/** The app's one look: neutral greys on near-black (the backgrounds "in the app's colours" use it). */
export const GRAPHITE: ThemePreset = { id: 'graphite', name: 'Graphite', bg: colors.bg, glow: '#9AA3B2', glow2: '#6B7380', glowAlpha: 0.1, accent: colors.accent };

export type BackgroundId = 'glow' | 'plain' | 'sweep' | 'horizon' | 'dots' | 'grid';

/** The backgrounds in the theme's own colours (the gradient ones are in gradients.ts). */
export const BACKGROUNDS: readonly { id: BackgroundId; name: string }[] = [
  { id: 'glow', name: 'Glow' }, // the theme's two soft glows (the app as it was)
  { id: 'plain', name: 'Plain' },
  { id: 'sweep', name: 'Sweep' }, // a diagonal wash from one glow colour to the other
  { id: 'horizon', name: 'Horizon' }, // a band of light across the lower half
  { id: 'dots', name: 'Dots' },
  { id: 'grid', name: 'Grid' },
];

export interface Appearance {
  /** A BackgroundId (in the app's colours), a gradient background's id, a custom one's, or a photo. */
  background: string | PhotoBackground;
  customGradients: CustomGradient[]; // up to MAX_CUSTOM, built with "Custom…"
  photos: Photo[]; // up to MAX_PHOTOS, newest first ("Your photo…")
}

export const DEFAULT_BACKGROUND: BackgroundId = 'glow'; // the default (and where a lost photo falls back to)
export const DEFAULT_APPEARANCE: Appearance = { background: DEFAULT_BACKGROUND, customGradients: [], photos: [] };

/**
 * A stored or partial appearance, made whole and valid. Fields from the old glass design (theme,
 * bubbles, accent, glass) are ignored; a missing or unknown background, or one that points at
 * nothing (a deleted custom gradient or photo), falls back to the default.
 */
export function normalizeAppearance(v: unknown): Appearance {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const customGradients: CustomGradient[] = [];
  for (const c of Array.isArray(o.customGradients) ? o.customGradients : []) {
    if (customGradients.length === MAX_CUSTOM) break;
    const id = (c as { id?: unknown } | null)?.id;
    const spec = normalizeGradient(c);
    if (spec && typeof id === 'string' && /^custom-\d+$/.test(id) && !customGradients.some((x) => x.id === id)) customGradients.push({ id, ...spec });
  }
  const photos = normalizePhotos(o.photos);
  const background = typeof o.background === 'string' ? (isBackground(o.background, customGradients) ? o.background : null) : normalizePhotoBackground(o.background, photos);
  return { background: background ?? DEFAULT_BACKGROUND, customGradients, photos };
}

const isBackground = (id: string, customs: readonly CustomGradient[]) =>
  BACKGROUNDS.some((b) => b.id === id) || GRADIENT_BACKGROUNDS.some((b) => b.id === id) || customs.some((c) => c.id === id);

/** The id for a new custom gradient: one more than the highest so far (ids are never reused while kept). */
export function nextCustomId(customs: readonly CustomGradient[]): string {
  return `custom-${customs.reduce((n, c) => Math.max(n, Number(c.id.slice('custom-'.length)) || 0), 0) + 1}`;
}

// ---- colour maths ----

const fmt = (n: number) => String(Math.round(n * 1000) / 1000);

/** An opaque colour at an alpha, as 'rgba(…)'. */
export function withAlpha(hex: string, alpha: number): string {
  const [r, g, b] = rgbaOf(hex);
  return `rgba(${Math.round(r! * 255)}, ${Math.round(g! * 255)}, ${Math.round(b! * 255)}, ${fmt(alpha)})`;
}

export const rgbOf = (css: string): Rgb => rgbaOf(css).slice(0, 3) as unknown as Rgb;

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const mix = (a: Rgb, b: Rgb, t: number): Rgb => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const MID = [0.25, 0.5, 0.75]; // where a gradient is sampled between two stops

// ---- the background behind everything ----

/** One layer of a background: a gradient through 2+ colours (CSS, with alpha), evenly spaced. */
export type BackgroundLayer =
  | { kind?: 'linear'; colors: readonly [string, string, ...string[]]; start: { x: number; y: number }; end: { x: number; y: number } }
  | { kind: 'radial'; colors: readonly [string, string, ...string[]]; center: { x: number; y: number }; radius: number };

export interface BackgroundLook {
  id: string;
  bg: string; // opaque: what's under the layers
  layers: BackgroundLayer[];
  pattern: { kind: 'dots' | 'grid'; color: string } | null;
  drift: boolean; // the first layer drifts slowly (gradients' "drift" variants)
  /** A photo under the layers (the layers are then its dim and tint, each one even colour). */
  photo?: PhotoLook;
}

export interface PhotoLook {
  uri: string;
  width: number;
  height: number;
  blur: number;
  focus: PhotoFocus;
  tones: readonly Rgb[]; // the photo's own colours that matter for text (photoTones)
  dim: number; // percent, as drawn: the chosen dim, or more where text needed it
  raised: boolean; // the dim was raised for readability
}

const PHOTO_TINT_ALPHA = 0.2;

/** A photo as a background: dimmed (black at `dim`%), then washed with the theme's glow if `tint`. */
export function photoLook(p: ThemePreset, photo: Photo, adjust: PhotoBackground, dim = adjust.dim): BackgroundLook {
  const shade = (c: string): BackgroundLayer => ({ colors: [c, c], start: { x: 0, y: 0 }, end: { x: 0, y: 1 } });
  const layers = [shade(withAlpha('#000000', dim / 100)), ...(adjust.tint ? [shade(withAlpha(p.glow, PHOTO_TINT_ALPHA))] : [])];
  const tones = photo.tones.map(rgbOf);
  const shaded = (t: Rgb) => layers.reduce((u, l) => composite(l.colors[0], u), t);
  return {
    id: 'photo',
    bg: hexOf(shaded(tones[0]!)), // the dimmed photo's mean
    layers,
    pattern: null,
    drift: false,
    photo: { uri: photo.uri, width: photo.width, height: photo.height, blur: adjust.blur, focus: adjust.focus, tones, dim, raised: dim > adjust.dim },
  };
}

/** A gradient spec as a background: its stops tamed to its intensity (dark enough for text), on its darkest stop. */
export function gradientLook(id: string, spec: GradientSpec, drift = false): BackgroundLook {
  const stops = spec.stops.map((s) => tame(s, spec.intensity));
  const darkest = stops.reduce((a, b) => (luminance(rgbOf(b)) < luminance(rgbOf(a)) ? b : a));
  const colors = stops as unknown as readonly [string, string, ...string[]];
  const layer: BackgroundLayer = spec.kind === 'radial' ? { kind: 'radial', colors, center: radialCenter(spec.angle), radius: 0.85 } : { kind: 'linear', colors, ...anglePoints(spec.angle) };
  return { id, bg: darkest, layers: [layer], pattern: null, drift };
}

/** A background as drawn: in the theme's colours (BACKGROUNDS), a gradient preset, or a custom gradient. */
export function backgroundLook(p: ThemePreset, id: string, customs: readonly CustomGradient[] = []): BackgroundLook {
  const preset = GRADIENT_BACKGROUNDS.find((b) => b.id === id);
  if (preset) return gradientLook(id, preset.spec, preset.drift);
  const custom = customs.find((c) => c.id === id);
  if (custom) return gradientLook(id, custom);
  const glow = withAlpha(p.glow, p.glowAlpha);
  const glow2 = withAlpha(p.glow2, p.glowAlpha * 0.6);
  const clear = withAlpha(p.glow, 0);
  const clear2 = withAlpha(p.glow2, 0);
  const soft = (c: string, a: number) => withAlpha(c, Math.max(p.glowAlpha, 0.08) * a); // OLED: a faint pattern still
  const look = (bid: BackgroundId, layers: BackgroundLayer[], pattern: BackgroundLook['pattern'] = null): BackgroundLook => ({ id: bid, bg: p.bg, layers, pattern, drift: false });
  switch (id as BackgroundId) {
    case 'plain':
      return look('plain', []);
    case 'sweep':
      return look('sweep', [{ colors: [glow, withAlpha(p.glow2, p.glowAlpha * 0.9)], start: { x: 0, y: 0 }, end: { x: 1, y: 1 } }]);
    case 'horizon':
      return look('horizon', [{ colors: [clear, withAlpha(p.glow, p.glowAlpha * 1.2), withAlpha(p.glow2, p.glowAlpha * 0.5), clear2], start: { x: 0.5, y: 0.35 }, end: { x: 0.5, y: 1 } }]);
    case 'dots':
    case 'grid':
      return look(id as 'dots' | 'grid', [{ colors: [glow, clear], start: { x: 0, y: 0 }, end: { x: 0.75, y: 0.55 } }], {
        kind: id as 'dots' | 'grid',
        // Dots a little fainter than first shipped (0.9): on Aurora's brightest glow a dot under dim
        // text or the blue accent fell just under 4.5:1.
        color: soft(p.glow === p.bg ? '#FFFFFF' : p.glow, id === 'dots' ? 0.7 : 0.55),
      });
    case 'glow':
    default:
      return look('glow', [
        { colors: [glow, clear], start: { x: 0, y: 0 }, end: { x: 0.75, y: 0.55 } },
        { colors: [clear2, glow2], start: { x: 0.3, y: 0.55 }, end: { x: 1, y: 1 } },
      ]);
  }
}

/**
 * The colours a background can show anywhere (for contrast): the plain background, and the
 * background under every layer's every stop and the points between them, alone and stacked (the
 * brightest point), with the pattern over all of those.
 */
export function backdropSamples(look: BackgroundLook): Rgb[] {
  // A photo: its colours under its even layers (dim, tint).
  if (look.photo) return [rgbOf(look.bg), ...look.photo.tones.map((t) => look.layers.reduce((u, l) => composite(l.colors[0], u), t))];
  const base = rgbOf(look.bg);
  const sum = (c: Rgb) => c[0] + c[1] + c[2];
  const out: Rgb[] = [base];
  let stacked = base; // every layer's brightest stop over the ones before: the brightest point
  for (const layer of look.layers) {
    let brightest = stacked;
    const alone = layer.colors.map((c) => composite(c, base));
    const over = layer.colors.map((c) => composite(c, stacked));
    for (let i = 0; i < over.length; i++) {
      out.push(alone[i]!, over[i]!);
      if (sum(over[i]!) > sum(brightest)) brightest = over[i]!;
      if (i > 0) for (const t of MID) out.push(mix(alone[i - 1]!, alone[i]!, t), mix(over[i - 1]!, over[i]!, t));
    }
    stacked = brightest;
  }
  out.push(stacked);
  if (look.pattern) out.push(...out.map((b) => composite(look.pattern!.color, b)));
  return out;
}

// ---- the resolved theme ----

/** Arpit's and EDITH's chat bubbles: flat and opaque, so their text always reads. */
export interface BubbleLook {
  fill: string;
  edge: string; // a hairline, so a bubble keeps its shape over a busy photo
  ink: string; // the text
  inkDim: string; // captions (time, ticks, "voice")
  inkSoft: string; // the quote's pane inside the bubble
  quoteDim: string; // the quote's text on that pane
  /** Drawn over the fill, left to right (Arpit's bubbles): `fill` is its middle colour. */
  gradient?: readonly string[];
}

// Arpit's: the chat gradient with white text; EDITH's: dark grey (tokens `chat`).
const MY_BUBBLE: BubbleLook = { fill: chat.mine, edge: 'rgba(255, 255, 255, 0.10)', ink: '#FFFFFF', inkDim: 'rgba(255, 255, 255, 0.92)', inkSoft: 'rgba(0, 0, 0, 0.22)', quoteDim: 'rgba(255, 255, 255, 0.92)', gradient: chat.gradient };
const EDITH_BUBBLE: BubbleLook = { fill: chat.edith, edge: colors.hairline, ink: colors.text, inkDim: colors.textDim, inkSoft: 'rgba(255, 255, 255, 0.07)', quoteDim: colors.textDim };

/** A bubble's face as view style: its fill and a hairline edge. */
export function bubbleFace(b: BubbleLook) {
  return { backgroundColor: b.fill, borderColor: b.edge };
}

/** Everything that depends on the chosen background, resolved once per change. */
export interface Theme {
  appearance: Appearance;
  bg: string; // the background's base (opaque)
  accent: string;
  accentSoft: string;
  accentText: string; // text on an accent fill
  background: BackgroundLook;
  my: BubbleLook;
  edith: BubbleLook;
}

/** The theme for an appearance: the background as drawn; everything else is the app's one look. */
export function resolveTheme(appearance: Appearance): Theme {
  const background = resolveBackground(appearance);
  return { appearance, bg: background.bg, accent: colors.accent, accentSoft: colors.accentSoft, accentText: colors.accentText, background, my: MY_BUBBLE, edith: EDITH_BUBBLE };
}

/** Text drawn straight on the background (headings, captions, the greeting). */
const ON_BACKDROP = [colors.text, colors.textDim];
const DIM_STEP = 5;

/** The lowest contrast of `css` laid over each ground, against that ground. */
function worstOn(css: string, grounds: readonly Rgb[]): number {
  let least = Infinity;
  for (const u of grounds) {
    const c = composite(css, u);
    least = Math.min(least, contrast(c, u));
  }
  return least;
}

/**
 * The background as drawn. A photo is dimmed at least as much as chosen, and more (in steps of
 * DIM_STEP, up to PHOTO_DIM_LIMIT) until the app's text reads at 4.5:1 over every colour that
 * matters in it (its mean, brightest and darkest patches). Darker only reads better, so the first
 * dim that passes is the answer; at most (LIMIT − dim) / STEP cheap checks, once per change.
 */
function resolveBackground(appearance: Appearance): BackgroundLook {
  const chosen = appearance.background;
  const photo = isPhotoBackground(chosen) ? appearance.photos.find((p) => p.uri === chosen.uri) : undefined;
  if (!isPhotoBackground(chosen) || !photo) return backgroundLook(GRAPHITE, typeof chosen === 'string' ? chosen : DEFAULT_BACKGROUND, appearance.customGradients);
  for (let dim = chosen.dim; ; dim = Math.min(PHOTO_DIM_LIMIT, dim + DIM_STEP)) {
    const look = photoLook(GRAPHITE, photo, chosen, dim);
    if (dim >= PHOTO_DIM_LIMIT || ON_BACKDROP.every((c) => worstOn(c, backdropSamples(look)) >= 4.5)) return look;
  }
}
