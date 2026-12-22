// The chat's bubbles: Arpit's on the chat gradient, EDITH's flat grey; each side's ink for the text, the captions
// and the quote (on its own pane), no extra view and no clipping per bubble (cheap in long lists).

import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';
import { StyleSheet, Text } from 'react-native';

import { DEFAULT_APPEARANCE, resolveTheme, ThemeContext, type Theme } from '../../../core/theme';
import { ItemView } from '../ItemView';

jest.setTimeout(30_000);

const USER = {
  id: 1, ts: 1_800_000_000, kind: 'user', text: 'Ship it', origin: 'app', voice: true, ref: 'r', delivery: null, local: null, echoed: true, reaction: null,
  attachments: [], replyTo: { from: 'edith', text: 'The build passed.' },
} as const;
const EDITH = { id: 2, ts: 1_800_000_000, kind: 'assistant', text: 'Done.', lane: null, ref: null } as const;

function render(theme: Theme): ReactTestRenderer {
  jest.spyOn(console, 'error').mockImplementation(() => {});
  let r!: ReactTestRenderer;
  act(() => {
    r = create(
      <ThemeContext.Provider value={theme}>
        <ItemView item={USER as never} onPress={async () => null} tick="delivered" />
        <ItemView item={EDITH as never} onPress={async () => null} />
      </ThemeContext.Provider>,
    );
  });
  return r;
}

const style = (n: ReactTestInstance) => StyleSheet.flatten(n.props.style);
const textOf = (r: ReactTestRenderer, words: string) => r.root.findAllByType(Text).find((t) => [t.props.children].flat().join('') === words)!;
/** The bubble around some text: the nearest ancestor with a background. */
function bubbleAround(n: ReactTestInstance): ReactTestInstance {
  let p = n.parent;
  while (p && !style(p)?.backgroundColor) p = p.parent;
  return p!;
}
const gradients = (n: ReactTestInstance) => n.findAll((x) => Array.isArray(x.props.colors));

afterEach(() => jest.restoreAllMocks());

describe('chat bubbles', () => {
  it('are flat: each side’s fill and hairline edge, its ink, the quote on its pane in its own fade', () => {
    const t = resolveTheme(DEFAULT_APPEARANCE);
    const r = render(t);
    const mine = bubbleAround(textOf(r, 'Ship it'));
    expect(style(mine)).toMatchObject({ backgroundColor: t.my.fill, borderColor: t.my.edge });
    expect(style(textOf(r, 'Ship it')).color).toBe(t.my.ink);
    expect(style(textOf(r, '🎙 voice')).color).toBe(t.my.inkDim);
    expect(style(textOf(r, 'The build passed.')).color).toBe(t.my.quoteDim);
    expect(style(bubbleAround(textOf(r, 'The build passed.'))).backgroundColor).toBe(t.my.inkSoft);
    const hers = bubbleAround(textOf(r, 'Done.'));
    expect(style(hers).backgroundColor).toBe(t.edith.fill);
    expect(style(textOf(r, 'Done.')).color).toBe(t.edith.ink);
    expect(t.my.fill).not.toBe(t.edith.fill); // the two sides tell apart
    // Arpit's: the chat gradient, clipped to its corners; EDITH's: flat, nothing extra.
    expect(gradients(mine).some((g) => JSON.stringify(g.props.colors) === JSON.stringify(t.my.gradient))).toBe(true);
    expect(style(mine).overflow).toBe('hidden');
    expect(gradients(hers)).toHaveLength(0);
    expect(style(hers).overflow).toBeUndefined();
  });

  it('are opaque on every background', () => {
    for (const background of ['glow', 'plain', 'sunset', 'aurora-drift']) {
      const r = render(resolveTheme({ ...DEFAULT_APPEARANCE, background }));
      expect(style(bubbleAround(textOf(r, 'Ship it'))).backgroundColor).toMatch(/^#[0-9A-F]{6}$/i);
    }
  });
});
