import { SKY_FIGURES, skyFigureFor } from '../sky-figures';
import type { Devotional, DevotionalDay } from '../store';
import { picturesLine, yourSky } from '../your-sky';

const series = (id: string, total: number, readOn: (string | null)[]): Devotional => ({
  id,
  title: `Series ${id}`,
  totalDays: total,
  currentDay: 1,
  createdAt: '2026-12-01T08:00:00.000Z',
  days: readOn.map((readAt, i) => ({ id: `${id}-${i + 1}`, dayNumber: i + 1, title: 'A day', isRead: readAt !== null, readAt: readAt ?? undefined }) as DevotionalDay),
}) as Devotional;

const early = series('early', 2, ['2026-12-02T08:00:00.000Z', '2026-12-03T08:00:00.000Z']);
const late = series('late', 1, ['2026-12-10T08:00:00.000Z']);
const skipped = series('skipped', 3, ['2026-12-12T08:00:00.000Z', null, '2026-12-14T08:00:00.000Z']);

describe('what the reader’s days have drawn', () => {
  it('keeps every finished series, the last finished first, and the one being drawn apart', () => {
    const sky = yourSky([early, skipped, late], 'skipped');
    expect(sky.drawn.map((picture) => picture.series.id)).toEqual(['late', 'early']);
    expect(sky.drawn[0].figure).toBe(skyFigureFor('late', late.createdAt));
    expect(sky.drawing).toMatchObject({ kept: [true, false, true], read: 2 });
  });

  it('has nothing being drawn once the current series is finished', () => {
    expect(yourSky([late], 'late')).toMatchObject({ drawing: null, drawn: [{ series: late }] });
  });

  it('counts a picture that two series drew once', () => {
    const { key } = skyFigureFor('early', early.createdAt);
    const twin = Array.from({ length: 200 }, (_, i) => `twin-${i}`).find((id) => skyFigureFor(id, early.createdAt).key === key)!;
    expect(yourSky([early, { ...early, id: twin }], null)).toMatchObject({ drawn: { length: 2 }, different: 1 });
  });

  it('counts the pictures against all there are', () => {
    expect(picturesLine(3)).toBe(`3 of ${SKY_FIGURES.length} pictures from scripture`);
    expect(picturesLine(SKY_FIGURES.length)).toBe(`All ${SKY_FIGURES.length} pictures are in your sky`);
  });
});
