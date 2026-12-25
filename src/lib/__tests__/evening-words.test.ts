jest.mock('@/lib/bible-api', () => ({ fetchVerse: jest.fn(), fetchVerseLocal: jest.fn() }));
jest.mock('@/lib/examen-service', () => ({ generateExamen: jest.fn(), savedExamen: jest.fn() }));

/* eslint-disable import/first -- imports must run after the module mocks are registered. */
import { fetchVerse, fetchVerseLocal } from '@/lib/bible-api';
import { eveningVerse, eveningWords, openPrayerOf } from '@/lib/evening-words';
import { generateExamen, savedExamen } from '@/lib/examen-service';
/* eslint-enable import/first */

const NOW = new Date(2026, 9, 16, 21, 0);
const input = { todayTheme: 'Rest', todayScripture: 'Psalm 23:1', currentSituation: '' };
const mine = 'Dad, before the call';
const context = { devotionalId: 'dev', dayNumber: 3 };
const prayer = (tag: string) => ({
  movements: [0, 1, 2, 3, 4].map((index) => ({ title: `${tag} ${index}`, prayer: `words ${index}` })), totalWordCount: 10, closingLine: 'Amen.',
});
const written = generateExamen as jest.Mock;
const saved = savedExamen as jest.Mock;
beforeEach(() => { jest.resetAllMocks(); jest.useFakeTimers(); });
afterEach(() => jest.useRealTimers());

describe('the five', () => {
  it('are the day’s own, with the reader’s prayer under the fourth, which a Psalm answers and nobody is sent', async () => {
    written.mockResolvedValue(prayer('today'));
    const { lights } = await eveningWords(input, context, NOW, mine);
    expect(lights.map(({ label }) => label)).toEqual(['today 0', 'today 1', 'today 2', 'Dad, before the call', 'today 4']);
    expect(lights[3]).toMatchObject({ own: true, title: 'Psalm 55:22' });
    expect(JSON.stringify(written.mock.calls)).not.toContain(mine);
    expect((await eveningWords(input, context, NOW)).lights[3]).toMatchObject({ label: 'today 3', words: 'words 3' });
  });

  it('come from the phone when nothing new can be written', async () => {
    written.mockRejectedValue(new Error('no signal'));
    saved.mockReturnValue(prayer('saved'));
    expect((await eveningWords(input, context, NOW)).lights[0].label).toBe('saved 0');
    expect(saved).toHaveBeenCalledWith(context, NOW);
  });

  it('come from the Psalms after 14 seconds without either', async () => {
    written.mockReturnValue(new Promise(() => {}));
    saved.mockReturnValue(null);
    const asked = eveningWords(input, context, NOW, mine);
    let given = false;
    void asked.then(() => { given = true; });
    await jest.advanceTimersByTimeAsync(13_500);
    expect(given).toBe(false);
    await jest.advanceTimersByTimeAsync(1000);
    const { lights } = await asked;
    expect(lights.map(({ title }) => title)).toEqual(['Psalm 103:2', 'Psalm 139:7', 'Psalm 34:18', 'Psalm 55:22', 'Psalm 30:5']);
    expect(lights[3].label).toBe('Dad, before the call');
  });
});

describe('the verse', () => {
  const reads = fetchVerseLocal as jest.Mock;
  it('is the day’s own', async () => {
    reads.mockResolvedValue({ text: '⁸ In peace I will lie down.', reference: 'Psalm 4:8', translation: 'BSB' });
    expect(await eveningVerse('Psalm 4:8')).toEqual({ text: 'In peace I will lie down.', reference: 'Psalm 4:8 BSB' });
  });

  it('is the last one of a passage that is long', async () => {
    const verses = [1, 2, 3].map((verse) => ({ verse, text: verse === 3 ? 'He restores my soul.' : 'word '.repeat(40) }));
    reads.mockResolvedValue({ text: 'word '.repeat(90), reference: 'Psalm 23:1-3', translation: 'BSB', passage: { bookName: 'Psalms', chapter: 23, verses } });
    expect(await eveningVerse('Psalm 23:1-3')).toEqual({ text: 'He restores my soul.', reference: expect.stringMatching(/23:3 BSB$/) });
  });

  it('is there without one, and without a signal', async () => {
    expect((await eveningVerse(undefined)).reference).toBe('1 Peter 5:7 BSB');
    reads.mockRejectedValue(new Error('no database'));
    (fetchVerse as jest.Mock).mockReturnValue(new Promise(() => {}));
    const asked = eveningVerse('Psalm 4:8');
    await jest.advanceTimersByTimeAsync(5000);
    expect((await asked).reference).toBe('1 Peter 5:7 BSB');
  });
});

describe('the prayer that is carried', () => {
  const entry = (text: string, day: number, isAnswered = false) => ({ prayerRequests: [{ id: text, text, isAnswered, createdAt: new Date(2026, 9, day).toISOString() }] });
  it('is the newest that is open and not long past', () => {
    expect(openPrayerOf([entry('older', 10), entry('newer', 14), entry('answered', 15, true)], false, NOW)).toBe('newer');
    expect(openPrayerOf([entry('long ago', -60)], false, NOW)).toBeUndefined();
    expect(openPrayerOf([{}, entry('  ', 15)], false, NOW)).toBeUndefined();
  });
  it('never comes from a journal under lock', () => {
    expect(openPrayerOf([entry('mine', 14)], true, NOW)).toBeUndefined();
  });
});
