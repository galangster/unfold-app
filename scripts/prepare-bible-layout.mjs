/**
 * Bible layout preparation
 *
 * The Bible database holds one plain string for each verse. This reads the
 * Berean Standard Bible's own USFM, which also says where a paragraph starts,
 * how a psalm breaks into lines and which words stand above a psalm, and writes
 * those places as word positions to src/lib/bible-layout-data.ts.
 * The Berean Standard Bible is in the public domain.
 *
 * Usage:
 *   git clone --depth 1 https://github.com/usfm-bible/examples.bsb <usfm>
 *   node scripts/prepare-bible-layout.mjs <usfm> <unfold-bible-v1.db>
 *
 * Every verse is checked against the database. Where the two editions differ, a
 * break follows the words it stood between.
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openMendedBible } from './mended-bible.mjs';

const [usfmDir, dbPath] = process.argv.slice(2);
if (!usfmDir || !dbPath) throw new Error('Usage: prepare-bible-layout.mjs <usfm folder> <database>');
const OUT = join(dirname(fileURLToPath(import.meta.url)), '../src/lib/bible-layout-data.ts');

/** What each USFM paragraph marker becomes on the page. */
const KIND = {
  p: 'p', m: 'p', pmo: 'p', pi1: 'p', pc: 'p',
  q1: 'a', q2: 'b', qr: 'b', li1: 'a', li2: 'b',
};
/** The name of a passage. `qa` is a letter of Psalm 119. */
const NAMES = new Set(['s1', 's2', 'qa']);
const SKIPPED = new Set(['r', 'ms', 'mr', 'h', 'id', 'toc1', 'toc2', 'toc3', 'mt1', 'ide', 'usfm']);
/** Names that the source writes unlike all the others. */
const MENDED_NAMES = { 'preparations for the temple': 'Preparations for the Temple' };
/** Places in `from`, by word, moved to the same words in `to`. A place whose words changed is dropped. */
function follow(from, to) {
  const a = words(from).map(plain);
  const b = words(to).map(plain);
  const run = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i -= 1) {
    for (let j = b.length - 1; j >= 0; j -= 1) {
      run[i][j] = a[i] === b[j] ? run[i + 1][j + 1] + 1 : Math.max(run[i + 1][j], run[i][j + 1]);
    }
  }
  const at = new Map();
  for (let i = 0, j = 0; i < a.length && j < b.length;) {
    if (a[i] === b[j]) { at.set(i, j); i += 1; j += 1; }
    else if (run[i + 1][j] >= run[i][j + 1]) i += 1;
    else j += 1;
  }
  return (index) => at.get(index) ?? (at.has(index - 1) ? at.get(index - 1) + 1 : undefined);
}
const words = (text) => text.split(/\s+/).filter(Boolean);
// Quotes, dashes and capitals differ between printings; the words do not.
const curly = (text) => text.replace(/['ʼ]/g, '’').replace(/["|]/g, '').trim();
const plain = (text) => text.toLowerCase().replace(/[^a-z0-9]/g, '');

function readBook(file) {
  const source = readFileSync(join(usfmDir, file), 'utf8')
    .replace(/\r/g, '')
    .replace(/\\f \+.*?\\f\*/gs, '')
    .replace(/\\x \+.*?\\x\*/gs, '')
    .replace(/\\\+?[a-z]+\d*\*/g, '')
    .replace(/\\\+?nd /g, '');
  const chapters = [];
  let chapter = null;
  let verse = null;
  let kind = 'p';
  let gap = false;
  let pending = true;
  let name = '';
  const open = (text) => {
    if (!verse || !text.trim()) return;
    if (name) chapter.names.push({ verse: verse.number, name, at: words(verse.text).length });
    name = '';
    if (pending) verse.breaks.push({ at: words(verse.text).length, kind, gap });
    pending = false;
    gap = false;
    verse.text = `${verse.text} ${text}`.trim();
  };
  for (const line of source.split('\n')) {
    const marker = line.match(/^\\([a-z]+\d*)\s?(.*)$/s);
    const tag = marker?.[1];
    const rest = marker ? marker[2] : line;
    if (tag === 'c') {
      chapter = { number: Number(rest), verses: [], names: [] };
      chapters.push(chapter);
      verse = null; pending = true; kind = 'p'; gap = false;
    } else if (tag === 'b') {
      gap = true;
    } else if (NAMES.has(tag)) {
      // A part of Psalm 119 has its Hebrew letter on one line and "ALEPH" on the next. A name
      // that starts in Hebrew is set from the right, so the English one stands alone.
      if (tag === 'qa' && /^[\u0590-\u05FF]/.test(rest.trim())) continue;
      const words = tag === 'qa' ? rest.trim().replace(/^(.)(.*)$/, (_, first, more) => first + more.toLowerCase()) : MENDED_NAMES[rest.trim()] ?? rest.trim();
      name = name ? `${name} · ${words}` : words;
      pending = true;
    } else if (tag === 'v') {
      const [, number, text] = rest.match(/^(\d+)\s?(.*)$/s);
      verse = { number: Number(number), text: '', breaks: [] };
      chapter.verses.push(verse);
      open(text);
    } else if (tag === 'd') {
      if (verse) { kind = 'p'; pending = true; open(rest); } else chapter.title = rest.trim();
    } else if (tag && KIND[tag]) {
      kind = KIND[tag];
      pending = true;
      open(rest);
    } else if (tag && !SKIPPED.has(tag)) {
      throw new Error(`Unknown marker \\${tag} in ${file}`);
    } else if (!tag) {
      open(rest);
    }
  }
  return chapters;
}

const db = openMendedBible(dbPath);
const verseRows = db.prepare("SELECT verse, text FROM verses WHERE translation = 'BSB' AND book_id = ? AND chapter = ? ORDER BY verse");
const files = readdirSync(usfmDir).filter((name) => name.endsWith('.usfm')).sort();
if (files.length !== 66) throw new Error(`Expected 66 books, found ${files.length}`);

const tally = { verses: 0, breaks: 0, differs: [] };
const titles = [];
const names = [];
const books = files.map((file, index) => readBook(file).map((chapter) => {
  const rows = new Map(verseRows.all(index + 1, chapter.number).map((row) => [row.verse, row.text]));
  if (chapter.title) titles.push(`  '${index + 1}:${chapter.number}': '${curly(chapter.title)}',`);
  // A verse is found by its place in the string, so one that this edition leaves out keeps an empty place.
  const all = Array.from({ length: Math.max(...chapter.verses.map((verse) => verse.number)) }, (_, at) => chapter.verses.find((verse) => verse.number === at + 1));
  return all.map((verse) => {
    if (!verse) return '';
    tally.verses += 1;
    const stored = rows.get(verse.number);
    if (stored === undefined) return '';
    let breaks = verse.breaks;
    let place = (index) => index;
    const same = plain(stored) === plain(verse.text) && words(stored).length === words(verse.text).length;
    if (!same) {
      place = follow(verse.text, stored);
      tally.differs.push(`${index + 1}:${chapter.number}:${verse.number}\n  db   ${stored}\n  usfm ${verse.text}`);
      const seen = new Set();
      breaks = breaks.flatMap((b) => {
        const at = b.at === 0 ? 0 : place(b.at);
        if (at === undefined || at >= words(stored).length || seen.has(at)) return [];
        seen.add(at);
        return [{ ...b, at }];
      });
    }
    tally.breaks += breaks.length;
    for (const { name, at } of chapter.names.filter((entry) => entry.verse === verse.number)) {
      const word = at === 0 ? 0 : place(at);
      if (word !== undefined) (names[index] ??= []).push(`${chapter.number}:${verse.number}${word ? `.${word}` : ''} ${curly(name)}`);
    }
    // "0a14b": at word 0 a line, at word 14 an indented line. A capital leaves a gap above.
    const code = breaks.map((b) => `${b.at || ''}${b.gap ? b.kind.toUpperCase() : b.kind}`).join('');
    // How many words the database's verse has, so another edition of it is never cut in the wrong place.
    return code.length > 1 || /\d/.test(code) ? `${code}${words(stored).length}` : code;
  }).join(',');
}).join(';'));

writeFileSync(OUT, `/**
 * Where the lines and paragraphs of the Berean Standard Bible begin.
 * Written by scripts/prepare-bible-layout.mjs. Do not edit by hand.
 * One string for each book; chapters are split by ";" and verses by ",".
 */
export const BIBLE_LAYOUT_DATA: readonly string[] = [
${books.map((book) => `  '${book}',`).join('\n')}
];

/** The words that stand above a psalm, by "book:chapter". The database leaves them out. */
export const BIBLE_CHAPTER_TITLES: Readonly<Record<string, string>> = {
${titles.join('\n')}
};

/** The names of the passages, one string for each book: "chapter:verse name|chapter:verse.word name". */
export const BIBLE_PASSAGE_NAMES: readonly string[] = [
${names.map((book) => `  '${book.join('|')}',`).join('\n')}
];
`);
console.log(`${tally.verses} verses, ${tally.breaks} breaks, ${tally.differs.length} verses that read differently, ${names.flat().length} passage names`);
if (process.env.SHOW) console.log(tally.differs.slice(0, Number(process.env.SHOW)).join('\n'));
