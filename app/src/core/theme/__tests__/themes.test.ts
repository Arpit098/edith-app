// The Graphite look and the background (Settings → Background): text reads at 4.5:1 or more on
// every background (in the app's colours, a gradient, a custom one at the builder's extremes, a
// photo); the flat surfaces and bubbles keep their text readable; stored choices (old and new)
// are made whole, the old glass design's fields dropped.

import { contrast, luminance, type Rgb } from '../contrast';
import { colors, rgbaOf } from '../tokens';
import {
  anglePoints,
  BACKGROUND_LUMINANCE,
  BACKGROUNDS,
  backdropSamples,
  backgroundLook,
  coverRect,
  cutAxis,
  DEFAULT_APPEARANCE,
  GRADIENT_BACKGROUNDS,
  GRAPHITE,
  hexToHsv,
  hsvToHex,
  MAX_CUSTOM,
  MAX_PHOTOS,
  nextCustomId,
  normalizeAppearance,
  PHOTO_DIM_LIMIT,
  photoTones,
  resolveTheme,
  rgbOf,
  tame,
  UNKNOWN_TONES,
  type Appearance,
  type CustomGradient,
  type Photo,
  type PhotoBackground,
} from '../themes';

/** The builder's extremes: the brightest colours at full intensity, linear and radial, and the darkest. */
const EXTREMES: CustomGradient[] = [
  { id: 'custom-1', stops: ['#FFFFFF', '#FFFF00', '#00FFFF', '#FF00FF'], angle: 45, kind: 'linear', intensity: 100 },
  { id: 'custom-2', stops: ['#FFFFFF', '#00FF00'], angle: 0, kind: 'radial', intensity: 100 },
  { id: 'custom-3', stops: ['#FFFFFF', '#FF0000', '#0000FF'], angle: 200, kind: 'linear', intensity: 0 },
];

/** A CSS colour laid over an opaque one. */
const layer = (css: string) => {
  const [r, g, b, a] = rgbaOf(css) as [number, number, number, number];
  return (u: Rgb): Rgb => [r * a + u[0] * (1 - a), g * a + u[1] * (1 - a), b * a + u[2] * (1 - a)];
};
const worst = (css: string, grounds: readonly Rgb[]) => {
  const on = layer(css);
  return grounds.reduce((least, u) => Math.min(least, contrast(on(u), u)), Infinity);
};

const appearance = (a: Partial<Appearance>): Appearance => ({ ...DEFAULT_APPEARANCE, customGradients: EXTREMES, ...a });

describe('the flat surfaces', () => {
  it('are opaque, and every text colour reads at 4.5:1 on each of them and on the bubbles', () => {
    const surfaces = { bg: colors.bg, surface: colors.surface, card: colors.card, raised: colors.cardRaised, input: colors.input, mine: colors.userBubble, edith: colors.assistantBubble };
    const low: string[] = [];
    for (const [name, fill] of Object.entries(surfaces)) {
      expect(rgbaOf(fill)[3]).toBe(1);
      for (const [k, c] of [['text', colors.text], ['dim', colors.textDim], ['secondary', colors.textSecondary], ['danger', colors.danger]] as const) {
        const w = worst(c, [rgbOf(fill)]);
        if (w < 4.5) low.push(`${name}/${k}: ${w.toFixed(2)}`);
      }
    }
    expect(low).toEqual([]);
  });

  it('the accent pill (New chat, Send) reads, its text dark on white', () => {
    expect(contrast(rgbOf(colors.accentText), rgbOf(colors.accent))).toBeGreaterThanOrEqual(4.5);
  });

  it('the bubbles are flat, the same on every background, and their quote text reads on its pane', () => {
    const plain = resolveTheme(DEFAULT_APPEARANCE);
    const sunset = resolveTheme({ ...DEFAULT_APPEARANCE, background: 'sunset' });
    expect(sunset.my).toEqual(plain.my);
    expect(sunset.edith).toEqual(plain.edith);
    for (const look of [plain.my, plain.edith]) {
      const pane = layer(look.inkSoft)(rgbOf(look.fill));
      expect(worst(look.ink, [rgbOf(look.fill)])).toBeGreaterThanOrEqual(4.5);
      expect(worst(look.inkDim, [rgbOf(look.fill)])).toBeGreaterThanOrEqual(4.5);
      expect(worst(look.quoteDim, [pane])).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe('backgrounds', () => {
  const all = (): { label: string; samples: Rgb[] }[] => [
    ...BACKGROUNDS.map((b) => ({ label: b.id, samples: backdropSamples(backgroundLook(GRAPHITE, b.id)) })),
    ...GRADIENT_BACKGROUNDS.map((b) => ({ label: b.id, samples: backdropSamples(backgroundLook(GRAPHITE, b.id)) })),
    ...EXTREMES.map((c) => ({ label: c.id, samples: backdropSamples(backgroundLook(GRAPHITE, c.id, EXTREMES)) })),
  ];

  it('the app’s text and dim text read at 4.5:1 directly on every background, custom extremes included', () => {
    const low = all().flatMap(({ label, samples }) => {
      const s = { text: worst(colors.text, samples), dim: worst(colors.textDim, samples) };
      return Object.entries(s)
        .filter(([, v]) => v < 4.5)
        .map(([k, v]) => `${label}: ${k} ${v.toFixed(2)}`);
    });
    expect(low).toEqual([]);
  });

  it('gradient stops are dimmed to the intensity’s cap, keeping their hue', () => {
    for (const i of [0, 50, 100]) {
      const cap = BACKGROUND_LUMINANCE.least + (BACKGROUND_LUMINANCE.most - BACKGROUND_LUMINANCE.least) * (i / 100);
      for (const c of ['#FFFFFF', '#FF7E5F', '#3EECAC', '#FFFF00']) {
        const tamed = tame(c, i);
        expect(luminance(rgbOf(tamed))).toBeLessThanOrEqual(cap + 0.002); // 8-bit rounding
        if (c !== '#FFFFFF') expect(Math.abs(hexToHsv(tamed).h - hexToHsv(c).h)).toBeLessThanOrEqual(6);
      }
    }
    expect(tame('#0B1A2E', 100)).toBe('#0B1A2E'); // dark already: unchanged
  });

  it('about 12–16 gradient presets, linear and radial, some multi-stop, two drifting', () => {
    expect(GRADIENT_BACKGROUNDS.length).toBeGreaterThanOrEqual(12);
    expect(GRADIENT_BACKGROUNDS.length).toBeLessThanOrEqual(16);
    expect(new Set(GRADIENT_BACKGROUNDS.map((b) => b.id)).size).toBe(GRADIENT_BACKGROUNDS.length);
    expect(GRADIENT_BACKGROUNDS.some((b) => b.spec.kind === 'radial')).toBe(true);
    expect(GRADIENT_BACKGROUNDS.some((b) => b.spec.stops.length >= 3)).toBe(true);
    expect(GRADIENT_BACKGROUNDS.filter((b) => b.drift)).toHaveLength(2);
    // No id clashes with the theme-coloured backgrounds.
    expect(GRADIENT_BACKGROUNDS.filter((b) => BACKGROUNDS.some((x) => x.id === b.id))).toEqual([]);
    const sunset = backgroundLook(GRAPHITE, 'sunset');
    expect(sunset.layers[0]!.colors).toHaveLength(3);
    expect(luminance(rgbOf(sunset.bg))).toBeLessThanOrEqual(Math.min(...sunset.layers[0]!.colors.map((c) => luminance(rgbOf(c)))));
    expect(backgroundLook(GRAPHITE, 'lavender').layers[0]!.kind).toBe('radial');
    expect(backgroundLook(GRAPHITE, 'aurora-drift').drift).toBe(true);
  });

  it('the theme’s base is the background’s', () => {
    expect(resolveTheme({ ...DEFAULT_APPEARANCE, background: 'sunset' }).bg).toBe(backgroundLook(GRAPHITE, 'sunset').bg);
    expect(resolveTheme(DEFAULT_APPEARANCE).bg).toBe(colors.bg);
  });
});

describe('gradient maths', () => {
  it('an angle goes across the box: 0 upwards, 90 to the right, 135 corner to corner', () => {
    expect(anglePoints(0)).toEqual({ start: { x: 0.5, y: 1 }, end: { x: 0.5, y: 0 } });
    expect(anglePoints(90)).toEqual({ start: { x: 0, y: 0.5 }, end: { x: 1, y: 0.5 } });
    expect(anglePoints(135)).toEqual({ start: { x: 0, y: 0 }, end: { x: 1, y: 1 } });
  });

  it('hue and brightness round-trip', () => {
    for (const c of ['#FF7E5F', '#22A699', '#6C5BD9', '#F9D423']) {
      const { h, s, v } = hexToHsv(c);
      const back = rgbOf(hsvToHex(h, s, v));
      rgbOf(c).forEach((x, i) => expect(Math.abs(x - back[i]!)).toBeLessThan(0.02));
    }
    expect(hsvToHex(0, 1, 1)).toBe('#FF0000');
    expect(hsvToHex(240, 1, 0.5)).toBe('#000080');
  });
});

describe('a photo background', () => {
  const grid = (...colours: Rgb[]): Rgb[] => Array.from({ length: 12 * 24 }, (_, i) => colours[i % colours.length]!);
  const photo = (name: string, pixels: Rgb[]): Photo => ({ uri: `file:///docs/wallpapers/${name}.jpg`, width: 1080, height: 1440, tones: photoTones(pixels) });
  /** The worst pictures for text: all white, bright and saturated patches, mid grey, black, and unreadable colours. */
  const PHOTOS: Photo[] = [
    photo('white', grid([1, 1, 1])),
    photo('sunlit', grid([1, 1, 0.6], [0.4, 0.9, 1], [1, 1, 1], [0.1, 0.1, 0.12], [0.9, 0.6, 0.2])),
    photo('saturated', grid([1, 0, 0], [0, 1, 0], [0, 0, 1], [1, 1, 0])),
    photo('grey', grid([0.5, 0.5, 0.5])),
    photo('black', grid([0, 0, 0])),
    { uri: 'file:///docs/wallpapers/unknown.jpg', width: 800, height: 600, tones: [...UNKNOWN_TONES] },
  ];
  const on = (p: Photo, adjust: Partial<PhotoBackground> = {}): Appearance => appearance({ photos: PHOTOS, background: { kind: 'photo', uri: p.uri, blur: 4, dim: 35, focus: 'center', tint: false, ...adjust } });

  it('the shades are laid over the photo’s colours: black at the dim, then the soft tint', () => {
    const p = PHOTOS[1]!;
    const t = resolveTheme(on(p, { dim: 80, tint: true }));
    expect(t.background.photo).toMatchObject({ uri: p.uri, blur: 4, focus: 'center' });
    expect(t.background.photo!.dim).toBeGreaterThanOrEqual(80);
    expect(t.background.layers).toHaveLength(2); // the dim, then the tint
    expect(t.bg).toBe(t.background.bg); // the dimmed mean
  });

  it('the app’s text and dim text read at 4.5:1 on any photo: a bright one is dimmed further, and says so', () => {
    const low: string[] = [];
    for (const p of PHOTOS) {
      for (const dim of [0, 35, 80]) {
        for (const tint of [false, true]) {
          const t = resolveTheme(on(p, { dim, tint }));
          const samples = backdropSamples(t.background);
          for (const [k, c] of [['text', colors.text], ['dim', colors.textDim]] as const) {
            if (worst(c, samples) < 4.5) low.push(`${p.uri}/${dim}/${tint}: ${k} ${worst(c, samples).toFixed(2)}`);
          }
        }
      }
    }
    expect(low).toEqual([]);
    const white = resolveTheme(on(PHOTOS[0]!, { dim: 0 })).background.photo!;
    expect(white.raised).toBe(true);
    expect(white.dim).toBeGreaterThan(0);
    expect(white.dim).toBeLessThanOrEqual(PHOTO_DIM_LIMIT);
    expect(resolveTheme(on(PHOTOS[4]!, { dim: 10 })).background.photo).toMatchObject({ dim: 10, raised: false }); // black: as chosen
    // Unknown colours are taken as white: dimmed as much.
    expect(resolveTheme(on(PHOTOS[5]!, { dim: 0 })).background.photo!.dim).toBe(white.dim);
  });

  it('a photo’s tones: the mean first, then the brightest and darkest patches; nothing read is taken as white', () => {
    const tones = photoTones([[1, 1, 1], [0, 0, 0], [0.5, 0.5, 0.5], [1, 0, 0]]);
    expect(tones[0]).toBe('#9F6060'); // the mean of the four: (2.5, 1.5, 1.5) / 4
    expect(tones).toEqual(expect.arrayContaining(['#FFFFFF', '#000000', '#FF0000']));
    expect(photoTones([])).toEqual(['#FFFFFF']);
    expect(photoTones(Array.from({ length: 300 }, (_, i) => [i / 300, i / 300, i / 300] as Rgb)).length).toBeLessThanOrEqual(10);
  });

  it('covers the screen with the cut axis at its focus', () => {
    // A wide photo on a tall screen: its sides are cut.
    expect(cutAxis(400, 800, 1440, 960)).toBe('horizontal');
    expect(coverRect(400, 800, 1440, 960, 'start')).toEqual({ left: 0, top: 0, width: 1200, height: 800 });
    expect(coverRect(400, 800, 1440, 960, 'center')).toEqual({ left: -400, top: 0, width: 1200, height: 800 });
    expect(coverRect(400, 800, 1440, 960, 'end')).toEqual({ left: -800, top: 0, width: 1200, height: 800 });
    // A tall photo, taller than the screen: top and bottom are cut.
    expect(cutAxis(400, 800, 1000, 3000)).toBe('vertical');
    expect(coverRect(400, 800, 1000, 3000, 'end')).toEqual({ left: 0, top: -400, width: 400, height: 1200 });
  });

  it('is stored whole: kept photos and the photo background made valid; one pointing at no kept photo falls back', () => {
    const kept = { uri: 'file:///docs/wallpapers/1.jpg', width: 1080, height: 1440, tones: ['#102030', 'nope', '#FFFFFF'] };
    const a = normalizeAppearance({
      photos: [kept, { ...kept }, { uri: '', width: 1, height: 1 }, { uri: 'x', width: -1, height: 2 }, null, { uri: 'file:///b.jpg', width: 10, height: 10 }, { uri: 'c', width: 1, height: 1 }, { uri: 'd', width: 1, height: 1 }],
      background: { kind: 'photo', uri: kept.uri, blur: 99, dim: -5, focus: 'sideways', tint: 'yes' },
    });
    expect(a.photos).toEqual([
      { ...kept, tones: ['#102030', '#FFFFFF'] },
      { uri: 'file:///b.jpg', width: 10, height: 10, tones: ['#FFFFFF'] }, // no colours: assumed white
      { uri: 'c', width: 1, height: 1, tones: ['#FFFFFF'] },
    ]);
    expect(a.photos).toHaveLength(MAX_PHOTOS);
    expect(a.background).toEqual({ kind: 'photo', uri: kept.uri, blur: 20, dim: 0, focus: 'center', tint: false });
    expect(normalizeAppearance({ photos: [kept], background: { kind: 'photo', uri: 'file:///gone.jpg' } }).background).toBe('glow');
    expect(normalizeAppearance({ background: { kind: 'gif', uri: kept.uri } }).background).toBe('glow');
    expect(resolveTheme({ ...DEFAULT_APPEARANCE, background: { kind: 'photo', uri: 'x', blur: 0, dim: 0, focus: 'center', tint: false } }).background.id).toBe('glow'); // never crashes
  });
});

describe('a stored appearance', () => {
  it('is made whole and valid', () => {
    expect(normalizeAppearance(null)).toEqual(DEFAULT_APPEARANCE);
    expect(normalizeAppearance({ background: 'grid' })).toEqual({ ...DEFAULT_APPEARANCE, background: 'grid' });
    expect(normalizeAppearance({ background: 'nope' }).background).toBe('glow');
  });

  it('from the glass design keeps the background and drops the rest (theme, bubbles, accent, glass)', () => {
    const old = { theme: 'rose', myBubble: 'yellow', edithBubble: null, background: 'dots', glass: 35, accent: 'teal', myGradient: { stops: ['#FF0000', '#00FF00'], angle: 0 } };
    expect(normalizeAppearance(JSON.parse(JSON.stringify(old)))).toEqual({ ...DEFAULT_APPEARANCE, background: 'dots' });
  });

  it('keeps valid gradients and drops broken ones; a background pointing at nothing falls back', () => {
    const good = { id: 'custom-4', stops: ['#ff0000', '#00FF00', '#0000FF'], angle: 400, kind: 'radial', intensity: 140 };
    const a = normalizeAppearance({
      background: 'custom-4',
      customGradients: [good, { id: 'custom-5', stops: ['#FF0000'] }, { id: 'nope', stops: ['#FF0000', '#00FF00'] }, { ...good }, null, 'x'],
    });
    expect(a.customGradients).toEqual([{ id: 'custom-4', stops: ['#FF0000', '#00FF00', '#0000FF'], angle: 40, kind: 'radial', intensity: 100 }]);
    expect(a.background).toBe('custom-4');
    expect(normalizeAppearance({ background: 'custom-9' }).background).toBe('glow'); // deleted
    expect(normalizeAppearance({ background: 'sunset' }).background).toBe('sunset');
  });

  it(`keeps at most ${MAX_CUSTOM} custom gradients, with fresh ids`, () => {
    const many = Array.from({ length: 9 }, (_, i) => ({ id: `custom-${i + 1}`, stops: ['#FF0000', '#0000FF'], angle: 0, kind: 'linear', intensity: 50 }));
    const a = normalizeAppearance({ customGradients: many });
    expect(a.customGradients).toHaveLength(MAX_CUSTOM);
    expect(nextCustomId(a.customGradients)).toBe('custom-7');
    expect(nextCustomId([])).toBe('custom-1');
    expect(nextCustomId(a.customGradients.filter((c) => c.id !== 'custom-2'))).toBe('custom-7');
  });
});
