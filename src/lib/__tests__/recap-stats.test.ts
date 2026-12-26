import { computeRecapData, recapOffer, recapPages, RECAP_PAGE } from '../recap-stats';
import type { CheckIn, Devotional, JournalEntry } from '../store';

const day = (dayNumber: number, isRead: boolean, scriptureReference: string) => ({
  dayNumber,
  isRead,
  scriptureReference,
  readAt: isRead ? `2026-11-0${dayNumber}T20:00:00.000Z` : undefined,
});

const series = (days: ReturnType<typeof day>[]) =>
  ({ id: 'd1', title: 'Waiting', totalDays: 7, createdAt: '2026-11-01T08:00:00.000Z', days }) as unknown as Devotional;

const checkIn = (createdAt: string, mood: number) => ({ id: createdAt, createdAt, mood }) as unknown as CheckIn;

const recap = (over: Partial<Parameters<typeof computeRecapData>[0]> = {}) =>
  computeRecapData({ devotionals: [], journalEntries: [], checkIns: [], ...over });

describe('recapPages', () => {
  it('gives a new reader an opening and a closing, and nothing empty between', () => {
    expect(recapPages(recap())).toEqual([RECAP_PAGE.hook, RECAP_PAGE.closing]);
  });

  it('adds a page only when the reader has something on it', () => {
    const pages = recapPages(recap({
      devotionals: [series([day(1, true, 'Psalm 27:13-14')])],
      journalEntries: [{ id: 'j', content: 'Waiting.', createdAt: '2026-11-01T20:00:00.000Z' } as unknown as JournalEntry],
    }));
    expect(pages).toEqual([RECAP_PAGE.hook, RECAP_PAGE.days, RECAP_PAGE.scripture, RECAP_PAGE.journal, RECAP_PAGE.closing]);
  });

  it('shows every page to a reader with all of it', () => {
    const pages = recapPages(recap({
      devotionals: [series([1, 2, 3].map((n) => day(n, true, `Psalm ${n}`)))],
      journalEntries: [{ id: 'j', content: 'Waiting.', createdAt: '2026-11-01T20:00:00.000Z' } as unknown as JournalEntry],
      checkIns: [checkIn('2026-11-01T20:00:00.000Z', 3)],
    }));
    expect(pages).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });
});

describe('recap scripture', () => {
  it('counts passages from days that were read, not from days still ahead', () => {
    const data = recap({
      devotionals: [series([
        day(1, true, '1 John 4:7-12'),
        day(2, true, '1 John 4:7-12'),
        day(3, true, 'Psalm 27:13–14'),
        day(4, false, 'Romans 8:28'),
      ])],
    });
    expect(data.uniqueScriptures).toBe(2);
    expect(data.bookBreakdown).toEqual([{ book: '1 John', count: 2 }, { book: 'Psalm', count: 1 }]);
  });
});

describe('recap check-ins by month', () => {
  it('keeps December before the January after it, and two Decembers apart', () => {
    const data = recap({
      checkIns: [
        checkIn('2026-01-10T12:00:00.000Z', 4),
        checkIn('2025-12-10T12:00:00.000Z', 2),
        checkIn('2026-12-10T12:00:00.000Z', 5),
      ],
    });
    expect(data.moodByMonth.map((m) => [m.month, m.avg])).toEqual([['December', 2], ['January', 4], ['December', 5]]);
  });
});

describe('the name the recap gives a reader', () => {
  it.each([[5, 'root-grower'], [7, 'faithful'], [14, 'lamplighter'], [30, 'marathoner']])('goes by days read, in a row or not: %i', (count, name) => {
    const readings = series(Array.from({ length: count }, (_, index) => ({
      // One Monday after another.
      ...day(1, true, 'Psalm 27:1'), dayNumber: index + 1, readAt: new Date(2026, 0, 5 + index * 7, 12).toISOString(),
    })));
    expect(recap({ devotionals: [readings] }).spiritualArchetype).toBe(name);
  });
});

describe('recapOffer', () => {
  const read = (count: number) => series([1, 2, 3, 4, 5, 6, 7].map((n) => day(n, n <= count, 'Psalm 27')));

  it('waits for seven days read, across every series', () => {
    expect(recapOffer([])).toBeNull();
    expect(recapOffer([read(6)])).toBeNull();
    expect(recapOffer([read(4), read(3)])).toBe('7 days so far');
  });
});
