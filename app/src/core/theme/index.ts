// The app's theme: tokens and the active theme (the background chosen in Settings → Background).
//
// Tokens (surfaces, text, danger, spacing…) are module constants (`colors`, `space`…). What the
// background changes comes from the active Theme: `useTheme()` in a component, or
// `themedStyles(t => StyleSheet.create(…))` for a sheet built once per theme.

import { createContext, useContext } from 'react';

import { DEFAULT_APPEARANCE, resolveTheme, type Appearance, type Theme } from './themes';

export * from './contrast';
export * from './themes';
export * from './tokens';

/** The active theme; the default background when nothing provides one (tests). */
export const ThemeContext = createContext<Theme>(resolveTheme(DEFAULT_APPEARANCE));

export function useTheme(): Theme {
  return useContext(ThemeContext);
}

/**
 * A style sheet that depends on the theme: built on first use for each theme and kept, so a
 * re-render costs a lookup. `const useStyles = themedStyles((t) => StyleSheet.create({...}))`, then
 * `const ts = useStyles()` in the component.
 */
export function themedStyles<T>(make: (t: Theme) => T): () => T {
  const built = new WeakMap<Theme, T>();
  return function useThemedStyles() {
    const t = useTheme();
    let s = built.get(t);
    if (!s) built.set(t, (s = make(t)));
    return s;
  };
}

/** Wallpaper photos: pick one from the gallery (it becomes the background), or remove a kept one. */
export interface PhotoActions {
  /**
   * False when Arpit cancels the picker. Throws if the photo couldn't be read or saved. A call while
   * one is in progress gets that one's promise (a double tap opens one picker).
   */
  add(): Promise<boolean>;
  remove(uri: string): void;
}

/** The chosen background and how to change it (Settings → Background); stored on the phone. */
export interface AppearanceControl {
  appearance: Appearance;
  set(change: Partial<Appearance>): void;
  photos?: PhotoActions; // absent where photos can't be kept (tests, web)
}

export const AppearanceContext = createContext<AppearanceControl>({ appearance: DEFAULT_APPEARANCE, set: () => {} });

export function useAppearance(): AppearanceControl {
  return useContext(AppearanceContext);
}

/** What the system asks of motion, read once by the composition root and kept up to date. */
export interface MotionSettings {
  /** Android's "Remove animations": motion jumps to its end state. */
  reduceMotion: boolean;
}

export const MotionContext = createContext<MotionSettings>({ reduceMotion: false });

export function useMotionSettings(): MotionSettings {
  return useContext(MotionContext);
}

/** Space the header (top) and the gesture area (bottom) take from a screen's content (set by the shell). */
export interface ChromeInsets {
  top: number;
  bottom: number;
}

export const ChromeContext = createContext<ChromeInsets>({ top: 0, bottom: 0 });

export function useChrome(): ChromeInsets {
  return useContext(ChromeContext);
}
