import { dayLight } from '../day-light';

describe('dayLight', () => {
  it('crosses the page from left to right through the day', () => {
    expect(dayLight(7).at.x).toBeLessThan(dayLight(13).at.x);
    expect(dayLight(13).at.x).toBeLessThan(dayLight(19).at.x);
  });

  it('stands highest in the middle of the day', () => {
    expect(dayLight(13).at.y).toBeLessThan(dayLight(7).at.y);
    expect(dayLight(13).at.y).toBeLessThan(dayLight(19).at.y);
  });

  it('is faint through the night, on both sides of midnight', () => {
    expect(dayLight(23)).toEqual(dayLight(3));
    expect(dayLight(23).strength).toBeLessThan(dayLight(7).strength);
  });
});
