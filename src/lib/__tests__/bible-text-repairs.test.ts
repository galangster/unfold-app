import type { SQLiteDatabase } from 'expo-sqlite';
import repairs from '../bible-text-repairs.json';
import { mendedText, repairBibleText } from '../bible-text-repairs';

type Statement = { run: (...params: unknown[]) => unknown; get: (...params: unknown[]) => unknown; pluck: () => Statement };
const Database: new (file: string) => { prepare: (sql: string) => Statement; exec: (sql: string) => void } = jest.requireActual('better-sqlite3');

const ZION = { bookId: 38, chapter: 9, verse: 9 };
const runTogether = (text: string) => text.replace(/([!,;.]) /g, '$1');

/** The parts of expo-sqlite that the repair uses, over a real database with the app's search index. */
function open(textOf: (repair: (typeof repairs)[number]) => string) {
  const file = new Database(':memory:');
  file.exec(`
    CREATE TABLE verses (id INTEGER PRIMARY KEY, book_id INTEGER, chapter INTEGER, verse INTEGER, text TEXT, translation TEXT);
    CREATE VIRTUAL TABLE verses_fts USING fts5(text, content='verses', content_rowid='id', tokenize='porter unicode61');
  `);
  const add = file.prepare('INSERT INTO verses (book_id, chapter, verse, text, translation) VALUES (?, ?, ?, ?, ?)');
  for (const repair of repairs) add.run(repair.bookId, repair.chapter, repair.verse, textOf(repair), repair.translation);
  file.exec('INSERT INTO verses_fts(rowid, text) SELECT id, text FROM verses');
  const db = {
    getFirstAsync: async (sql: string, params: unknown[] = []) => file.prepare(sql).get(...params) ?? null,
    runAsync: jest.fn(async (sql: string, params: unknown[]) => file.prepare(sql).run(...params)),
    execAsync: async (sql: string) => file.exec(sql),
    withTransactionAsync: async (work: () => Promise<void>) => {
      file.exec('BEGIN');
      try { await work(); file.exec('COMMIT'); } catch (error) { file.exec('ROLLBACK'); throw error; }
    },
  };
  return {
    file,
    db: db as unknown as SQLiteDatabase,
    runAsync: db.runAsync,
    text: () => file.prepare('SELECT text FROM verses WHERE book_id = ? AND chapter = ? AND verse = ?').pluck().get(ZION.bookId, ZION.chapter, ZION.verse),
    found: (words: string) => file.prepare('SELECT COUNT(*) FROM verses_fts WHERE verses_fts MATCH ?').pluck().get(words),
  };
}

it('sets the words apart, and search finds them', async () => {
  const bible = open((repair) => runTogether(repair.text));
  await repairBibleText(bible.db);
  expect(bible.text()).toContain('O Daughter of Zion! Shout in triumph');
  expect(bible.found('"triumph o daughter"')).toBe(1);
  expect(() => bible.file.exec("INSERT INTO verses_fts(verses_fts, rank) VALUES ('integrity-check', 1)")).not.toThrow();
});

it('goes through a file once', async () => {
  const bible = open((repair) => runTogether(repair.text));
  await repairBibleText(bible.db);
  bible.runAsync.mockClear();
  bible.file.prepare('UPDATE verses SET text = ? WHERE verse = ?').run(runTogether(bible.text() as string), ZION.verse);
  await repairBibleText(bible.db);
  expect(bible.runAsync).not.toHaveBeenCalled();
});

it('keeps a verse whose words are others by now', async () => {
  const bible = open(() => 'Rejoice greatly, O people of Zion!');
  await repairBibleText(bible.db);
  expect(bible.text()).toBe('Rejoice greatly, O people of Zion!');
});

it('leaves the file whole when it fails, and tries again', async () => {
  const bible = open((repair) => runTogether(repair.text));
  const before = bible.text();
  const write = bible.runAsync.getMockImplementation();
  bible.runAsync.mockImplementation(async (...call) => {
    if (bible.runAsync.mock.calls.length > 100) throw new Error('disk');
    return write?.(...call);
  });
  await expect(repairBibleText(bible.db)).rejects.toThrow('disk');
  expect(bible.text()).toBe(before);
  bible.runAsync.mockImplementation(write);
  await repairBibleText(bible.db);
  expect(bible.text()).toContain('Zion! Shout');
});

it('gives the right words of a verse that is not mended yet, and leaves every other alone', () => {
  const right = repairs.find((one) => one.bookId === ZION.bookId && one.chapter === ZION.chapter && one.verse === ZION.verse);
  const verse = { ...ZION, translation: 'BSB' };
  expect(mendedText({ ...verse, text: runTogether(right?.text ?? '') })).toBe(right?.text);
  expect(mendedText({ ...verse, text: 'Rejoice!Shout' })).toBe('Rejoice!Shout');
  expect(mendedText({ ...verse, translation: 'KJV', text: runTogether(right?.text ?? '') })).toBe(runTogether(right?.text ?? ''));
});

it('has no words run together in the repairs themselves', () => {
  for (const { text } of repairs) expect(text).not.toMatch(/[a-z][A-Z]|[,;:.!?”][A-Za-z]/);
});
