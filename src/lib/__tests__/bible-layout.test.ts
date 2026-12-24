import { blocksWithin, chapterTitle, layoutChapter, readVerseCode, type BibleBlock } from '@/lib/bible-layout';
import { BIBLE_LAYOUT_DATA, BIBLE_PASSAGE_NAMES } from '@/lib/bible-layout-data';
import { BIBLE_BOOKS } from '@/lib/bible-constants';

const PSALM_23 = [
  { verse: 1, text: 'The LORD is my shepherd; I shall not want.' },
  { verse: 2, text: 'He makes me lie down in green pastures; He leads me beside quiet waters.' },
  { verse: 3, text: 'He restores my soul; He guides me in the paths of righteousness for the sake of His name.' },
  { verse: 4, text: 'Even though I walk through the valley of the shadow of death, I will fear no evil, for You are with me; Your rod and Your staff, they comfort me.' },
  { verse: 5, text: 'You prepare a table before me in the presence of my enemies. You anoint my head with oil; my cup overflows.' },
];
const JOHN_3 = [
  { verse: 16, text: 'For God so loved the world that He gave His one and only Son, that everyone who believes in Him shall not perish but have eternal life.' },
  { verse: 17, text: 'For God did not send His Son into the world to condemn the world, but to save the world through Him.' },
  { verse: 18, text: 'Whoever believes in Him is not condemned, but whoever does not believe has already been condemned, because he has not believed in the name of God’s one and only Son.' },
  { verse: 19, text: 'And this is the verdict: The Light has come into the world, but men loved the darkness rather than the Light because their deeds were evil.' },
];
const lines = (blocks: BibleBlock[]) => blocks.map((block) => block.pieces.map((piece) => piece.text).join(' '));
const words = (value: string) => value.split(/\s+/).join(' ');

describe('the layout data', () => {
  it('covers every chapter of every book', () => {
    expect(BIBLE_LAYOUT_DATA).toHaveLength(66);
    expect(BIBLE_PASSAGE_NAMES).toHaveLength(66);
    BIBLE_BOOKS.forEach((book) => {
      expect(BIBLE_LAYOUT_DATA[book.id - 1].split(';')).toHaveLength(book.chapterCount);
    });
  });

  it('reads a verse code', () => {
    expect(readVerseCode('a8b16')).toEqual({
      breaks: [{ at: 0, kind: 'a', gap: false }, { at: 8, kind: 'b', gap: false }],
      words: 16,
    });
    expect(readVerseCode('P')).toEqual({ breaks: [{ at: 0, kind: 'p', gap: true }], words: null });
    expect(readVerseCode('')).toEqual({ breaks: [], words: null });
  });
});

describe('layoutChapter', () => {
  const psalm = { bookId: 19, chapter: 23, verses: PSALM_23, translation: 'BSB', layout: 'paragraphs' as const };

  it('sets a psalm in its own lines, with the second line indented', () => {
    const blocks = layoutChapter(psalm);
    expect(lines(blocks).slice(0, 4)).toEqual([
      'The LORD is my shepherd;',
      'I shall not want.',
      'He makes me lie down in green pastures;',
      'He leads me beside quiet waters.',
    ]);
    expect(blocks.slice(0, 2).map((block) => [block.kind, block.inset])).toEqual([['line', false], ['line', true]]);
    expect(blocks[0].name).toBe('The LORD Is My Shepherd');
    expect(blocks.find((block) => block.id === '5')?.gap).toBe(true);
  });

  it('runs the verses of a paragraph together', () => {
    const blocks = layoutChapter({ ...psalm, bookId: 43, chapter: 3, verses: JOHN_3 });
    expect(blocks.map((block) => block.pieces.map((piece) => piece.verse))).toEqual([[16, 17, 18], [19]]);
    expect(blocks.every((block) => block.kind === 'prose')).toBe(true);
  });

  it.each(['paragraphs', 'verses'] as const)('loses, repeats and moves no word when set in %s', (layout) => {
    for (const verses of [PSALM_23, JOHN_3]) {
      const [bookId, chapter] = verses === PSALM_23 ? [19, 23] : [43, 3];
      const blocks = layoutChapter({ bookId, chapter, verses, translation: 'BSB', layout });
      expect(words(lines(blocks).join(' '))).toBe(verses.map((verse) => verse.text).join(' '));
      expect(blocks.flatMap((block) => block.pieces).filter((piece) => piece.opens).map((piece) => piece.verse))
        .toEqual(verses.map((verse) => verse.verse));
    }
  });

  it('never breaks a line at a word of another edition', () => {
    const other = PSALM_23.map((verse) => (verse.verse === 1 ? { ...verse, text: `A Psalm of David. ${verse.text}` } : verse));
    expect(lines(layoutChapter({ ...psalm, verses: other }))[0]).toBe('A Psalm of David. The LORD is my shepherd; I shall not want.');
    const kjv = layoutChapter({ ...psalm, translation: 'KJV' });
    expect(kjv).toHaveLength(PSALM_23.length);
    expect(kjv.every((block) => block.kind === 'prose')).toBe(true);
  });

  it('gives each verse its own block when the reader asks for that', () => {
    const blocks = layoutChapter({ ...psalm, bookId: 43, chapter: 3, verses: JOHN_3, layout: 'verses' });
    expect(blocks.map((block) => block.id)).toEqual(['16', '17', '18', '19']);
  });

  it('starts a block even where the first verse only continues', () => {
    const blocks = layoutChapter({ ...psalm, bookId: 43, chapter: 3, verses: JOHN_3.slice(1) });
    expect(blocks[0].pieces[0]).toMatchObject({ verse: 17, opens: true });
  });
});

describe('chapterTitle', () => {
  it('gives the words above a psalm once', () => {
    expect(chapterTitle(19, 23, PSALM_23)).toBe('A Psalm of David.');
    expect(chapterTitle(19, 23, [{ verse: 1, text: 'A Psalm of David. The LORD is my shepherd; I shall not want.' }])).toBeNull();
    expect(chapterTitle(43, 3, JOHN_3)).toBeNull();
  });
});

describe('blocksWithin', () => {
  it('counts short lines as lines', () => {
    const blocks = layoutChapter({ bookId: 19, chapter: 23, verses: PSALM_23, translation: 'BSB', layout: 'paragraphs' });
    expect(blocksWithin(blocks, 100)).toBe(3);
    expect(blocksWithin(blocks, 100000)).toBe(blocks.length);
  });

  it('builds far enough to open at a verse, and no further', () => {
    const blocks = layoutChapter({ bookId: 19, chapter: 23, verses: PSALM_23, translation: 'BSB', layout: 'paragraphs' });
    const all = blocks.length;
    expect(blocksWithin(blocks, 60)).toBe(2);
    const toVerse = blocksWithin(blocks, 60, 4);
    expect(blocks.slice(0, toVerse).some((block) => block.pieces[0].verse === 4)).toBe(true);
    expect(toVerse).toBeLessThan(all);
  });
});
