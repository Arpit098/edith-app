import { rgbaOf } from '../theme';

describe('colour parsing', () => {
  it('parses rgba() and rgb() into 0..1', () => {
    expect(rgbaOf('rgba(255, 0, 51, 0.5)')).toEqual([1, 0, 0.2, 0.5]);
    expect(rgbaOf('rgb(0, 255, 0)')).toEqual([0, 1, 0, 1]);
    expect(rgbaOf('#ff0033')).toEqual([1, 0, 0.2, 1]);
    expect(rgbaOf('#fff')).toEqual([0, 0, 0, 0]); // not a form the tokens use: no colour rather than a wrong one
  });
});
