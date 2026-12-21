import { BACKGROUNDS, GRADIENT_BACKGROUNDS, isPhotoBackground, type Appearance } from '../../core/theme';

/** A background's name, the Settings row's line: "Glow", "Sunset", "Custom 2", "Photo". */
export function backgroundName(a: Appearance): string {
  if (isPhotoBackground(a.background)) return 'Photo';
  const custom = a.customGradients.findIndex((c) => c.id === a.background);
  if (custom >= 0) return `Custom ${custom + 1}`;
  return BACKGROUNDS.find((b) => b.id === a.background)?.name ?? GRADIENT_BACKGROUNDS.find((b) => b.id === a.background)?.name ?? a.background;
}
