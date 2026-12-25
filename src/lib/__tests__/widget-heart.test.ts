import { heartProps } from '@/lib/widget-heart';

describe.each(['BSB', 'KJV'] as const)('the verses of By heart, %s', (translation) => {
  const { verses } = heartProps(translation, undefined);

  it('has each only once', () => {
    expect(verses.length).toBeGreaterThan(20);
    expect(new Set(verses.map(([reference]) => reference)).size).toBe(verses.length);
  });

  it('are short enough for the smallest widget', () => {
    expect(verses.filter(([, verse]) => verse.length > 85)).toEqual([]);
  });

  it('have words enough for seven steps', () => {
    expect(verses.filter(([, verse]) => verse.split(' ').length < 6)).toEqual([]);
  });

  it('name one verse, and end as a sentence does', () => {
    for (const [reference, verse] of verses) {
      expect(reference).toMatch(/^(1 )?[A-Z][a-z]+ \d+:\d+$/);
      expect(verse).toMatch(/^[A-Z].*[.!]$/);
      expect(verse).not.toMatch(/ [,.;:]| {2}|'|"/);
    }
  });
});

it('teaches the same verses in both', () => {
  const references = (translation: 'BSB' | 'KJV') => heartProps(translation, undefined).verses.map(([reference]) => reference);
  expect(references('KJV')).toEqual(references('BSB'));
});

it('falls back to the BSB for a translation the app no longer has', () => {
  expect(heartProps('WEB' as never, undefined)).toEqual(heartProps('BSB', undefined));
});

it('hands back the place, and nothing else the widget had stored', () => {
  const before = { place: 2, step: 3, shownOn: '2026-12-25', dayTitle: 'Mercy' };
  expect(heartProps('BSB', before)).toEqual({ verses: heartProps('BSB', undefined).verses, place: 2, step: 3, shownOn: '2026-12-25' });
  // iOS can store neither null nor undefined.
  expect(Object.keys(heartProps('BSB', { place: undefined, step: null as never }))).toEqual(['verses']);
});
