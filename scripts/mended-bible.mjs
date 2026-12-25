/** The Bible file as phones have it: src/lib/bible-text-repairs.ts mends the same verses on the phone. */
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

const repairs = JSON.parse(readFileSync(new URL('../src/lib/bible-text-repairs.json', import.meta.url), 'utf8'));

/** Opens the database in memory, so the file itself stays as it is. Stops at a verse that the repairs miss. */
export function openMendedBible(path) {
  const db = new DatabaseSync(':memory:');
  db.prepare('ATTACH ? AS file').run(path);
  db.exec('CREATE TABLE verses AS SELECT * FROM file.verses; CREATE TABLE books AS SELECT * FROM file.books; DETACH file; CREATE INDEX place ON verses(book_id, chapter, verse, translation)');
  const mend = db.prepare('UPDATE verses SET text = ? WHERE book_id = ? AND chapter = ? AND verse = ? AND translation = ?');
  for (const { bookId, chapter, verse, translation, text } of repairs) mend.run(text, bookId, chapter, verse, translation);
  const missed = db.prepare('SELECT book_id, chapter, verse, translation, text FROM verses').all()
    .filter(({ text }) => /[,;:!?][A-Za-z]|[a-z]\.[A-Za-z]|[a-z][A-Z]/.test(text));
  if (missed.length > 0) throw new Error(`Words run together: ${missed.map((one) => `${one.translation} ${one.book_id}:${one.chapter}:${one.verse}`).join(', ')}`);
  return db;
}
