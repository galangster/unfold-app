import path from 'node:path';
import { BOOK_BY_ID } from '@/lib/bible-constants';
import { bareWords, passageReference, readPassages, readVerseSteps, readWordSpans, verseId, versePieces, versePlace } from '@/lib/bible-study';

type Statement = { all: (...params: unknown[]) => unknown[]; get: (...params: unknown[]) => unknown; pluck: () => Statement };
// It has no types of its own.
const Database: new (file: string, options: { readonly: boolean }) => { prepare: (sql: string) => Statement; close: () => void } = jest.requireActual('better-sqlite3');

const JOHN_3_16 = 43003016;
const TEXT = 'For God so loved the world that He gave His one and only Son, that everyone who believes in Him shall not perish but have eternal life.';

describe('places', () => {
  it('names a verse by one number and back', () => {
    expect(verseId({ bookId: 43, chapter: 3, verse: 16 })).toBe(JOHN_3_16);
    expect(versePlace(19119176)).toEqual({ bookId: 19, chapter: 119, verse: 176 });
  });

  it('writes references the way the rest of the app does', () => {
    expect(passageReference({ start: JOHN_3_16, end: JOHN_3_16 })).toBe('John 3:16');
    expect(passageReference({ start: 19023001, end: 19023003 })).toBe('Psalm 23:1-3');
    expect(passageReference({ start: 1001031, end: 1002003 })).toBe('Genesis 1:31–2:3');
  });
});

describe('versePieces', () => {
  const words = (text: string, spans: Parameters<typeof versePieces>[1]) => versePieces(text, spans).map((piece) => piece.text);

  it('cuts a verse at its words and loses none of it', () => {
    const spans = readWordSpans('3:25 9-3:3439', 43);
    const pieces = versePieces(TEXT, spans);
    expect(pieces.find((piece) => piece.span?.strong === 'G25')?.text).toBe('loved');
    expect(pieces.find((piece) => piece.span?.strong === 'G3439')?.text).toBe('His one and only');
    expect(pieces.map((piece) => piece.text).join(' ')).toBe(TEXT);
  });

  it('gives a word that two numbers share to the first of them', () => {
    expect(words('In the beginning', [{ from: 0, to: 2, strong: 'H1' }, { from: 1, to: 1, strong: 'H2' }])).toEqual(['In the beginning']);
  });

  it('leaves a verse without numbers whole', () => {
    expect(versePieces(TEXT, [])).toEqual([{ text: TEXT, span: null }]);
  });
});

it('takes the marks from around a word and keeps those inside it', () => {
  expect(bareWords(['“God’s'])).toBe('God’s');
  expect(bareWords(['only', 'Son,'])).toBe('only Son');
});

describe('the study data in the app', () => {
  const db = new Database(path.join(__dirname, '../../../assets/bible/bible-study-v2.db'), { readonly: true });
  afterAll(() => db.close());
  const column = (sql: string, ...params: unknown[]) => db.prepare(sql).pluck().get(...params) as string;

  it('links John 3:16 to Romans 5:8 first', () => {
    expect(passageReference(readPassages(column('SELECT passages FROM links WHERE id = ?', JOHN_3_16))[0])).toBe('Romans 5:8');
  });

  it('has the word behind "loved", and every verse that has it', () => {
    const spans = readWordSpans(column('SELECT words FROM words WHERE id = ?', JOHN_3_16), 43);
    expect(versePieces(TEXT, spans).find((piece) => piece.span?.strong === 'G25')?.text).toBe('loved');
    expect(readVerseSteps(column('SELECT verses FROM lexicon WHERE strong = ?', 'G25'))).toContain(JOHN_3_16);
  });

  it('has the first verse of a psalm with a title', () => {
    const spans = readWordSpans(column('SELECT words FROM words WHERE id = ?', 19023001), 19);
    expect(versePieces('The LORD is my shepherd; I shall not want.', spans)[0]).toMatchObject({ text: 'The LORD', span: { strong: 'H3068' } });
  });

  it('explains every word it numbers', () => {
    const known = new Set(db.prepare('SELECT strong FROM lexicon').pluck().all() as string[]);
    const rows = db.prepare('SELECT id, words FROM words').all() as { id: number; words: string }[];
    expect(rows.length).toBeGreaterThan(31_000);
    const unknown = rows.flatMap((row) => readWordSpans(row.words, versePlace(row.id).bookId)).filter((span) => !known.has(span.strong));
    expect(unknown).toEqual([]);
    expect(db.prepare("SELECT strong FROM lexicon WHERE word = '' OR meaning = ''").all()).toEqual([]);
  });

  it('names what stands for a rare word even once', () => {
    expect(column('SELECT renderings FROM lexicon WHERE strong = ?', 'H5959')).toContain('"virgin"');
  });

  it('sets the number of a verse apart from its words in a note', () => {
    const notes = (db.prepare('SELECT notes FROM notes').pluck().all() as string[]).flatMap((row) => JSON.parse(row) as string[]);
    expect(notes.filter((note) => /\d[A-Z“]/.test(note))).toEqual([]);
    expect(notes).toContain('Or “only begotten” or “unique”; also in verse 18');
  });

  it('links only to places the Bible has', () => {
    const rows = db.prepare('SELECT passages FROM links').pluck().all() as string[];
    const wrong = rows.flatMap(readPassages).filter(({ start, end }) => {
      const { bookId, chapter } = versePlace(start);
      return end < start || versePlace(end).bookId !== bookId || chapter < 1 || chapter > BOOK_BY_ID[bookId].chapterCount;
    });
    expect(wrong).toEqual([]);
  });
});
