/**
 * Holds every verse quoted on the field of lights to the Bible file that the app reads from:
 * its words, and its place in the count. The verses of the church year are parts of a verse, so
 * those are only looked for inside it. Run it after changing src/constants/touched-verses.json
 * or src/constants/year-verses.json.
 *
 * Usage: node scripts/check-touched-verses.mjs <unfold-bible-v1.db>
 *
 * Quotation marks are left out, since a verse can open a quotation that a later one closes.
 */
import { readFileSync } from 'node:fs';
import { openMendedBible } from './mended-bible.mjs';

/** Not quoted: the note that ends Habakkuk 3:19. */
const TO_THE_CHOIRMASTER = /\s*For the choirmaster\b.*$/i;

const [dbPath] = process.argv.slice(2);
if (!dbPath) throw new Error('Usage: check-touched-verses.mjs <database>');
const touched = JSON.parse(readFileSync(new URL('../src/constants/touched-verses.json', import.meta.url), 'utf8'));
const db = openMendedBible(dbPath);
const bible = db
  .prepare("SELECT book_id, chapter, verse, text FROM verses WHERE translation = 'BSB' AND trim(text) <> '' ORDER BY book_id, chapter, verse").all();
const plain = (text) => text.replace(/[“”‘"]|’(?=[\s”]|$)/g, '').replace(/ʼ/g, '’').replace(/\s+/g, ' ').trim();

const wrong = touched.filter(([n, reference, text]) => {
  const own = bible[n];
  if (!own || !reference.endsWith(` ${own.chapter}:${own.verse}`)) return true;
  return plain(reference === 'Habakkuk 3:19' ? own.text.replace(TO_THE_CHOIRMASTER, '') : own.text) !== plain(text);
});
for (const [n, reference, text] of wrong) console.error(`${reference}\n  field: ${text}\n  Bible: ${bible[n]?.text}`);
console.log(`${touched.length - wrong.length} of ${touched.length} verses are as in the Bible file, which has ${bible.length} verses.`);

const year = JSON.parse(readFileSync(new URL('../src/constants/year-verses.json', import.meta.url), 'utf8'));
const quoted = Object.values(year).flatMap((part) => Object.values(part));
const books = new Map(db.prepare('SELECT id, name FROM books').all().map(({ id, name }) => [id, name.replace('Psalms', 'Psalm')]));
const placed = new Map(bible.map((own) => [`${books.get(own.book_id)} ${own.chapter}:${own.verse}`, own.text]));
// A part can begin with a capital, or end with a full stop, that the verse has not. Every other letter is held, as in LORD and Lord.
const strays = quoted.filter(([reference, text]) => {
  const own = plain(placed.get(reference) ?? '');
  const part = plain(text).replace(/[.,;:!?]$/, '');
  return ![part, part[0].toLowerCase() + part.slice(1)].some((one) => ` ${own.replace(/[.,;:!?—]/g, ' ')} `.replace(/\s+/g, ' ').includes(` ${one.replace(/[.,;:!?—]/g, ' ')} `.replace(/\s+/g, ' ')));
});
for (const [reference, text] of strays) console.error(`${reference}\n  year: ${text}\n  Bible: ${placed.get(reference)}`);
console.log(`${quoted.length - strays.length} of ${quoted.length} verses of the church year are inside their verse.`);
if (wrong.length + strays.length > 0) process.exitCode = 1;
