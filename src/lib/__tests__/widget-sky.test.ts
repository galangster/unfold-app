import { planSky, skyFigureFor } from '../sky-figures';
import type { Devotional, DevotionalDay } from '../store';
import { widgetSky } from '../widget-sky';

/** A series of `total` days with these read, the last of them in this month. */
const series = (id: string, total: number, read: number[], month = 11): Devotional => ({
  id,
  title: `Series ${id}`,
  totalDays: total,
  currentDay: 1,
  createdAt: '2026-10-01T08:00:00.000Z',
  days: Array.from({ length: total }, (_, i) => ({
    id: `${id}-${i + 1}`,
    dayNumber: i + 1,
    title: 'A day',
    isRead: read.includes(i + 1),
    readAt: read.includes(i + 1) ? new Date(Date.UTC(2026, month, i + 1)).toISOString() : undefined,
  }) as DevotionalDay),
}) as Devotional;

const all = (total: number) => Array.from({ length: total }, (_, i) => i + 1);

describe('what the widget Your sky draws', () => {
  it('has a star for each day, and says which are read', () => {
    const now = series('now', 14, [1, 2, 4]);
    const sky = widgetSky([now], 'now')!;
    const plan = planSky(skyFigureFor('now', now.createdAt), 14);
    expect(sky.stars).toHaveLength(28);
    expect(sky.stars.slice(0, 2)).toEqual([plan.stars[0].x, plan.stars[0].y]);
    expect(sky.lines).toHaveLength(plan.lines.length * 2);
    expect(sky.kept).toEqual(all(14).map((day) => [1, 2, 4].includes(day)));
  });

  it('does not tell what the picture is before every day is read', () => {
    expect(widgetSky([series('now', 7, all(6))], 'now')).toMatchObject({ name: '', reference: '' });
    const whole = widgetSky([series('now', 7, all(7))], 'now')!;
    const figure = skyFigureFor('now', '2026-10-01T08:00:00.000Z');
    expect(whole).toMatchObject({ name: figure.name, reference: figure.reference, kept: all(7).map(() => true), past: [] });
  });

  it('brings the three pictures finished last, without the one being drawn', () => {
    const done = [1, 2, 3, 4].map((month) => series(`m${month}`, 3, all(3), month));
    const name = (id: string) => skyFigureFor(id, '2026-10-01T08:00:00.000Z').name;
    const names = (current: string) => widgetSky([...done, series('now', 3, [1])], current)!.past.map((picture) => picture.name);
    expect(names('now')).toEqual(['m4', 'm3', 'm2'].map(name));
    expect(names('m4')).toEqual(['m3', 'm2', 'm1'].map(name));
  });

  it('keeps the finished pictures between two series, and is nothing before the first', () => {
    expect(widgetSky([], null)).toBeNull();
    expect(widgetSky([series('done', 3, all(3))], null)).toMatchObject({ stars: [], kept: [], name: '', past: [{ lines: expect.any(Array) }] });
  });
});
