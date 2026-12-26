import { hourVerses } from '@/lib/widget-hours';

describe.each(['BSB', 'KJV'] as const)('the verses of The hours, %s', (translation) => {
  const verses = hourVerses(translation);

  it('has one for each part of each day of the week, and none twice', () => {
    expect(verses).toHaveLength(6 * 7);
    expect(new Set(verses.map(([reference]) => reference)).size).toBe(verses.length);
  });

  it('fits every one on the Lock Screen whole', () => {
    expect(verses.filter(([, verse]) => verse.length > 96)).toEqual([]);
  });

  it('names one verse, and ends as a sentence does', () => {
    for (const [reference, verse] of verses) {
      expect(reference).toMatch(/^(1 )?[A-Z][a-z]+ \d+:\d+$/);
      expect(verse).toMatch(/^[A-Z].*[.!]$/);
      expect(verse).not.toMatch(/ [,.;:]| {2}|'|"/);
    }
  });
});

it('falls back to the BSB for a translation the app no longer has', () => {
  expect(hourVerses('WEB' as never)).toEqual(hourVerses('BSB'));
});
