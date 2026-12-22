// Settings → Background: the backgrounds in the app's own colours, the gradient presets and Arpit's
// own gradients ("Custom…"). A tap applies at once. The builder hands its draft to the page
// (`onDraft`) so the page's preview shows it live; it's stored only on Save.

import { useMemo, useState } from 'react';
import { Alert, View } from 'react-native';

import {
  BACKGROUNDS,
  backgroundLook,
  colors,
  DEFAULT_BACKGROUND,
  GRADIENT_BACKGROUNDS,
  GRAPHITE,
  MAX_CUSTOM,
  NEW_BACKGROUND_GRADIENT,
  nextCustomId,
  type Appearance,
  type GradientSpec,
} from '../../core/theme';
import { Ambient } from '../../ui/Ambient';
import { Icon } from '../../ui/Icon';
import { GradientBuilder } from './GradientBuilder';
import { Heading, Hint, LinkButton, shared, Tile } from './parts';

export interface SectionProps {
  appearance: Appearance;
  set: (change: Partial<Appearance>) => void;
}

// Every choice drawn as it would be (the same Ambient the app draws), still. The built-in ones never change.
const THEMED = BACKGROUNDS.map((b) => ({ ...b, look: backgroundLook(GRAPHITE, b.id) }));
const GRADIENTS = GRADIENT_BACKGROUNDS.map((b) => ({ ...b, look: backgroundLook(GRAPHITE, b.id) }));

type Editing = { id: string | null; spec: GradientSpec } | null;

export function BackgroundSection({ appearance, set, onDraft }: SectionProps & { onDraft: (d: Partial<Appearance> | null) => void }) {
  const [editing, setEditing] = useState<Editing>(null);
  const customs = appearance.customGradients;
  const own = useMemo(() => customs.map((c, i) => ({ id: c.id, name: `Custom ${i + 1}`, look: backgroundLook(GRAPHITE, c.id, customs) })), [customs]);

  const edit = (next: Editing) => {
    setEditing(next);
    // The draft as a background of its own, shown by the preview only.
    onDraft(next ? { customGradients: [...customs, { id: 'custom-draft', ...next.spec }], background: 'custom-draft' } : null);
  };
  const save = () => {
    if (!editing) return;
    const id = editing.id ?? nextCustomId(customs);
    const list = editing.id ? customs.map((c) => (c.id === id ? { id, ...editing.spec } : c)) : [...customs, { id, ...editing.spec }];
    set({ customGradients: list, background: id });
    edit(null);
  };
  const remove = () => {
    if (!editing?.id) return;
    const id = editing.id;
    const name = own.find((o) => o.id === id)?.name ?? 'this gradient';
    // Deleting can't be undone: ask first.
    Alert.alert(`Delete ${name}?`, 'It goes from your gradients. This can’t be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          set({ customGradients: customs.filter((c) => c.id !== id), ...(appearance.background === id ? { background: DEFAULT_BACKGROUND } : {}) });
          edit(null);
        },
      },
    ]);
  };

  if (editing) {
    return (
      <GradientBuilder
        title={editing.id ? 'Edit gradient' : 'New gradient'}
        value={editing.spec}
        onChange={(spec) => edit({ ...editing, spec })}
        onSave={save}
        onCancel={() => edit(null)}
        onDelete={editing.id ? remove : undefined}
      />
    );
  }
  const chosen = customs.find((c) => c.id === appearance.background);
  const tile = (b: { id: string; name: string; look: ReturnType<typeof backgroundLook>; drift?: boolean }) => (
    <Tile
      key={b.id}
      name={b.name}
      label={`${b.name} background`}
      on={appearance.background === b.id}
      onPress={() => set({ background: b.id })}
      art={
        <>
          <Ambient look={b.look} />
          {b.drift ? <Icon name="waves" size={16} color={colors.textDim} /> : null}
        </>
      }
    />
  );
  return (
    <>
      <Heading>Simple</Heading>
      <View style={shared.tiles} accessibilityRole="radiogroup">
        {THEMED.map(tile)}
      </View>
      <Heading>Gradients</Heading>
      <View style={shared.tiles} accessibilityRole="radiogroup">
        {GRADIENTS.map(tile)}
      </View>
      <Heading>{`Your gradients (${customs.length} of ${MAX_CUSTOM})`}</Heading>
      {own.length ? (
        <View style={shared.tiles} accessibilityRole="radiogroup">
          {own.map(tile)}
        </View>
      ) : (
        <Hint>None yet: make one with Custom…</Hint>
      )}
      <View style={shared.links}>
        <LinkButton label="Custom…" a11y="New custom gradient" disabled={customs.length >= MAX_CUSTOM} onPress={() => edit({ id: null, spec: NEW_BACKGROUND_GRADIENT })} />
        {chosen ? <LinkButton label={`Edit ${own.find((o) => o.id === chosen.id)?.name ?? ''}`} onPress={() => edit({ id: chosen.id, spec: chosen })} /> : null}
      </View>
      {customs.length >= MAX_CUSTOM ? <Hint>{`You have ${MAX_CUSTOM}, the most kept: edit or delete one to make another.`}</Hint> : null}
      <Hint>The drifting ones move slowly; they hold still with “Remove animations”.</Hint>
    </>
  );
}
