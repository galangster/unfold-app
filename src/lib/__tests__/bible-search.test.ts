type Statement = { all: (...params: unknown[]) => unknown[]; run: (...params: unknown[]) => void };
const Database: new (file: string) => { prepare: (sql: string) => Statement; exec: (sql: string) => void } = jest.requireActual('better-sqlite3');
const mockDb = new Database(':memory:');

jest.mock('expo-file-system/legacy', () => ({
  documentDirectory: 'file:///documents/',
  getInfoAsync: jest.fn(async () => ({ exists: true, size: 25 * 1024 * 1024 })),
}));
jest.mock('expo-sqlite', () => ({
  openDatabaseAsync: async () => ({
    execAsync: async () => undefined,
    getAllAsync: async (sql: string, params: (string | number)[]) => mockDb.prepare(sql).all(...params),
  }),
}));
jest.mock('react-native-mmkv', () => ({
  MMKV: jest.fn(() => ({ getString: (key: string) => (key === 'bible_db_status' ? 'ready' : undefined), set: jest.fn(), delete: jest.fn() })),
}));
jest.mock('@/lib/logger', () => ({ logger: { log: jest.fn(), warn: jest.fn(), error: jest.fn() } }));
jest.mock('@/lib/api-config', () => ({ PRIMARY_BACKEND_URL: 'https://example.com', getAuthHeaders: jest.fn() }));

import { countMatches, searchBible } from '../bible-db';
import { countIn, fullTextQuery, litRuns } from '../bible-search';

/** The tables of the Bible the app downloads, with a few verses in them. */
beforeAll(() => {
  mockDb.exec(`
    CREATE TABLE verses (id INTEGER PRIMARY KEY, book_id INTEGER, chapter INTEGER, verse INTEGER, text TEXT, translation TEXT);
    CREATE VIRTUAL TABLE verses_fts USING fts5(text, content='verses', content_rowid='id', tokenize='porter unicode61');
  `);
  const add = mockDb.prepare('INSERT INTO verses (book_id, chapter, verse, text, translation) VALUES (?, ?, ?, ?, ?)');
  add.run(66, 1, 5, 'To Him who loves us', 'BSB');
  add.run(43, 3, 16, 'For God so loved the world', 'BSB');
  add.run(43, 3, 16, 'For God so loued the world, with love', 'KJV');
  add.run(45, 8, 39, 'able to separate us from the love of God', 'BSB');
  add.run(62, 4, 9, 'This is how God’s love was revealed among us', 'BSB');
  add.run(1, 29, 20, 'because of his love for her, not only days', 'BSB');
  mockDb.exec("INSERT INTO verses_fts(verses_fts) VALUES('rebuild')");
});

const found = async (...given: Parameters<typeof searchBible>) => (await searchBible(...given)).map((verse) => verse.bookId);

it('finds a word with its endings, in one translation, in the order that is asked for', async () => {
  expect((await found('love', 'BSB')).sort((a, b) => a - b)).toEqual([1, 43, 45, 62, 66]);
  expect(await found('love', 'BSB', 50, { order: 'bible' })).toEqual([1, 43, 45, 62, 66]);
  expect(await found('love', 'BSB', 2, { order: 'bible', offset: 2 })).toEqual([45, 62]);
});

it('looks in a testament or in one book', async () => {
  expect(await found('love', 'BSB', 50, { place: 'old' })).toEqual([1]);
  expect(await found('love', 'BSB', 50, { place: 'new', order: 'bible' })).toEqual([43, 45, 62, 66]);
  expect(await found('love', 'BSB', 50, { place: 45 })).toEqual([45]);
});

it('counts the matches book by book', async () => {
  const counts = await countMatches('love', 'BSB');
  expect(counts).toEqual([1, 43, 45, 62, 66].map((bookId) => ({ bookId, count: 1 })));
  expect([countIn(counts, 'all'), countIn(counts, 'old'), countIn(counts, 'new'), countIn(counts, 45)]).toEqual([5, 1, 4, 1]);
  expect(await countMatches('micah 6:', 'BSB')).toEqual([]);
});

it.each([
  ['God’s love', [62]],
  ["god's love", [62]],
  ['“love of God”', [45]],
  ['"God love"', []],
  ['love "of God', [45]],
  ['love NOT', [1]],
  ['love AND (God', []],
  ['!!', []],
])('takes %s as it is typed', async (typed, books) => {
  expect(await found(typed, 'BSB', 50, { order: 'bible' })).toEqual(books);
});

it('marks the words as they stand in the verse', async () => {
  const [verse] = await searchBible('love', 'BSB', 50, { place: 43 });
  expect(litRuns(verse.marked)).toEqual([
    { text: 'For God so ', isLit: false }, { text: 'loved', isLit: true }, { text: ' the world', isLit: false },
  ]);
  expect(litRuns('Nothing here')).toEqual([{ text: 'Nothing here', isLit: false }]);
});

it('keeps words in quotation marks together', () => {
  expect(fullTextQuery('“steadfast love” forever')).toBe('"steadfast love" "forever"');
});
