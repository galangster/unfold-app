import { librarySeries, librarySkyGeometry } from '../library-sky';
import { skyFigureFor } from '../sky-figures';
import type { Devotional, DevotionalDay } from '../store';

const series = (read: (number | string)[], total = 3) => ({
  id: 's1', title: 'One', totalDays: total, currentDay: 1, createdAt: '2026-12-01T08:00:00.000Z',
  days: Array.from({ length: total }, (_, at) => ({ dayNumber: at + 1, title: 'A day', isRead: read.includes(at + 1), readAt: '2026-12-03T08:00:00.000Z' }) as DevotionalDay),
}) as Devotional;

describe('a series in the library', () => {
  it('keeps what it draws to itself until the last day is read', () => {
    const { name } = skyFigureFor('s1', '2026-12-01T08:00:00.000Z');
    expect(librarySeries(series([1, 3]), 's1')).toMatchObject({ kept: [true, false, true], drew: null, current: true, state: 'Reading now · 2 of 3 days' });
    const whole = librarySeries(series([1, 2, 3]), 's1');
    expect(whole).toMatchObject({ complete: true, current: false });
    expect(whole.drew!.toLowerCase()).toBe(name.toLowerCase());
    expect(whole.state).toMatch(/^Finished/);
  });

  it('tells a series that waits from the one being read', () => {
    expect(librarySeries(series([1]), 'other').state).toBe('Paused · 1 of 3 days');
    expect(librarySeries(series([], 1), null).state).toBe('Paused · 0 of 1 day');
  });
});

describe('the library’s sky', () => {
  it.each([[320, 480], [390, 760], [932, 380], [1366, 980]])('holds its pictures and their names on a page %d wide with %d to stand in', (width, room) => {
    const { height, picture, reach, spot } = librarySkyGeometry(width, room);
    for (let at = 0; at < 12; at += 1) {
      const { x, y } = spot(at);
      expect(x + picture).toBeLessThanOrEqual(reach(at + 1));
      // The picture and two lines of its name.
      expect(y + picture * 0.7 + 40).toBeLessThanOrEqual(height);
    }
    expect(reach(0)).toBe(width);
  });

  it('never lays one picture over another in the same row', () => {
    const { picture, spot } = librarySkyGeometry(390, 760);
    for (let at = 0; at < 12; at += 1) expect(spot(at + 2).x - spot(at).x).toBeGreaterThanOrEqual(picture);
  });
});
