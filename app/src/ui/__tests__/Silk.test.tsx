// The silk curtain: every layer drawn from the fitted model; its folds flow, and hold still with
// "Remove animations" on.

import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { chat, MotionContext } from '../../core/theme';
import { Silk } from '../Silk';

jest.useFakeTimers();

function render(reduceMotion: boolean) {
  let r!: ReactTestRenderer;
  act(() => {
    r = create(
      <MotionContext.Provider value={{ reduceMotion }}>
        <Silk />
      </MotionContext.Provider>,
    );
  });
  return r;
}

const layers = (r: ReactTestRenderer, id: string) => r.root.findAll((n) => n.props.testID === id && typeof n.type !== 'string');

it('draws the fold with every colour of the model, and three layers that flow', () => {
  const r = render(false);
  act(() => jest.advanceTimersByTime(3000));
  const stops = r.root.findAll((n) => typeof n.props.stopColor === 'string').map((n) => n.props.stopColor);
  for (const [, c] of chat.silk.band.stops) expect(stops).toContain(c);
  expect(stops).toEqual(expect.arrayContaining([chat.silk.wash.c, chat.silk.hot.c]));
  expect(layers(r, 'silk-moving').length).toBeGreaterThanOrEqual(3);
  act(() => r.unmount());
});

it('holds still with Remove animations on', () => {
  const r = render(true);
  expect(layers(r, 'silk-moving')).toHaveLength(0);
  expect(layers(r, 'silk-still').length).toBeGreaterThanOrEqual(3);
  act(() => r.unmount());
});
