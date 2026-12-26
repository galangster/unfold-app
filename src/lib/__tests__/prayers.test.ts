import type { PrayerRequest } from '@/lib/store';
import { entryTexts } from '@/lib/journal-words';
import { parkJournalPages } from '@/lib/kept-journal-pages';
import { gatherPrayers, howAnswered, keepPlaces, nextPrayer, prayerDate } from '@/lib/prayers';

const prayer = (id: string, createdAt: string, answeredAt?: string): PrayerRequest => ({ id, text: `For ${id}`, createdAt, isAnswered: Boolean(answeredAt), answeredAt });
const page = (id: string, dayNumber: number, prayerRequests?: PrayerRequest[]) => ({ id, devotionalId: 's', dayNumber, prayerRequests });

describe('gathering every prayer', () => {
  it('has what waits first, the newest on top, and then the latest answers', () => {
    const all = gatherPrayers([
      page('a', 1, [prayer('old', '2026-12-01'), prayer('early', '2026-12-01', '2026-12-05')]),
      page('b', 2),
      page('c', 3, [prayer('new', '2026-12-20'), prayer('late', '2026-12-02', '2026-12-19')]),
    ]);
    expect(all.map(({ id }) => id)).toEqual(['new', 'old', 'late', 'early']);
    expect(all[0]).toMatchObject({ key: 's/3/new', entryId: 'c', devotionalId: 's', dayNumber: 3 });
  });

  it('leaves out blank ones, and keeps one whose dates are damaged', () => {
    const all = gatherPrayers([page('a', 1, [{ ...prayer('blank', '2026-12-01'), text: '  ' }, prayer('odd', 'yesterday'), prayer('fine', '2026-12-01')])]);
    expect(all.map(({ id }) => id)).toEqual(['fine', 'odd']);
  });
});

it('says how a prayer was answered only while it is answered', () => {
  expect(howAnswered({ isAnswered: true, how: ' He called. ' })).toBe('He called.');
  expect(howAnswered({ isAnswered: false, how: 'He called.' })).toBe('');
  expect(howAnswered({ isAnswered: true })).toBe('');
});

describe('places on the wall', () => {
  const places = ['a', 'b', 'c'];
  it('stay as they are when an answer changes the order', () => {
    expect(keepPlaces(places, ['b', 'c', 'a'])).toBe(places);
  });
  it('take in a new one first, and one lit here at the end', () => {
    expect(keepPlaces(places, ['x', 'a', 'b', 'c'])).toEqual(['x', 'a', 'b', 'c']);
    expect(keepPlaces(places, ['x', 'y', 'a', 'b', 'c'], 'x')).toEqual(['y', 'a', 'b', 'c', 'x']);
  });
  it('close up when one is gone', () => {
    expect(keepPlaces(places, ['a', 'c'])).toEqual(['a', 'c']);
  });
});

it('goes round the ones that wait', () => {
  const wall = [{ key: 'a', isAnswered: false }, { key: 'b', isAnswered: true }, { key: 'c', isAnswered: false }];
  expect(nextPrayer(wall, 'a')?.key).toBe('c');
  expect(nextPrayer(wall, 'c')?.key).toBe('a');
  expect(nextPrayer(wall, 'b')?.key).toBe('c');
  expect(nextPrayer(wall.slice(0, 2), 'a')).toBeNull();
});

it('names a day the way it is said', () => {
  const now = new Date(2026, 11, 25, 9);
  expect(prayerDate(new Date(2026, 11, 25, 1).toISOString(), now)).toBe('today');
  expect(prayerDate(new Date(2026, 11, 2).toISOString(), now)).toBe('Dec 2');
  expect(prayerDate(new Date(2025, 11, 2).toISOString(), now)).toBe('Dec 2, 2025');
  expect(prayerDate(undefined, now)).toBe('');
});

it('goes wherever the words of its page go: search and the kept page', () => {
  // Also a line put out of sight by "Not answered after all".
  const answered = { ...prayer('ana', '2026-12-01'), how: 'She slept.' };
  const entry = { ...page('a', 1, [answered]), content: '', createdAt: '2026-12-01', updatedAt: '2026-12-01' };
  expect(entryTexts(entry)).toContain('She slept.');
  expect(parkJournalPages([], [entry], [], '2026-12-06')[0].note.content).toContain('She slept.');
});
