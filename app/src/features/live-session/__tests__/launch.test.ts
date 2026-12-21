import { createStore } from '../../../core/store';
import { createLaunch, launchAction, MAX_PREFILL } from '../launch';
import type { VoiceModel, VoicePhase, VoiceState } from '../voice';

function setup(voice: Partial<VoiceState> = {}) {
  const store = createStore<VoiceState>({ available: true, phase: 'idle', elapsedMs: 0, level: 0, error: null, autoSend: false, ...voice });
  const start = jest.fn(async () => {});
  const v = { store, start } as unknown as VoiceModel;
  const menu = createStore(false);
  const focus = createStore(false);
  const prefill = createStore<string | null>(null);
  return { launch: createLaunch({ voice: v, menu, focus, prefill }), start, menu, focus, prefill, store };
}

describe('launchAction', () => {
  it('knows the EDITH bar’s three actions and nothing else', () => {
    expect(['type', 'listen', 'attach', 'Type', 'updates', ''].map(launchAction)).toEqual(['type', 'listen', 'attach', null, null, null]);
  });
});

describe('createLaunch', () => {
  it('type with text (a tool on Home): the words go to the box, any link may carry them, capped; other actions ignore it', () => {
    const t = setup();
    t.launch('type', false, 'Remind me to ');
    expect(t.prefill.get()).toBe('Remind me to ');
    expect(t.focus.get()).toBe(true);
    t.prefill.set(null);
    t.launch('type', false, 'x'.repeat(MAX_PREFILL + 50));
    expect(t.prefill.get()).toHaveLength(MAX_PREFILL);
    t.prefill.set(null);
    t.launch('listen', true, 'nope');
    t.launch('type', false, '');
    expect(t.prefill.get()).toBeNull();
  });

  it('type: asks the composer for the box (keyboard up), with the menu closed', () => {
    const t = setup();
    t.menu.set(true);
    t.launch('type', true);
    expect(t.focus.get()).toBe(true);
    expect(t.menu.get()).toBe(false);
    expect(t.start).not.toHaveBeenCalled();
  });

  it('listen: starts push-to-talk at once', () => {
    const t = setup();
    t.launch('listen', true);
    expect(t.start).toHaveBeenCalledTimes(1);
    expect(t.focus.get()).toBe(false);
  });

  it('listen without a microphone (web, tests) falls back to typing', () => {
    const t = setup({ available: false });
    t.launch('listen', true);
    expect(t.start).not.toHaveBeenCalled();
    expect(t.focus.get()).toBe(true);
  });

  it('attach: opens the composer menu (Camera, Gallery…)', () => {
    const t = setup();
    t.launch('attach', true);
    expect(t.menu.get()).toBe(true);
    expect(t.focus.get()).toBe(false);
  });

  it('leaves a recording (or a transcription) alone', () => {
    for (const phase of ['starting', 'recording', 'transcribing'] as VoicePhase[]) {
      const t = setup({ phase });
      t.launch('listen', true);
      t.launch('type', true);
      t.launch('attach', true);
      expect(t.start).not.toHaveBeenCalled();
      expect(t.focus.get()).toBe(false);
      expect(t.menu.get()).toBe(false);
    }
  });

  it('ignores actions it doesn’t know', () => {
    const t = setup();
    t.launch('approve', true);
    expect(t.start).not.toHaveBeenCalled();
    expect(t.focus.get()).toBe(false);
    expect(t.menu.get()).toBe(false);
  });

  it('runs listen and attach only for the widget’s own links (with this install’s key); others just open the chat', () => {
    const t = setup();
    t.launch('listen', false); // e.g. a web page opening edith://live/listen
    t.launch('attach', false);
    expect(t.start).not.toHaveBeenCalled();
    expect(t.menu.get()).toBe(false);
    expect(t.focus.get()).toBe(false); // the mic stays ready, not recording; nothing else happens
    t.launch('type', false); // harmless: just the keyboard
    expect(t.focus.get()).toBe(true);
    t.launch('listen', true);
    expect(t.start).toHaveBeenCalledTimes(1);
  });
});
