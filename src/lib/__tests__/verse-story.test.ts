import type { Devotional, DevotionalDay, JournalEntry, Note } from '../store';
import { storyLine, storyOfChapter, storyOfVerses, todaysReading, whenOf } from '../verse-story';

const NOW = new Date(2026, 5, 20, 9);
const at = (year: number, month: number, day: number) => new Date(year, month - 1, day, 8).toISOString();

const day = (dayNumber: number, scriptureReference: string, more: Partial<DevotionalDay> = {}) =>
  ({ id: `d${dayNumber}`, dayNumber, title: `Day ${dayNumber}`, scriptureReference, isRead: false, isRevealed: true, ...more }) as DevotionalDay;
const series = (id: string, days: DevotionalDay[], currentDay = 1) =>
  ({ id, title: `Series ${id}`, days, currentDay, totalDays: 7 }) as Devotional;
const entry = (devotionalId: string, dayNumber: number, content: string) => ({ id: `e${dayNumber}`, devotionalId, dayNumber, content }) as JournalEntry;
const note = (id: string, title: string, content: string, verse?: number, verseEnd?: number) =>
  ({ id, title, content, createdAt: at(2026, 4, 2), scriptureRefs: [{ reference: '', bookId: 25, chapter: 3, verse, verseEnd }] }) as Note;

const kept = {
  devotionals: [
    series('now', [day(1, 'Lamentations 3:26', { isRead: true, readAt: at(2026, 6, 19) }), day(2, 'Lamentations 3:22–23'), day(3, 'Lamentations 3:40', { isRevealed: false })], 2),
    series('old', [day(5, 'Lamentations 3:21-24', { isRead: true, readAt: at(2025, 6, 1) }), day(6, 'Lamentations 3:30')]),
  ],
  currentDevotionalId: 'now',
  journalEntries: [entry('old', 5, ' He asked me to leave the light on. ')],
  notes: [note('n1', '', '<p>The middle of the poem</p><p>More</p>', 21, 23), note('n2', 'Whole chapter', '')],
};
const story = (locked = false, more: Partial<typeof kept> = {}) => storyOfChapter({ ...kept, ...more }, 25, 3, { locked, now: NOW });
const on = (...verses: number[]) => new Set(verses);

describe('storyOfChapter', () => {
  it('puts the reading of today first, then the series being read, then the newest', () => {
    expect(story().map(({ key }) => key)).toEqual(['now:2:22', 'now:1:26', 'n1:21', 'old:5:21']);
    expect(todaysReading(story())).toMatchObject({ dayNumber: 2, from: 22, to: 23 });
  });

  it('says nothing about a day still to come', () => {
    const days = [day(1, 'Lamentations 3:26'), day(2, 'Lamentations 3:22', { isRevealed: false })];
    expect(story(false, { devotionals: [series('now', days)], notes: [] }).map(({ key }) => key)).toEqual(['now:1:26']);
    // An unread day of a series that was put away was never read.
    expect(story().some(({ key }) => key === 'old:6:30')).toBe(false);
  });

  it('has the first day, which opens without a reveal', () => {
    const days = [day(1, 'Lamentations 3:26', { isRevealed: undefined }), day(2, 'Lamentations 3:22', { isRevealed: undefined })];
    expect(story(false, { devotionals: [series('now', days)], notes: [] })).toMatchObject([{ key: 'now:1:26', today: true }]);
  });

  it('lets the last day of a finished series go once it is over', () => {
    const days = [day(1, 'Lamentations 3:26', { isRead: true, readAt: at(2026, 6, 2) })];
    const parts = story(false, { devotionals: [{ ...series('now', days), totalDays: 1 }], notes: [] });
    expect(todaysReading(parts)).toBeUndefined();
    expect(storyLine(parts, NOW)).toBe('In your reading, day 1');
  });

  it('counts an answer to the questions of the day as their words', () => {
    const answered = { ...entry('now', 1, ''), questionResponses: [{ questionId: 'q', response: 'My father’s.' }] } as never;
    expect(story(false, { journalEntries: [answered] }).find(({ key }) => key === 'now:1:26')).toMatchObject({ words: 'My father’s.' });
  });

  it('keeps today’s reading today after it is read, until the next morning', () => {
    const days = [day(1, 'Lamentations 3:26', { isRead: true, readAt: NOW.toISOString() }), day(2, 'Lamentations 3:22')];
    expect(todaysReading(story(false, { devotionals: [series('now', days, 2)] }))).toMatchObject({ dayNumber: 1 });
  });

  it('holds none of the reader’s words while the journal is locked', () => {
    const parts = story(true);
    expect(parts.every(({ kind }) => kind === 'reading')).toBe(true);
    expect(JSON.stringify(parts)).not.toMatch(/light on|poem/);
  });

  it('names a note without a title by its first words', () => {
    expect(story().find(({ kind }) => kind === 'note')).toMatchObject({ title: 'The middle of the poem' });
  });

  it('follows a passage over the end of a chapter', () => {
    const devotionals = [series('now', [day(1, 'Lamentations 3:60-4:2')])];
    expect(story(false, { devotionals, notes: [] })).toMatchObject([{ from: 60, to: Infinity }]);
  });
});

describe('storyOfVerses', () => {
  it('finds what touches any of the verses', () => {
    expect(storyOfVerses(story(), on(24)).map(({ key }) => key)).toEqual(['old:5:21']);
    expect(storyOfVerses(story(), on(1, 26)).map(({ key }) => key)).toEqual(['now:1:26']);
    expect(storyOfVerses(story(), on(50))).toEqual([]);
  });

  it('tells a reading about two of them once', () => {
    const devotionals = [series('now', [day(1, 'Lamentations 3:22, 25')])];
    expect(storyOfVerses(story(false, { devotionals, notes: [] }), on(22, 25))).toHaveLength(1);
  });
});

describe('storyLine', () => {
  const line = (verses: number[], locked = false) => storyLine(storyOfVerses(story(locked), on(...verses)), NOW);

  it('says the strongest two things', () => {
    expect(line([22])).toBe('Today’s reading · you wrote here in June 2025');
    expect(line([26])).toBe('In your reading, day 1');
    expect(line([24])).toBe('You wrote here in June 2025');
    expect(line([24], true)).toBe('You read this in June 2025');
    expect(line([50])).toBeNull();
  });

  it('names a note where there is nothing else', () => {
    expect(storyLine(story(false, { devotionals: [] }), NOW)).toBe('In your notes, The middle of the poem');
  });

  it('leaves the time out where nobody knows it', () => {
    const devotionals = [series('old', [day(5, 'Lamentations 3:21', { isRead: true })])];
    expect(storyLine(story(false, { devotionals, notes: [] }), NOW)).toBe('You wrote here');
    expect(storyLine(story(true, { devotionals }), NOW)).toBe('You read this');
  });
});

it('says when, as a person would', () => {
  expect(whenOf(NOW.getTime(), NOW)).toBe('today');
  expect(whenOf(Date.parse(at(2026, 2, 3)), NOW)).toBe('in February');
  expect(whenOf(0, NOW)).toBeNull();
});
