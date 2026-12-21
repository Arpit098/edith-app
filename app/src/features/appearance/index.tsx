// Background (Settings → App → Background): the backdrop behind every screen, in the app's own
// colours, a gradient (preset or "Custom…") or one of Arpit's photos. The only look setting: the
// glass design, themes, accents and bubble colours are gone (Arpit, 21 Dec). The choice lives in
// the app's appearance store (core/appearance, provided by the composition root through
// AppearanceContext) and applies at once, everywhere.

import type { FeatureModule } from '../../core/feature';
import { useAppearance } from '../../core/theme';
import { BackgroundSettings } from './BackgroundSettings';
import { backgroundName } from './summary';

function useSummary() {
  return backgroundName(useAppearance().appearance);
}

const appearance: FeatureModule = {
  id: 'appearance',
  settings: [{ title: 'Background', component: BackgroundSettings, group: 'app', icon: 'image-outline', order: 5, summary: useSummary }],
};

export default appearance;
