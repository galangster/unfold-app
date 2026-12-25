import { doorReader } from '../reader';

type Kept = Parameters<typeof doorReader>[0];

it('reads the newest first, only the lately said, and only marks in the Psalms', () => {
  const series = (id: string, createdAt: string, more: object) => ({ id, title: id, createdAt, totalDays: 7, currentDay: 7, days: [], ...more });
  const reader = doorReader({
    devotionals: [series('old', '2026-01-01T00:00:00Z', { themeCategory: 'rest' }), series('new', '2026-05-01T00:00:00Z', { devotionalType: 'book_study', studySubject: 'Ruth' })],
    currentDevotionalId: null,
    checkIns: Array.from({ length: 20 }, (_, at) => ({ mood: at < 6 ? 1 : 7, createdAt: new Date(Date.UTC(2026, 4, 1 + at)).toISOString() })),
    bibleHighlights: [
      { bookId: 19, chapter: 23, verseStart: 1, verseEnd: 6, color: 'gold' }, { bookId: 19, chapter: 23, verseStart: 6, verseEnd: 6, color: 'gold' },
      { bookId: 19, chapter: 24, verseStart: 1, verseEnd: 1, color: null }, { bookId: 43, chapter: 3, verseStart: 16, verseEnd: 16, color: 'gold' },
    ],
  } as unknown as Kept, 'every');
  expect(reader.series).toEqual([{ title: 'new', theme: undefined, type: 'book_study', subject: 'Ruth' }, { title: 'old', theme: 'rest', type: undefined, subject: undefined }]);
  expect(reader.moods).toEqual(Array(14).fill(7));
  expect(reader.psalms).toBe(6);
  expect(reader.next).toBeNull();
});

it('names the series that the next pick came with, not the newest one', () => {
  const days = [{ dayNumber: 3, nextPick: { theme: 'justice' } }];
  const reader = doorReader({
    devotionals: [
      { id: 'first', title: 'First days', createdAt: '2026-01-01T00:00:00Z', totalDays: 3, currentDay: 3, days, seriesArc: { seriesKind: 'first_days' } },
      { id: 'later', title: 'Paused', createdAt: '2026-02-01T00:00:00Z', totalDays: 7, currentDay: 1, days: [] },
    ],
    currentDevotionalId: 'first', checkIns: [], bibleHighlights: [],
  } as unknown as Kept, 'every');
  expect(reader.next).toEqual({ theme: 'justice', after: 'First days' });
});

it.each([['every', false], ['two', false], ['none', true]] as const)('knows who left the church year (%s)', (keep, leaves) => {
  const nothing = { devotionals: [], currentDevotionalId: null, checkIns: [], bibleHighlights: [] } as unknown as Kept;
  expect(doorReader(nothing, keep).leavesYear).toBe(leaves);
});

it('takes only what they said about how they were', () => {
  const at = '2026-05-01T00:00:00Z';
  const reader = doorReader({
    devotionals: [], currentDevotionalId: null, bibleHighlights: [],
    checkIns: [
      { mood: 7, moodLabel: 'Grateful', createdAt: at }, { mood: 3, moodLabel: 'completed', timeOfDay: 'evening', createdAt: at },
      { mood: 2, moodLabel: 'No', chipAnswer: 'day1-pulse:not-for-me', createdAt: at },
    ],
  } as unknown as Kept, 'every');
  expect(reader.moods).toEqual([7]);
});
