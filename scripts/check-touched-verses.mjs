/**
 * Holds every verse quoted on the field of lights to the Bible file that the app reads from:
 * its words, and its place in the count. Run it after changing src/constants/touched-verses.json.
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
const bible = openMendedBible(dbPath)
  .prepare("SELECT chapter, verse, text FROM verses WHERE translation = 'BSB' AND trim(text) <> '' ORDER BY book_id, chapter, verse").all();
const plain = (text) => text.replace(/[“”‘"]|’(?=[\s”]|$)/g, '').replace(/ʼ/g, '’').replace(/\s+/g, ' ').trim();

const wrong = touched.filter(([n, reference, text]) => {
  const own = bible[n];
  if (!own || !reference.endsWith(` ${own.chapter}:${own.verse}`)) return true;
  return plain(reference === 'Habakkuk 3:19' ? own.text.replace(TO_THE_CHOIRMASTER, '') : own.text) !== plain(text);
});
for (const [n, reference, text] of wrong) console.error(`${reference}\n  field: ${text}\n  Bible: ${bible[n]?.text}`);
console.log(`${touched.length - wrong.length} of ${touched.length} verses are as in the Bible file, which has ${bible.length} verses.`);
if (wrong.length > 0) process.exitCode = 1;
