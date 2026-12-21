# Shared UI

Presentational components used by several features (buttons, chat bubble, diff view, tool-call card). No feature logic or API calls here.

- **Surface** (`Surface.tsx`; Arpit, 21 Dec: the glass design is gone, it lives on the
  `glass-design` branch): a flat, opaque surface in the Graphite look. `surface` for the header,
  menus, sheets and the composer; `card` for cards and rows; `raised` for a card that stands out.
  A hairline edge keeps its shape over a busy background (`edges` limits it). No blur and no
  translucency, so text on it always reads (`core/theme/__tests__/themes.test.ts` checks every text
  colour on every surface at 4.5:1), and it costs nothing per frame.
- **Ambient** (`Ambient.tsx`): the background behind every screen (Settings → Background).
- **Toggle** (`Toggle.tsx`): the on/off switch. The thumb slides and the track fills with the theme's
  accent on the UI thread (a spring, skipped with "Remove animations"); 48 dp touch target; TalkBack
  role "switch" with its checked state. `decorative` draws it inside a row that is itself the switch.
- **Settings pieces** (`SettingsRows.tsx`, Arpit, 1 Nov: "structure like the other image", "better UI
  inside the setting options"): `SummaryCard` (the state at the top, with a big switch), `Section`
  (a sentence-case title, a flat card, helper text under it), `Row` (one ~52 dp line:
  neutral outline icon, label, dim value, chevron; hairlines inset past the icon), `SwitchRow`,
  `SegmentRow`, `SliderRow` (its value beside the label), `Notice` and `PillButton` (a page's one main
  action, full width). Every Settings page is built from these.
- **GrowSheet** (`motion.tsx`): a sheet that grows out of its trigger and shrinks back, unmounted once closed.
- **ThinkingBubble** (`ThinkingBubble.tsx`, motion in `orbShape.ts`): the header's thinking orb, a
  Siri-style orb in the icon's colours (`orb` tokens; Arpit, 31 Oct: "like the new Siri bubble, which
  is not transparent from inside"). An opaque sphere (deep indigo edge, the logo's blue middle) filled
  with soft colour blobs (violet, blue, lavender, icy cyan; radial gradients fading out, since SVG blur
  isn't dependable on Android) and three ribbons of light, under a shaded edge, a glossy highlight at
  the top-left, a soft-lit rim and a gentle outer glow. While EDITH works the blobs drift, the ribbons
  swirl and fold, and the glow and rim breathe: animated props computed in worklets from one phase,
  one UI-thread loop, no React renders per frame. Idle, or with "Remove animations" on, it's a still
  frame of the same orb.
- **SwipeToReply** (`SwipeToReply.tsx`, maths in `swipe.ts`): drag a row right to reply. A
  PanResponder (no gesture library) claims only clearly sideways drags; the row follows a shared
  value and springs back on the UI thread. No haptic: `Vibration` needs the VIBRATE permission,
  which the app blocks (a native follow-up).
