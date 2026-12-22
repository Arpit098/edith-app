// The chat's curtain: its folds flow, and hang still with "Remove animations" on.

import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { MotionContext } from '../../core/theme';
import { CHAT_FOLDS, Curtain } from '../Curtain';

jest.useFakeTimers();

function render(reduceMotion: boolean) {
  let r!: ReactTestRenderer;
  act(() => {
    r = create(
      <MotionContext.Provider value={{ reduceMotion }}>
        <Curtain />
      </MotionContext.Provider>,
    );
  });
  return r;
}

const folds = (r: ReactTestRenderer, id: string) => r.root.findAll((n) => n.props.testID === id && typeof n.type !== 'string');

it('draws every fold, flowing', () => {
  const r = render(false);
  act(() => jest.advanceTimersByTime(4000)); // past every fold's start delay
  expect(folds(r, 'curtain-fold-moving').length).toBeGreaterThanOrEqual(CHAT_FOLDS.length);
  expect(folds(r, 'curtain-fold-still')).toHaveLength(0);
  act(() => r.unmount()); // stops the loops and pending starts
});

it('hangs still with Remove animations on', () => {
  const r = render(true);
  expect(folds(r, 'curtain-fold-moving')).toHaveLength(0);
  expect(folds(r, 'curtain-fold-still').length).toBeGreaterThanOrEqual(CHAT_FOLDS.length);
  act(() => r.unmount());
});
