/**
 * Bible study data preparation
 *
 * Writes assets/bible/bible-study-v2.db, which the app opens beside the Bible:
 * linked passages, the translators' notes, and the Hebrew or Greek word behind
 * the words of the Berean Standard Bible.
 *
 * Sources:
 *   BSB with Strong's numbers and notes, public domain:
 *     https://github.com/BSB-publishing/bsb2usfm/releases (BSB_strongs_usfm.zip)
 *   Linked passages, CC BY, OpenBible.info, from the copy in
 *     https://github.com/scrollmapper/bible_databases (sources/extras/cross_references.txt)
 *   Strong's dictionaries, the files marked public domain in
 *     https://github.com/openscriptures/strongs (strongsgreek.xml, StrongHebrewG.xml)
 *
 * Usage:
 *   node scripts/prepare-bible-study.mjs <usfm> <cross_references.txt> <strongsgreek.xml> <StrongHebrewG.xml> <unfold-bible-v1.db>
 *
 * Words are named by their place in the verse as the Bible database holds it.
 * Where the two printings differ, a word that changed is left without a link.
 */
import { mkdirSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { REWORDED } from './bible-study-meanings.mjs';
import { openMendedBible } from './mended-bible.mjs';

const [usfmDir, linksPath, greekPath, hebrewPath, biblePath] = process.argv.slice(2);
if (!biblePath) throw new Error('Usage: prepare-bible-study.mjs <usfm> <links> <greek> <hebrew> <bible database>');
const OUT = join(dirname(fileURLToPath(import.meta.url)), '../assets/bible/bible-study-v2.db');

/** A passage this close is on the page already. */
const BESIDE = 2;
/** The most linked passages a verse keeps, best first. */
const MOST_LINKS = 12;
/** How many ways of putting a word into English are named. */
const MOST_RENDERINGS = 6;
/** A word used this seldom shows what stands for it only once, too. */
const FEW_USES = 40;
/** Words of the dictionary that no meaning may show. Give such an entry its own in REWORDED. */
const NOT_SHOWN = /pudend|contumel|holocaust|euphemistically|by euphem|incest|\bOriental\b|Jewess|Sodomitish|libidin|strumpet|\bidiot|debauch|cohabit|heathenish|testicle \(|privy|copulat|\banus|crotch|sophistry|punish Jerusalem/i;
/** Signs that an entry is damaged, or starts with where the word comes from. Those need their own in REWORDED too. */
const DAMAGED = /\b(participle|dative|genitive|accusative)\b|\d{3}|\bimplied\)|^(and|or|from|probably akin)\b[^;]*[α-ωἀ-ῼ]|from [α-ωἀ-ῼ]|expectation (?!of)|expectation\.|i\.e\.\w|\( |meaning the same|^corresponding to|there is used|,;|:$|\w\((?=used)|in generally|(highpriest|brotherin|darkcolored|palmtree|watersupply|goldmaking)/i;

const verseId = (book, chapter, verse) => book * 1_000_000 + chapter * 1000 + verse;
const splitWords = (text) => text.split(/\s+/).filter(Boolean);
const plain = (text) => text.toLowerCase().replace(/[^a-z0-9]/g, '');
const tidy = (text) => text.replace(/\s+/g, ' ').trim();
const curly = (text) => text.replace(/(\w)'(\w)/g, '$1’$2').replace(/(^|[\s(])'([^']+)'/g, '$1‘$2’').replace(/(\w)'/g, '$1’');

// ─── The Bible the app holds ─────────────────────────────────────────────────

const bible = openMendedBible(biblePath);
const stored = new Map();
const known = new Set();
for (const row of bible.prepare('SELECT book_id, chapter, verse, text, translation FROM verses').all()) {
  const id = verseId(row.book_id, row.chapter, row.verse);
  known.add(id);
  if (row.translation === 'BSB') stored.set(id, row.text);
}

// ─── The BSB with its numbers and notes ──────────────────────────────────────

/** Places of words in `from`, moved to the same words in `to`. */
function follow(from, to) {
  if (from.length === to.length && from.every((word, index) => word === to[index])) return (index) => index;
  const run = Array.from({ length: from.length + 1 }, () => new Uint16Array(to.length + 1));
  for (let i = from.length - 1; i >= 0; i -= 1) {
    for (let j = to.length - 1; j >= 0; j -= 1) {
      run[i][j] = from[i] === to[j] ? run[i + 1][j + 1] + 1 : Math.max(run[i + 1][j], run[i][j + 1]);
    }
  }
  const at = new Map();
  for (let i = 0, j = 0; i < from.length && j < to.length;) {
    if (from[i] === to[j]) { at.set(i, j); i += 1; j += 1; }
    else if (run[i + 1][j] >= run[i][j + 1]) i += 1;
    else j += 1;
  }
  return (index) => at.get(index);
}

/** The witnesses to the text, by name. Readers don't know the letters. */
const WITNESSES = {
  LXX: 'Septuagint', MT: 'Masoretic Text', DSS: 'Dead Sea Scrolls', SP: 'Samaritan Pentateuch',
  TR: 'Textus Receptus', BYZ: 'Byzantine text', WH: 'Westcott and Hort', NE: 'Nestle', NA: 'Nestle-Aland',
  SBL: 'SBL Greek New Testament', ECM: 'Editio Critica Maior', HF: 'Hodges and Farstad',
};
const named = (text) => text.replace(/\b[A-Z]{2,3}\b/g, (letters) => WITNESSES[letters] ?? letters);
/** Speech inside words that will stand in quotes themselves. Some of it begins or ends outside the note. */
function wholeQuotes(text) {
  let open = 0;
  const inner = [...text].map((character) => {
    if (character === '“') { open += 1; return '‘'; }
    if (character !== '”') return character;
    if (open === 0) return '';
    open -= 1;
    return '’';
  }).join('');
  return inner + '’'.repeat(open);
}
/** The words a note puts in place of the verse's own stand in quotes. */
const quoted = (words) => {
  const said = tidy(words.replace(/\|[^\\]*(?=\\)/g, '').replace(/\\\+?[a-z]+\d*\*?/g, ''));
  const [, inside, after] = said.match(/^(.*?)(?:,? and)?([.,;:]*)$/s);
  if (!inside) return ' ';
  // Nothing but one speech keeps its own quotes.
  if (/^“[^“]*$/.test(inside) && !/”(?=.*\p{L})/u.test(inside)) return ` ${inside.replace('”', '')}”${after} `;
  return ` “${wholeQuotes(inside)}”${after} `;
};
const noteText = (raw) => named(curly(tidy(raw
  // The number of a verse that only some manuscripts have.
  .replace(/\\\+?fv\s*(\d+)\\\+?fv\*\s*/g, '($1) ')
  .replace(/\\fqa\s*(?=;)/g, '\\ft ')
  .replace(/\. (?=\\ft \()/g, ' ')
  .replace(/\\ft Or \\ft (.*?)\s*(?=\\ft or\b)/g, '\\ft Or \\fqa $1')
  .replace(/\\fqa\s+(.*?)(?=\\ft\b|\\fqa\b|\\fr\b|$)/gs, (_, words) => quoted(words))
  .replace(/\\fr\s+[\d:–—-]+(,\s*\d+)*/g, '')
  .replace(/\\ref\s+([^|\\]*)\|[^\\]*\\ref\*/g, '$1')
  .replace(/\|[^\\]*(?=\\)/g, '')
  .replace(/\\\+?[a-z]+\d*\*?/g, '')
  .replace(/\s+([.,;:)])/g, '$1')
  .replace(/”\.\s+(?=(?:from|or)\b)/g, '” ')
  .replace(/”:;/g, '”;'))).replace(/[,;:]$/, ''));

/** What a verse is made of: words, each with the number behind it, and the notes between them. */
function readVerse(source) {
  const words = [];
  const spans = [];
  const notes = [];
  let text = '';
  const token = /\\f \+ (.*?)\\f\*|\\\+?w ([^|\\]*)\|strong="([GH]\d+)[a-z]?"\\\+?w\*|\\\+?[a-z]+\d*\*?|([^\\]+)/gs;
  const marks = [];
  for (const [, note, word, strong, bare] of source.matchAll(token)) {
    if (note !== undefined) marks.push({ at: text.length, note: noteText(note) });
    else if (word !== undefined) {
      const from = text.length + (word.length - word.trimStart().length);
      text += word;
      marks.push({ from, to: text.trimEnd().length, strong });
    } else if (bare !== undefined) text += bare;
  }
  // The place of each word, by character.
  const starts = [];
  for (const match of text.matchAll(/\S+/g)) {
    starts.push(match.index);
    words.push(match[0]);
  }
  const wordAt = (character) => {
    let index = -1;
    while (index + 1 < starts.length && starts[index + 1] <= character) index += 1;
    return index;
  };
  for (const mark of marks) {
    if (mark.note !== undefined) { if (mark.note) notes.push({ at: Math.max(0, wordAt(mark.at - 1)), text: mark.note }); }
    else if (mark.to > mark.from && /[A-Za-z]/.test(text.slice(mark.from, mark.to))) {
      spans.push({ from: Math.max(0, wordAt(mark.from)), to: wordAt(mark.to - 1), strong: mark.strong, said: text.slice(mark.from, mark.to) });
    }
  }
  return { words, spans, notes };
}

/** English puts these around a word. The word itself is what stays: "of His loving devotion" is "loving devotion". */
const AROUND = new Set(('a an the of to in on at by for from with into and or but as is are was were be been being am do does did have has had will would shall should may might must can could not '
  + 'i you he she it we they me him her us them my your his its our their this that these those who whom whose which one so then if when there let o meanwhile').toLowerCase().split(' '));
const BEFORE = new Set('before after against among over above like surely now while yet though without yes even also through around between'.split(' '));
const AFTER = new Set('you me him her them us it of to the a your his their my our'.split(' '));
function bareWord(said) {
  const words = splitWords(said.replace(/[^\p{L}\p{N}’' -]/gu, '').replace(/[’']s?(?=\s|$)/g, ''));
  while (words.length > 1 && (AROUND.has(words[0].toLowerCase()) || BEFORE.has(words[0].toLowerCase()))) words.shift();
  while (words.length > 1 && AFTER.has(words[words.length - 1].toLowerCase())) words.pop();
  return words.join(' ');
}

const files = readdirSync(usfmDir).filter((name) => name.endsWith('.usfm')).sort();
if (files.length !== 66) throw new Error(`Expected 66 books, found ${files.length}`);

const verseWords = new Map();
const verseNotes = new Map();
const uses = new Map();
const tally = { spans: 0, lost: 0, differs: 0, notes: 0 };

files.forEach((file, index) => {
  const book = index + 1;
  let chapter = 0;
  const source = readFileSync(join(usfmDir, file), 'utf8').replace(/\r/g, '')
    // The title of a psalm stands inside verse 1, and the app's Bible leaves it out.
    .replace(/^\\d (\\v \d+)?.*$/gm, '$1')
    .split('\n').filter((line) => !/^\\(id|ide|h|toc\d|mt\d?|s\d?|r|ms\d?|mr|d|qa|usfm|rem|sr|cl)\b/.test(line)).join('\n');
  for (const part of source.split(/(?=\\c \d+)/)) {
    const number = part.match(/^\\c (\d+)/);
    if (!number) continue;
    chapter = Number(number[1]);
    for (const [, verse, body] of part.matchAll(/\\v (\d+)\s?(.*?)(?=\\v \d+|$)/gs)) {
      const id = verseId(book, chapter, Number(verse));
      const kept = stored.get(id);
      if (kept === undefined) continue;
      const read = readVerse(body);
      const to = splitWords(kept);
      const place = follow(read.words.map(plain), to.map(plain));
      if (read.words.length !== to.length) tally.differs += 1;
      const spans = [];
      for (const span of read.spans) {
        const from = place(span.from);
        const last = place(span.to);
        tally.spans += 1;
        if (from === undefined || last === undefined || last < from || last - from !== span.to - span.from) { tally.lost += 1; continue; }
        spans.push(`${from.toString(36)}${last > from ? `-${(last - from).toString(36)}` : ''}:${span.strong.slice(1)}`);
        const use = uses.get(span.strong) ?? { verses: new Set(), count: 0, said: new Map() };
        uses.set(span.strong, use);
        use.count += 1;
        use.verses.add(id);
        const said = bareWord(span.said);
        // A name keeps its capital. Any other word is counted whatever it stood after.
        if (said) use.said.set(said.toLowerCase(), [...(use.said.get(said.toLowerCase()) ?? []), said]);
      }
      if (spans.length > 0) verseWords.set(id, spans.join(' '));
      for (const note of read.notes) {
        verseNotes.set(id, [...(verseNotes.get(id) ?? []), note.text]);
        tally.notes += 1;
      }
    }
  }
});

// ─── Strong's dictionaries ───────────────────────────────────────────────────

const unescape = (text) => text.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
const attribute = (tag, name) => unescape(tag?.match(new RegExp(`\\b${name}="([^"]*)"`))?.[1] ?? '');
/** Where a bracket opens or closes without its other half. */
function strayBrackets(text) {
  const open = [];
  let closing = -1;
  for (const [index, character] of [...text].entries()) {
    if (character === '(') open.push(index);
    else if (character === ')' && open.pop() === undefined && closing < 0) closing = index;
  }
  return { opening: open.length, closing };
}
/** The dictionary often starts its meaning halfway through a remark on the word's origin: "akin to κόπτω); manure". */
function wholeBrackets(text) {
  const { opening, closing } = strayBrackets(text);
  if (closing < 0) return text + ')'.repeat(opening);
  const before = [...text].slice(0, closing).join('');
  let after = [...text].slice(closing + 1).join('');
  if (!/\p{L}/u.test(after)) return wholeBrackets(before);
  if (!/^\s*([;,]|or\b)/.test(after) && after.includes(';')) after = after.slice(after.indexOf(';'));
  return wholeBrackets(after.replace(/^[\s;,]+/, '').replace(/^which uses [^;]*;\s*/, '').replace(/^(i\.e\.|or|and)\s+/, ''));
}
const greek = readFileSync(greekPath, 'utf8');
const greekWords = new Map([...greek.matchAll(/<entry strongs="0*(\d+)">(.*?)<\/entry>/gs)]
  .map(([, number, body]) => [number, attribute(body.match(/<greek\b[^>]*\/>/)?.[0], 'unicode').normalize('NFC')]));
const meaningOf = (raw) => wholeBrackets(curly(tidy(unescape(raw
  .replace(/<greek\b[^>]*unicode="([^"]*)"[^>]*\/>/g, '$1')
  .replace(/<strongsref\b[^>]*language="GREEK"[^>]*strongs="0*(\d+)"[^>]*\/>/g, (_, number) => greekWords.get(number) ?? '')
  .replace(/<strongsref\b[^>]*\/>/g, '')
  // The source breaks its slanted words where its lines broke.
  .replace(/(\p{L})<\/hi>\s*<hi>(?=\p{L})/gu, '$1 ')
  .replace(/<pronunciation\b[^>]*\/>/g, '')
  .replace(/<[^>]+>/g, '')))
  .replace(/[{}]/g, '')
  .replace(/\(techn\.\)/g, 'technically')
  .replace(/\bgenitive case (?=or|\(|\b[a-z])/g, 'generally ')
  // How a word differs from another, and its forms, are for a grammar.
  .replace(/\s*\([^()]*\b(whereas|differing from|compare|implied|distinguished from)\b[^()]*\)/g, '')
  .replace(/^(so )?(also|and) [^;]*\b(participle|case) [^;]*;\s*/, '')
  .replace(/\b(properly|figuratively|by implication|specially|by extension), i\.e\. /g, '$1, ')
  .replace(/\s*\([^()]*\b(sexual|sexually|copulation|prostitution|Orientals)\b[^()]*\)/g, '')
  .replace(/\s*\((?:used |only )?(?:in|with|of|very|literal(?:ly)?|figuratively|direct|properly|transitive(?:ly)?|intransitive(?:ly)?)\b[^()]*\b(?:applications?|figurative(?:ly)?|latitude|literally|remote|senses?|intransitive(?:ly)?|causative(?:ly)?)\b[^()]*\)/g, '')
  .replace(/^another form for [^;]*;\s*/, '')
  .replace(/\(\s*\)/g, '')
  .replace(/\s+([,;.:)])/g, '$1')
  .replace(/"([^"]*)"/g, '“$1”')
  .replace(/^[:;,.\s]+/, '')
  .replace(/[;,.\s]+$/, '')));

/** Where the dictionary keeps a meaning after the word's origin: "of uncertain affinity; a deity, especially". */
const ORIGIN = /^(from|of|a|an|the|as|feminine|neuter|masculine|probably|perhaps|apparently|akin|plural|prolonged|adverb)\b.*?;\s*/;

const lexicon = new Map();
for (const [, number, body] of greek.matchAll(/<entry strongs="0*(\d+)">(.*?)<\/entry>/gs)) {
  const word = body.match(/<greek\b[^>]*\/>/)?.[0];
  if (!word) continue;
  lexicon.set(`G${number}`, {
    word: attribute(word, 'unicode').normalize('NFC'),
    sound: attribute(word, 'translit').normalize('NFC'),
    meaning: REWORDED[`G${number}`] ?? meaningOf(body.match(/<strongs_def>(.*?)<\/strongs_def>/s)?.[1]
      ?? tidy(body.match(/<strongs_derivation>(.*?)<\/strongs_derivation>/s)?.[1] ?? '').replace(ORIGIN, '')),
  });
}
const hebrew = readFileSync(hebrewPath, 'utf8');
for (const [, number, body] of hebrew.matchAll(/<div type="entry" n="(\d+)">(.*?)<\/div>/gs)) {
  const word = body.match(/<w\b[^>]*>/)?.[0];
  if (!word) continue;
  const explained = body.match(/<note type="explanation">(.*?)<\/note>/s)?.[1] ?? '';
  lexicon.set(`H${number}`, {
    word: attribute(word, 'lemma').normalize('NFC'),
    sound: attribute(word, 'xlit').normalize('NFC'),
    meaning: REWORDED[`H${number}`] ?? meaningOf(explained),
  });
}

// ─── Linked passages ─────────────────────────────────────────────────────────

const OSIS = ('Gen Exod Lev Num Deut Josh Judg Ruth 1Sam 2Sam 1Kgs 2Kgs 1Chr 2Chr Ezra Neh Esth Job Ps Prov Eccl Song Isa Jer Lam Ezek Dan Hos Joel Amos Obad Jonah Mic Nah Hab Zeph Hag Zech Mal '
  + 'Matt Mark Luke John Acts Rom 1Cor 2Cor Gal Eph Phil Col 1Thess 2Thess 1Tim 2Tim Titus Phlm Heb Jas 1Pet 2Pet 1John 2John 3John Jude Rev').split(' ');
const bookOf = new Map(OSIS.map((name, index) => [name, index + 1]));
const fromOsis = (reference) => {
  const [book, chapter, verse] = reference.split('.');
  if (!bookOf.has(book)) throw new Error(`Unknown book ${book}`);
  return verseId(bookOf.get(book), Number(chapter), Number(verse));
};
const links = new Map();
for (const line of readFileSync(linksPath, 'utf8').split('\n').slice(1)) {
  const [from, to, votes] = line.trim().split('\t');
  if (!to || Number(votes) < 1) continue;
  const id = fromOsis(from);
  const [start, end = start] = to.split('-').map(fromOsis);
  if (!known.has(id) || !known.has(start) || !known.has(end) || end < start || Math.floor(start / 1e6) !== Math.floor(end / 1e6)) continue;
  if (start - id <= BESIDE && id - end <= BESIDE) continue;
  links.set(id, [...(links.get(id) ?? []), { start, end, votes: Number(votes) }]);
}

// ─── Write ───────────────────────────────────────────────────────────────────

mkdirSync(dirname(OUT), { recursive: true });
rmSync(OUT, { force: true });
const out = new DatabaseSync(OUT);
out.exec(`
  PRAGMA page_size = 4096;
  PRAGMA journal_mode = DELETE;
  CREATE TABLE links (id INTEGER PRIMARY KEY, passages TEXT NOT NULL);
  CREATE TABLE notes (id INTEGER PRIMARY KEY, notes TEXT NOT NULL);
  CREATE TABLE words (id INTEGER PRIMARY KEY, words TEXT NOT NULL);
  CREATE TABLE lexicon (strong TEXT PRIMARY KEY, word TEXT NOT NULL, sound TEXT NOT NULL, meaning TEXT NOT NULL,
    count INTEGER NOT NULL, renderings TEXT NOT NULL, verses TEXT NOT NULL) WITHOUT ROWID;
  BEGIN;
`);
const addLinks = out.prepare('INSERT INTO links VALUES (?, ?)');
for (const [id, list] of [...links].sort(([a], [b]) => a - b)) {
  const best = list.sort((a, b) => b.votes - a.votes || a.start - b.start).slice(0, MOST_LINKS);
  addLinks.run(id, best.map(({ start, end }) => (end > start ? `${start}-${end}` : `${start}`)).join(' '));
}
const addNotes = out.prepare('INSERT INTO notes VALUES (?, ?)');
for (const [id, notes] of verseNotes) addNotes.run(id, JSON.stringify(notes));
const addWords = out.prepare('INSERT INTO words VALUES (?, ?)');
for (const [id, words] of verseWords) addWords.run(id, words);
const addEntry = out.prepare('INSERT INTO lexicon VALUES (?, ?, ?, ?, ?, ?, ?)');
let missing = 0;
const unsuited = [];
// The source has the wrong vowels here.
Object.assign(lexicon.get('H2617'), { word: 'חֶסֶד'.normalize('NFC'), sound: 'cheçed' });
for (const [strong, use] of [...uses].sort(([a], [b]) => (a < b ? -1 : 1))) {
  const entry = lexicon.get(strong);
  if (!entry) { missing += 1; continue; }
  if (NOT_SHOWN.test(entry.meaning) || DAMAGED.test(entry.meaning)) unsuited.push(`${strong}: ${entry.meaning}`);
  const said = [...use.said].sort(([, a], [, b]) => b.length - a.length);
  // "My" says nothing about a noun, but it is what a word for "I" means.
  const small = said.filter(([lower]) => AROUND.has(lower)).reduce((sum, [, all]) => sum + all.length, 0);
  const isSmallWord = small * 2 > use.count;
  const renderings = said
    // One odd rendering among hundreds is noise. Of a rare word it may be the verse that matters.
    .filter(([lower, all], index) => index === 0 || ((all.length > 1 || use.count <= FEW_USES) && (isSmallWord || !AROUND.has(lower))))
    .slice(0, MOST_RENDERINGS)
    // Most words have a capital only where a sentence starts. A name nearly always has one.
    .map(([lower, all]) => [all.filter((said) => said === lower).length * 10 > all.length ? lower : all.find((said) => said !== lower) ?? lower, all.length]);
  let before = 0;
  const verses = [...use.verses].sort((a, b) => a - b).map((id) => { const step = id - before; before = id; return step.toString(36); });
  addEntry.run(strong, entry.word, entry.sound, entry.meaning, use.count, JSON.stringify(renderings), verses.join(' '));
}
out.exec('COMMIT; VACUUM;');
out.close();
if (unsuited.length > 0) throw new Error(`Give these a meaning of our own in bible-study-meanings.mjs:\n${unsuited.join('\n')}`);

console.log({ ...tally, versesWithWords: verseWords.size, versesWithLinks: links.size, versesWithNotes: verseNotes.size, words: uses.size, notInDictionary: missing, megabytes: (statSync(OUT).size / 1e6).toFixed(1) });
