import {
  citationBookName,
  formatScriptureReference,
  normalizeScriptureReference,
  parseCitationSpans,
  routeToReference,
} from '@/lib/bible-constants';

describe('citationBookName', () => {
  it('cites a single psalm in the singular', () => {
    expect(citationBookName('Psalms')).toBe('Psalm');
  });
  it('leaves every other book title untouched', () => {
    expect(citationBookName('John')).toBe('John');
    expect(citationBookName('1 Corinthians')).toBe('1 Corinthians');
    expect(citationBookName(' Psalms ')).toBe('Psalm');
  });
});

describe('formatScriptureReference', () => {
  it('formats the canonical citation shapes', () => {
    expect(formatScriptureReference('Psalms', 46, 10)).toBe('Psalm 46:10');
    expect(formatScriptureReference('Psalms', 23, 1, 6)).toBe('Psalm 23:1-6');
    expect(formatScriptureReference('John', 3)).toBe('John 3');
    expect(formatScriptureReference('1 Corinthians', 13, 4)).toBe('1 Corinthians 13:4');
  });
  it('suppresses a degenerate single-verse range', () => {
    expect(formatScriptureReference('Romans', 8, 28, 28)).toBe('Romans 8:28');
  });
});

describe('normalizeScriptureReference', () => {
  it('fixes the wrong plural produced by bible-api.com and local builders', () => {
    expect(normalizeScriptureReference('Psalms 46:10')).toBe('Psalm 46:10');
  });
  it('round-trips already-canonical references', () => {
    expect(normalizeScriptureReference('Psalm 46:10')).toBe('Psalm 46:10');
    expect(normalizeScriptureReference('John 3:16')).toBe('John 3:16');
  });
  it('passes unparseable strings through unchanged', () => {
    expect(normalizeScriptureReference('Quote')).toBe('Quote');
    expect(normalizeScriptureReference('')).toBe('');
  });
});

describe('routeToReference', () => {
  it('emits the citation form for psalms', () => {
    expect(routeToReference({ bookId: 19, chapter: 46, verse: 10 })).toBe('Psalm 46:10');
  });
});

describe('parseCitationSpans', () => {
  it('splits a citation into parts that each sit in one chapter', () => {
    expect(parseCitationSpans('Psalm 23:1-6')).toEqual([{ bookId: 19, chapter: 23, verse: 1, verseEnd: 6 }]);
    expect(parseCitationSpans('John 3:16, 18-19')).toEqual([
      { bookId: 43, chapter: 3, verse: 16 },
      { bookId: 43, chapter: 3, verse: 18, verseEnd: 19 },
    ]);
    expect(parseCitationSpans('1 Corinthians 13:4-7, 13')).toEqual([
      { bookId: 46, chapter: 13, verse: 4, verseEnd: 7 },
      { bookId: 46, chapter: 13, verse: 13 },
    ]);
    expect(parseCitationSpans('Isaiah 52:13–53:12')).toEqual([
      { bookId: 23, chapter: 52, verse: 13, toChapterEnd: true },
      { bookId: 23, chapter: 53, verse: 1, verseEnd: 12 },
    ]);
    expect(parseCitationSpans('Psalms 42-43')).toEqual([{ bookId: 19, chapter: 42 }, { bookId: 19, chapter: 43 }]);
  });

  it.each(['Psalm 13:1-2; Psalm 22:1', 'see Psalm 13:1', 'Psalm 13:1, and on', 'Isaiah 65-67', 'Isaiah 53:1-52:3', 'Acts 5-7:3', 'a friend', ''])(
    'refuses %p',
    (reference) => expect(parseCitationSpans(reference)).toBeNull(),
  );
});
