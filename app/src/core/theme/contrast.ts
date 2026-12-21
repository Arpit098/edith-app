// WCAG 2.x contrast: how text reads over the background (a photo's dim is raised until it does). Android composites
// views in sRGB-encoded space, so a layer of colour c at alpha a over b is c·a + b·(1 − a) per
// channel, and contrast uses the relative luminance of the result.

import { rgbaOf } from './tokens';

export type Rgb = readonly [number, number, number]; // sRGB-encoded, 0..1

const linear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);

/** WCAG relative luminance. */
export function luminance([r, g, b]: Rgb): number {
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

/** WCAG contrast ratio, 1..21. */
export function contrast(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/** A CSS colour (with its alpha) laid over an opaque colour. */
export function composite(css: string, under: Rgb): Rgb {
  const [r, g, b, a] = rgbaOf(css) as [number, number, number, number];
  return [r * a + under[0] * (1 - a), g * a + under[1] * (1 - a), b * a + under[2] * (1 - a)];
}
