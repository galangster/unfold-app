import { isFromToday, lastSevenDays, partOfDay, pickLookBack, writtenPages } from '../journal-days';
import { pageTitle } from '../journal-pages';
import { entryTexts, entryWords, openingWords } from '../journal-words';
import type { JournalEntry, Note } from '../store';

const NOW = new Date(2026, 11, 23, 20, 12);
const at = (days: number, hour = 9) => new Date(2026, 11, 23 + days, hour).toISOString();
const entry = (id: string, createdAt: string, extra: Partial<JournalEntry> = {}): JournalEntry => ({
  id, devotionalId: 'series', dayNumber: 1, content: 'A synthetic page that is long enough.', createdAt, updatedAt: createdAt, ...extra,
});
const note = (id: string, createdAt: string, content = '<p>A note.</p>') => ({ id, title: '', content, createdAt, updatedAt: createdAt }) as Note;

describe('the words of an entry', () => {
  it('are heard in a list only as far as their opening', () => {
    expect(openingWords('A short page.')).toBe('A short page.');
    expect(openingWords('word '.repeat(100))).toMatch(/^(word )+word…$/);
    expect(openingWords('word '.repeat(100)).length).toBeLessThan(250);
  });

  it('come from wherever the reader wrote them', () => {
    const blank = { scripture: '', observation: '', application: '', prayer: '' };
    expect(entryWords(entry('a', at(0), { content: ' \n ', soapResponses: { ...blank, prayer: 'Keep her safe.' } }))).toBe('Keep her safe.');
    expect(entryWords(entry('a', at(0), { content: '', questionResponses: [{ question: 'Q', response: '' }, { question: 'Q', response: 'Yes.' }] }))).toBe('Yes.');
    expect(entryTexts(entry('a', at(0), { content: 'One', prayerRequests: [{ id: 'p', text: 'Two', isAnswered: false, createdAt: at(0) }] }))).toEqual(['One', 'Two']);
    expect(entryWords(entry('a', at(0), { content: '' }))).toBe('');
    expect(entryWords(entry('a', at(0), { content: '<3 so grateful :>' }))).toBe('<3 so grateful :>');
  });
});

describe('the last seven days', () => {
  it('ends today and lights the days that hold writing', () => {
    const days = lastSevenDays(
      [entry('today', at(0, 0)), entry('blank', at(-1), { content: '' }), entry('sixth', at(-6, 23)), entry('older', at(-7, 23))],
      [note('n', at(-2)), note('empty', at(-3), '<p></p>'), note('also-today', at(0))],
      NOW,
    );
    expect(days.map(({ initial }) => initial).join('')).toBe('TFSSMTW');
    expect(days.map(({ entryId, noteId }) => entryId ?? noteId ?? null)).toEqual(['sixth', null, null, null, 'n', null, 'today']);
    expect(days.filter(({ isToday }) => isToday).map(({ weekday }) => weekday)).toEqual(['Wednesday']);
  });

  it('lights today for a page the reader came back to', () => {
    const page = entry('back', at(-20), { updatedAt: at(0) });
    expect(lastSevenDays([page], [], NOW)[6].entryId).toBe('back');
    expect(lastSevenDays([page, entry('own', at(0))], [], NOW)[6].entryId).toBe('own');
    expect([isFromToday(page, NOW), isFromToday(entry('old', at(-1)), NOW)]).toEqual([true, false]);
  });

  it('leaves out a day the phone has not reached and a date it cannot read', () => {
    const days = lastSevenDays([entry('ahead', at(1)), entry('odd', 'not a date')], [], NOW);
    expect(days.every(({ entryId }) => !entryId)).toBe(true);
  });
});

const idOf = (page: ReturnType<typeof pickLookBack>) => (page?.kind === 'entry' ? page.entry.id : page?.note.id);

describe('the older page', () => {
  it('prefers this day in an earlier year, then in an earlier month', () => {
    const month = entry('month', new Date(2026, 9, 23, 8).toISOString());
    const year = entry('year', new Date(2024, 11, 23, 8).toISOString());
    const other = entry('other', at(-20));
    expect(pickLookBack([other, month, year], [], NOW)).toMatchObject({ entry: { id: 'year' }, when: 'Two years ago' });
    expect(pickLookBack([other, month], [], NOW)).toMatchObject({ entry: { id: 'month' }, when: 'Two months ago' });
    expect(pickLookBack([other], [], NOW)).toMatchObject({ entry: { id: 'other' }, when: 'Two weeks ago' });
  });

  it('stays the same all day and moves on the next', () => {
    const pages = [entry('a', at(-12)), entry('b', at(-15)), entry('c', at(-18))];
    const pick = (now: Date) => idOf(pickLookBack(pages, [], now));
    expect(pick(new Date(2026, 11, 23, 0, 1))).toBe(pick(new Date(2026, 11, 23, 23, 59)));
    expect(new Set([24, 25, 26].map((date) => pick(new Date(2026, 11, date)))).size).toBe(3);
  });

  it('is never a note of invisible characters', () => {
    expect(pickLookBack([], [note('n', at(-30), '<p>\u200b&zwnj;\u00ad</p>')], NOW)).toBeNull();
    expect(writtenPages([], [{ ...note('n', at(-30), ''), title: '\u200b' }])).toEqual([]);
    expect(pickLookBack([], [{ ...note('n', at(-30), '<p>\u200b</p>'), title: 'A sermon worth coming back to' }], NOW)?.words).toBe('A sermon worth coming back to');
  });

  it('can be a note, known by its words or its name', () => {
    const long = '<h1>Harvest</h1><ul><li><p>What the wheat field taught me today.</p></li></ul>';
    const page = pickLookBack([entry('month', at(-61))], [note('year', new Date(2025, 11, 23, 8).toISOString(), long)], NOW);
    expect(page).toMatchObject({ kind: 'note', note: { id: 'year' }, when: 'A year ago' });
    expect(page?.words).toBe('Harvest What the wheat field taught me today.');
    const named = { ...note('named', at(-30), ''), title: 'A sermon worth coming back to' };
    const look = pickLookBack([], [named], NOW);
    expect(look?.words).toBe('A sermon worth coming back to');
    expect(look && pageTitle(look, [])).toBeUndefined();
    const both = pickLookBack([], [{ ...named, content: '<p>What the wheat field taught me today.</p>' }], NOW);
    expect(both && pageTitle(both, [])).toBe('A sermon worth coming back to');
  });

  it('leaves out the last week, and pages with next to nothing on them', () => {
    expect(pickLookBack([entry('recent', at(-6)), entry('short', at(-30), { content: 'Amen.' }), entry('odd', 'not a date')], [], NOW)).toBeNull();
  });
});

it('names the part of the day', () => {
  expect([1, 9, 13, 18, 22].map((hour) => partOfDay(new Date(2026, 11, 23, hour)))).toEqual([
    'Tuesday night', 'Wednesday morning', 'Wednesday afternoon', 'Wednesday evening', 'Wednesday night',
  ]);
});
