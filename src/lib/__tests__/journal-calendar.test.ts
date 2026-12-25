import { addMonths, dayKey, dayToOpen, earlierYears, firstWrittenMonth, monthWeeks, writtenCalendar } from '../journal-calendar';
import type { JournalEntry, Note } from '../store';

const NOW = new Date(2026, 11, 25, 9);
const on = (year: number, month: number, day: number, hour = 9) => new Date(year, month - 1, day, hour).toISOString();
const entry = (id: string, createdAt: string, updatedAt = createdAt, content = 'Synthetic words.') => (
  { id, devotionalId: 'series', dayNumber: 1, content, createdAt, updatedAt }) as JournalEntry;
const note = (id: string, createdAt: string, content = '<p>A note.</p>') => (
  { id, title: '', content, createdAt, updatedAt: on(2026, 12, 24) }) as Note;
const ids = (pages: ReturnType<ReturnType<typeof writtenCalendar>['get']>) => (
  pages?.map((page) => (page.kind === 'entry' ? page.entry.id : page.note.id)));

describe('the calendar of what was written', () => {
  it('puts pages and notes on the day they were begun, the latest first', () => {
    const calendar = writtenCalendar([entry('morning', on(2026, 12, 3, 7))], [note('evening', on(2026, 12, 3, 21))]);
    expect(ids(calendar.get('2026-12-03'))).toEqual(['evening', 'morning']);
    // A note filed on the 24th was not written then.
    expect([...calendar.keys()]).toEqual(['2026-12-03']);
  });

  it('shows a page on the later day the reader came back to it too, once a day', () => {
    const calendar = writtenCalendar([entry('back', on(2026, 11, 2), on(2026, 12, 3)), entry('same', on(2026, 12, 4, 8), on(2026, 12, 4, 20))], []);
    expect(ids(calendar.get('2026-11-02'))).toEqual(['back']);
    expect(ids(calendar.get('2026-12-03'))).toEqual(['back']);
    expect(ids(calendar.get('2026-12-04'))).toEqual(['same']);
  });

  it('leaves out blank pages and dates it cannot read', () => {
    expect(writtenCalendar([entry('blank', on(2026, 12, 3), undefined, ' '), entry('odd', 'not a date')], [note('empty', on(2026, 12, 3), '<p></p>')]).size).toBe(0);
  });

  it('keeps a page written just before midnight on its own day', () => {
    expect([...writtenCalendar([entry('late', new Date(2026, 11, 3, 23, 59).toISOString())], []).keys()]).toEqual(['2026-12-03']);
  });
});

describe('a month', () => {
  it.each([
    ['starts on a Tuesday', new Date(2026, 11, 1), 5, 2, 31],
    ['fits four weeks exactly', new Date(2026, 1, 1), 4, 0, 28],
    ['takes six weeks', new Date(2026, 7, 1), 6, 6, 31],
    ['has a leap day', new Date(2028, 1, 1), 5, 2, 29],
  ])('%s', (_, month, rows, lead, days) => {
    const weeks = monthWeeks(month);
    expect(weeks).toHaveLength(rows);
    expect(weeks.every((week) => week.length === 7)).toBe(true);
    expect(weeks[0].findIndex(Boolean)).toBe(lead);
    expect(weeks.flat().filter(Boolean)).toHaveLength(days);
    for (const week of weeks) week.forEach((date, weekday) => date && expect(date.getDay()).toBe(weekday));
  });

  it('turns over the year', () => {
    expect(dayKey(addMonths(new Date(2026, 11, 1), 1))).toBe('2027-01-01');
    expect(dayKey(addMonths(new Date(2026, 0, 1), -1))).toBe('2025-12-01');
  });

  it('goes back to the oldest page, and opens on today or the last day written', () => {
    const calendar = writtenCalendar([entry('a', on(2025, 3, 2)), entry('b', on(2025, 3, 19))], []);
    expect(dayKey(firstWrittenMonth(calendar, NOW))).toBe('2025-03-01');
    expect(dayKey(firstWrittenMonth(new Map(), NOW))).toBe('2026-12-01');
    expect(dayToOpen(calendar, new Date(2026, 11, 1), NOW)).toBe(NOW);
    expect(dayKey(dayToOpen(calendar, new Date(2025, 2, 1), NOW)!)).toBe('2025-03-19');
    expect(dayToOpen(calendar, new Date(2025, 5, 1), NOW)).toBeNull();
  });
});

it('finds the same day in earlier years only, the latest first', () => {
  const calendar = writtenCalendar(
    [entry('y24', on(2024, 12, 25)), entry('y25', on(2025, 12, 25)), entry('other', on(2025, 11, 25)), entry('today', on(2026, 12, 25))], []);
  expect(earlierYears(calendar, NOW).map(({ date, pages }) => [date.getFullYear(), ids(pages)])).toEqual([[2025, ['y25']], [2024, ['y24']]]);
  expect(earlierYears(calendar, new Date(2024, 11, 25))).toEqual([]);
});
