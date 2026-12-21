// Settings → Background against a root like App's (the appearance store, the theme it resolves):
// taps apply at once and the preview follows; the builder shows its draft in the preview and keeps
// it only on Save; a photo's sliders preview while dragged and apply on release.

import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { Alert, StyleSheet, Text } from 'react-native';
import { useMemo } from 'react';

import { createAppearanceStore, type AppearanceStore } from '../../../core/appearance';
import { useStore } from '../../../core/store';
import type { PickedWallpaper } from '../../../core/ports';
import {
  AppearanceContext,
  colors,
  DEFAULT_PHOTO_ADJUST,
  hexToHsv,
  MAX_CUSTOM,
  MAX_PHOTOS,
  MotionContext,
  NEW_BACKGROUND_GRADIENT,
  resolveTheme,
  rgbaOf,
  ThemeContext,
  type PhotoBackground,
} from '../../../core/theme';
import { BackgroundSettings } from '../BackgroundSettings';
import { backgroundName } from '../summary';

jest.setTimeout(30_000); // the first run transforms all of React Native: slow on a cold cache

/** The composition root's part: the stored appearance → the theme → the app. */
function Root({ appearance, reduceMotion, children }: { appearance: AppearanceStore; reduceMotion: boolean; children: React.ReactNode }) {
  const chosen = useStore(appearance.store, (a) => a);
  const theme = useMemo(() => resolveTheme(chosen), [chosen]);
  const control = useMemo(() => ({ appearance: chosen, set: appearance.set, photos: appearance.photos }), [chosen, appearance]);
  return (
    <AppearanceContext.Provider value={control}>
      <ThemeContext.Provider value={theme}>
        <MotionContext.Provider value={{ reduceMotion }}>{children}</MotionContext.Provider>
      </ThemeContext.Provider>
    </AppearanceContext.Provider>
  );
}

function mount(appearance: AppearanceStore, reduceMotion = true): ReactTestRenderer {
  jest.spyOn(console, 'error').mockImplementation(() => {}); // react-test-renderer is deprecated in React 19
  let r!: ReactTestRenderer;
  act(() => {
    r = create(
      <Root appearance={appearance} reduceMotion={reduceMotion}>
        <BackgroundSettings />
      </Root>,
    );
  });
  return r;
}

const pressables = (r: ReactTestRenderer, label: string) => r.root.findAll((n) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function');
const byLabel = (r: ReactTestRenderer, label: string) => pressables(r, label)[0]!;
const tap = (r: ReactTestRenderer, label: string) => act(() => byLabel(r, label).props.onPress());
const slider = (r: ReactTestRenderer, label: string) => r.root.find((n) => n.props.label === label && typeof n.props.onChange === 'function' && n.props.value !== undefined);
const has = (r: ReactTestRenderer, testID: string) => r.root.findAll((n) => n.props.testID === testID).length > 0;
const previewRoot = (r: ReactTestRenderer) => r.root.find((n) => n.props.testID === 'background-preview' && n.props.style);
/** The preview's own backdrop: the first Ambient inside it. */
const previewAmbient = (r: ReactTestRenderer) => previewRoot(r).findAll((n) => typeof n.props.testID === 'string' && n.props.testID.startsWith('ambient-') && n.props.style)[0]!.props.testID as string;

afterEach(() => jest.restoreAllMocks());

describe('Background', () => {
  it('is all on one page: the preview, the backgrounds, the photos and Back to the default; no theme, bubble, accent or glass choices', () => {
    const a = createAppearanceStore(undefined);
    const r = mount(a);
    expect(has(r, 'background-preview')).toBe(true);
    expect(pressables(r, 'Dots background')).toHaveLength(1);
    expect(pressables(r, 'Sunset background')).toHaveLength(1);
    expect(pressables(r, 'New custom gradient')).toHaveLength(1);
    const words = r.root.findAllByType(Text).map((t) => [t.props.children].flat().join(''));
    for (const gone of ['Theme', 'Bubbles', 'Accent', 'Glass', 'Midnight', 'My messages']) expect(words).not.toContain(gone);
    expect(byLabel(r, 'Background back to the default').props.disabled).toBe(true);
    tap(r, 'Dots background');
    expect(byLabel(r, 'Background back to the default').props.disabled).toBe(false);
    tap(r, 'Background back to the default');
    expect(a.store.get().background).toBe('glow');
  });

  it('the preview’s card and bubbles are the app’s flat surfaces', () => {
    const r = mount(createAppearanceStore(undefined));
    const fills = previewRoot(r).findAll((n) => n.props.style && StyleSheet.flatten(n.props.style).backgroundColor).map((n) => StyleSheet.flatten(n.props.style).backgroundColor);
    expect(fills).toEqual(expect.arrayContaining([colors.card, colors.userBubble, colors.assistantBubble]));
  });

  it('a background choice redraws the backdrop, gradients included', () => {
    const a = createAppearanceStore(undefined);
    const r = mount(a);
    tap(r, 'Dots background');
    expect(a.store.get().background).toBe('dots');
    expect(previewAmbient(r)).toBe('ambient-dots');
    expect(backgroundName(a.store.get())).toBe('Dots');
    tap(r, 'Lavender mist background');
    expect(previewAmbient(r)).toBe('ambient-lavender');
    expect(previewRoot(r).findAll((n) => n.props.testID === 'ambient-radial').length).toBeGreaterThan(0);
  });

  it('a drifting gradient drifts in the preview, and holds still with "Remove animations"', () => {
    const a = createAppearanceStore(undefined);
    a.set({ background: 'aurora-drift' });
    const still = mount(a, true);
    expect(has(still, 'ambient-drift')).toBe(false);
    const moving = mount(a, false);
    const preview = previewRoot(moving);
    expect(preview.findAll((n) => n.props.testID === 'ambient-drift').length).toBeGreaterThan(0);
    // The thumbnails never move, only the backdrop itself.
    const tile = byLabel(moving, 'Aurora drift background');
    expect(tile.findAll((n) => n.props.testID === 'ambient-drift')).toHaveLength(0);
    act(() => moving.unmount()); // stops the loop
  });

  it('"Custom…" builds a background: stops, type, intensity, live in the preview, kept on Save, then edited and deleted', () => {
    const a = createAppearanceStore(undefined);
    const r = mount(a);
    tap(r, 'New custom gradient');
    expect(has(r, 'builder-background')).toBe(true);
    expect(previewAmbient(r)).toBe('ambient-custom-draft'); // the draft, shown at once
    tap(r, 'Add a colour stop');
    tap(r, 'Mint for stop 3');
    tap(r, 'Radial gradient');
    act(() => slider(r, 'Intensity').props.onChange(0.4));
    tap(r, 'Direction Up left');
    expect(a.store.get().customGradients).toEqual([]); // nothing kept yet
    tap(r, 'Save new gradient');
    const saved = a.store.get();
    expect(saved.customGradients).toEqual([{ id: 'custom-1', stops: ['#9B7CF0', '#2E8BC0', '#3EECAC'], angle: 315, kind: 'radial', intensity: 40 }]);
    expect(saved.background).toBe('custom-1');
    expect(previewAmbient(r)).toBe('ambient-custom-1');
    expect(backgroundName(saved)).toBe('Custom 1');
    tap(r, 'Edit Custom 1');
    tap(r, 'Stop 3 of 3');
    tap(r, 'Remove stop 3');
    tap(r, 'Save edit gradient');
    expect(a.store.get().customGradients[0]!.stops).toEqual(['#9B7CF0', '#2E8BC0']);
    // Delete asks first: cancelling keeps it, confirming removes it (and the background falls back).
    const ask = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    tap(r, 'Edit Custom 1');
    tap(r, 'Delete edit gradient');
    expect(ask).toHaveBeenCalledTimes(1);
    expect(ask.mock.calls[0]![0]).toBe('Delete Custom 1?');
    const buttons = ask.mock.calls[0]![2]!;
    act(() => buttons.find((b) => b.style === 'cancel')!.onPress?.());
    expect(a.store.get().customGradients).toHaveLength(1);
    act(() => buttons.find((b) => b.style === 'destructive')!.onPress!());
    expect(a.store.get()).toMatchObject({ customGradients: [], background: 'glow' });
    expect(has(r, 'builder-background')).toBe(false);
  });

  it('the builder’s sliders move the strip and the preview while dragged, and a stop keeps its hue through brightness 0', () => {
    const a = createAppearanceStore(undefined);
    const r = mount(a);
    tap(r, 'New custom gradient');
    const strip = () => r.root.find((n) => n.props.testID === 'builder-background').findAll((n) => Array.isArray(n.props.colors) && n.props.start)[0]!.props;
    act(() => slider(r, 'Angle').props.onMove(90 / 359)); // dragging, not released
    expect(strip().start).toEqual({ x: 0, y: 0.5 });
    const previewLayer = () => previewRoot(r).findAll((n) => Array.isArray(n.props.colors) && n.props.start)[0]!.props;
    expect(previewLayer().start).toEqual({ x: 0, y: 0.5 });
    act(() => slider(r, 'Intensity').props.onMove(0.2));
    expect(previewLayer().colors).not.toEqual(resolveTheme({ ...a.store.get(), customGradients: [{ id: 'x', ...NEW_BACKGROUND_GRADIENT }], background: 'x' }).background.layers[0]!.colors);
    // Hue: pick 200°, brightness down to 0 (black) and back up: still 200°.
    act(() => slider(r, 'Hue, stop 1').props.onMove(200 / 360));
    act(() => slider(r, 'Brightness, stop 1').props.onChange(0));
    expect(strip().colors[0]).toBe('#000000');
    act(() => slider(r, 'Brightness, stop 1').props.onChange(1));
    expect(hexToHsv(strip().colors[0]).h).toBe(200);
    expect(a.store.get().customGradients).toEqual([]); // all still a draft
    // TalkBack hears each slider once: only the slider itself carries its name.
    const named = r.root.findAll((n) => n.props.accessibilityLabel === 'Intensity' && typeof n.type === 'string');
    expect(named.map((n) => n.props.accessibilityRole)).toEqual(['adjustable']);
  });

  it(`keeps at most ${MAX_CUSTOM} custom backgrounds`, () => {
    const a = createAppearanceStore(undefined);
    a.set({ customGradients: Array.from({ length: MAX_CUSTOM }, (_, i) => ({ id: `custom-${i + 1}`, stops: ['#FF0000', '#0000FF'], angle: 0, kind: 'linear' as const, intensity: 50 })) });
    const r = mount(a);
    expect(byLabel(r, 'New custom gradient').props.disabled).toBe(true);
    expect(pressables(r, 'Custom 6 background')).toHaveLength(1);
  });

});

describe('Background → your photos', () => {
  /** Wallpaper files in memory; each pick a new photo of `grid`'s colour (white unless set). */
  function wallpapers() {
    const disk = new Set<string>();
    let n = 0;
    const w = {
      grid: [[1, 1, 1]] as [number, number, number][],
      cancel: false,
      pick: jest.fn(async (): Promise<PickedWallpaper | null> => {
        if (w.cancel) return null;
        const uri = `file:///docs/wallpapers/${++n}.jpg`;
        disk.add(uri);
        return { uri, width: 1080, height: 1440, grid: w.grid };
      }),
      exists: (uri: string) => disk.has(uri),
      remove: jest.fn((uri: string) => void disk.delete(uri)),
      prune: () => {},
      disk,
    };
    return w;
  }
  const add = async (r: ReactTestRenderer) => {
    await act(async () => {
      await byLabel(r, 'Your photo: pick one from the gallery').props.onPress();
    });
  };
  /** The preview's dim layer: black at the dim drawn. */
  const previewDim = (r: ReactTestRenderer) => {
    const layer = previewRoot(r).findAll((n) => Array.isArray(n.props.colors) && /^rgba\(0, 0, 0,/.test(n.props.colors[0]))[0]!;
    return Math.round(rgbaOf(layer.props.colors[0])[3]! * 100);
  };

  it('"Your photo…" picks from the gallery: the photo becomes the background, live, under the default dim', async () => {
    const files = wallpapers();
    files.grid = [[0.2, 0.25, 0.3]]; // a dark photo: shown as chosen
    const a = createAppearanceStore(undefined, files);
    const r = mount(a);
    await add(r);
    expect(files.pick).toHaveBeenCalledTimes(1);
    const bg = a.store.get().background as PhotoBackground;
    expect(bg).toEqual({ kind: 'photo', uri: 'file:///docs/wallpapers/1.jpg', ...DEFAULT_PHOTO_ADJUST });
    expect(previewAmbient(r)).toBe('ambient-photo');
    expect(has(r, 'ambient-photo')).toBe(true);
    expect(previewDim(r)).toBe(DEFAULT_PHOTO_ADJUST.dim);
    expect(byLabel(r, 'Photo 1 background').props.accessibilityState).toEqual({ selected: true });
    expect(backgroundName(a.store.get())).toBe('Photo');
    // Another background, then back to the photo by its tile.
    tap(r, 'Dots background');
    expect(has(r, 'photo-adjust')).toBe(false);
    tap(r, 'Photo 1 background');
    expect(a.store.get().background).toMatchObject({ kind: 'photo', uri: bg.uri });
  });

  it('blur and dim preview while dragged and apply on release; focus and tint apply at once', async () => {
    const files = wallpapers();
    files.grid = [[0.1, 0.1, 0.1]];
    const a = createAppearanceStore(undefined, files);
    const r = mount(a);
    await add(r);
    act(() => slider(r, 'Dim').props.onMove(0.75)); // 60%
    expect(previewDim(r)).toBe(60);
    expect((a.store.get().background as PhotoBackground).dim).toBe(DEFAULT_PHOTO_ADJUST.dim); // the app waits
    act(() => slider(r, 'Dim').props.onChange(0.75));
    expect((a.store.get().background as PhotoBackground).dim).toBe(60);
    act(() => slider(r, 'Blur').props.onMove(0.5));
    expect((a.store.get().background as PhotoBackground).blur).toBe(DEFAULT_PHOTO_ADJUST.blur);
    act(() => slider(r, 'Blur').props.onChange(0.5));
    expect((a.store.get().background as PhotoBackground).blur).toBe(10);
    // The tile keeps its own small blur (a blur change would decode every tile again); its dim follows.
    const tilePhoto = () => byLabel(r, 'Photo 1 background').find((n) => n.props.photo && n.props.thumb).props.photo;
    expect(tilePhoto()).toMatchObject({ blur: 2, dim: 60 });
    // A 3:4 photo on a taller screen loses its sides: the choices say left, centre, right.
    expect(pressables(r, 'Keep the top in view')).toHaveLength(0);
    tap(r, 'Keep the left in view');
    tap(r, 'Tint the photo a soft grey');
    expect(a.store.get().background).toMatchObject({ focus: 'start', tint: true, dim: 60, blur: 10 });
  });

  it('a bright photo is dimmed further on screen, and the page says so', async () => {
    const files = wallpapers(); // white
    const a = createAppearanceStore(undefined, files);
    const r = mount(a);
    await add(r);
    const drawn = resolveTheme(a.store.get()).background.photo!;
    expect(drawn.raised).toBe(true);
    expect(previewDim(r)).toBe(drawn.dim);
    expect(r.root.findAllByType(Text).some((t) => t.props.children === `Dimmed to ${drawn.dim}% on screen, so text stays easy to read on this photo.`)).toBe(true);
  });

  it(`keeps the ${MAX_PHOTOS} newest as tiles; removing asks first and falls back to the default`, async () => {
    const files = wallpapers();
    const a = createAppearanceStore(undefined, files);
    const r = mount(a);
    for (let i = 0; i < MAX_PHOTOS + 1; i++) await add(r);
    expect(a.store.get().photos).toHaveLength(MAX_PHOTOS);
    expect(files.remove).toHaveBeenCalledWith('file:///docs/wallpapers/1.jpg'); // the oldest's file
    expect(pressables(r, `Photo ${MAX_PHOTOS + 1} background`)).toHaveLength(0);
    const ask = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    tap(r, 'Remove this photo');
    expect(ask.mock.calls[0]![0]).toBe('Remove Photo 1?');
    const buttons = ask.mock.calls[0]![2]!;
    act(() => buttons.find((b) => b.style === 'cancel')!.onPress?.());
    expect(a.store.get().photos).toHaveLength(MAX_PHOTOS);
    act(() => buttons.find((b) => b.style === 'destructive')!.onPress!());
    expect(a.store.get().photos).toHaveLength(MAX_PHOTOS - 1);
    expect(a.store.get().background).toBe('glow');
    expect(files.disk.has('file:///docs/wallpapers/4.jpg')).toBe(false);
  });

  it('a photo that can’t be read says so; cancelling changes nothing; without a place for files there’s no tile', async () => {
    const files = wallpapers();
    const a = createAppearanceStore(undefined, files);
    const r = mount(a);
    files.cancel = true;
    await add(r);
    expect(a.store.get().background).toBe('glow');
    files.pick.mockRejectedValueOnce(new Error('decode failed'));
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    const ask = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    await add(r);
    expect(ask.mock.calls[0]![0]).toBe('Couldn’t use that photo');
    const none = mount(createAppearanceStore(undefined));
    expect(pressables(none, 'Your photo: pick one from the gallery')).toHaveLength(0);
  });
});
