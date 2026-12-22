// The voice screen: closed until recording starts; while listening, the time and three buttons
// (start over, done, discard); while transcribing, the buttons wait. Plus the orb's dots.

import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { Modal, Text } from 'react-native';

import { createStore } from '../../../core/store';
import { shellDots } from '../../../ui/DotOrb';
import type { VoiceModel, VoiceState } from '../voice';
import { VoiceScreen } from '../VoiceScreen';

jest.useFakeTimers();

function setup() {
  const store = createStore<VoiceState>({ available: true, phase: 'idle', elapsedMs: 0, level: 0, error: null, autoSend: false });
  const voice = { store, start: jest.fn(async () => {}), cancel: jest.fn(async () => {}) } as unknown as VoiceModel;
  const onDone = jest.fn();
  let r!: ReactTestRenderer;
  act(() => {
    r = create(<VoiceScreen voice={voice} onDone={onDone} />);
  });
  return { store, voice, onDone, r };
}

const texts = (r: ReactTestRenderer) => r.root.findAllByType(Text).map((t) => [t.props.children].flat().join(''));
const button = (r: ReactTestRenderer, label: string) => r.root.findAll((n) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')[0]!;

it('opens while recording, with the time and its buttons; Done, Discard and Start over do their thing', async () => {
  const { store, voice, onDone, r } = setup();
  expect(r.root.findByType(Modal).props.visible).toBe(false);
  act(() => store.set((s) => ({ ...s, phase: 'recording', elapsedMs: 12_400, level: 0.6 })));
  expect(r.root.findByType(Modal).props.visible).toBe(true);
  expect(texts(r)).toEqual(expect.arrayContaining(['Listening…', '0:12', 'Goes in the box when you finish']));
  act(() => button(r, 'Done talking').props.onPress());
  expect(onDone).toHaveBeenCalledTimes(1);
  act(() => button(r, 'Discard recording').props.onPress());
  expect(voice.cancel).toHaveBeenCalledTimes(1);
  await act(async () => button(r, 'Start over').props.onPress());
  expect(voice.cancel).toHaveBeenCalledTimes(2);
  expect(voice.start).toHaveBeenCalledTimes(1);
  act(() => store.set((s) => ({ ...s, elapsedMs: 52_000 })));
  expect(texts(r).some((t) => /0:52 · \d+s left/.test(t))).toBe(true);
  act(() => r.unmount());
});

it('while transcribing it says so and the buttons wait; back does nothing then', () => {
  const { store, voice, r } = setup();
  act(() => store.set((s) => ({ ...s, phase: 'transcribing', autoSend: true })));
  expect(texts(r)).toContain('Writing it down…');
  expect(button(r, 'Done talking').props.disabled).toBe(true);
  expect(button(r, 'Discard recording').props.disabled).toBe(true);
  act(() => r.root.findByType(Modal).props.onRequestClose());
  expect(voice.cancel).not.toHaveBeenCalled();
  act(() => store.set((s) => ({ ...s, phase: 'idle' })));
  expect(r.root.findByType(Modal).props.visible).toBe(false);
  act(() => r.unmount());
});

it("the orb's dots stay in their box, near ones bigger and brighter", () => {
  const dots = shellDots({ count: 200, lobes: 3, bump: 0.14, seed: 0.3, turnMs: 1, breathMs: 1 });
  expect(dots).toHaveLength(200);
  for (const d of dots) {
    expect(d.x).toBeGreaterThan(0);
    expect(d.x).toBeLessThan(200);
    expect(d.y).toBeGreaterThan(0);
    expect(d.y).toBeLessThan(200);
    expect(d.color).toMatch(/^#[0-9a-f]{6}$/);
  }
  const big = dots.reduce((a, b) => (b.r > a.r ? b : a));
  const small = dots.reduce((a, b) => (b.r < a.r ? b : a));
  expect(big.opacity).toBeGreaterThan(small.opacity);
});
