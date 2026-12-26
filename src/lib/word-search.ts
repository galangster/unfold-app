/** Finding typed words in what the reader wrote or saved, and the parts to light. */

const ACCENTED = /[\u00c0-\u024f\u0370-\u03ff\u1e00-\u1fff]/g;
/** Letters whose stroke or missing dot is no accent to take off. */
const OTHER: Record<string, string> = { đ: 'd', Đ: 'd', ı: 'i', ł: 'l', Ł: 'l', ø: 'o', Ø: 'o' };
const plainQuotes = (text: string) => text.replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"');

/** An accent is part of its letter, however it was typed. */
const whole = (text: string) => text.normalize('NFC');

/** Small letters without accents or curly quotes. It is as long as the whole text, so places in one are places in the other. */
export const foldWords = (text: string) => (
  plainQuotes(whole(text)).replace(ACCENTED, (letter) => OTHER[letter] ?? letter.normalize('NFD')[0]).toLowerCase()
);

const typed = (query: string) => foldWords(query).trim().replace(/\s+/g, ' ');

/** Whether every word that was typed is in a text, in any order. For many texts: the query is folded once, and each text comes folded. */
export function findsWords(query: string): (folded: string) => boolean {
  const words = typed(query).split(' ');
  return (folded) => words.every((word) => folded.includes(word));
}

/** Whether any word that was typed is in the text. The text comes folded. */
export function holdsAWord(folded: string, query: string): boolean {
  return typed(query).split(' ').some((word) => folded.includes(word));
}

/** Where the typed words are in a whole text: all of them together if they stand so, else each by itself. */
function findWords(text: string, query: string): { start: number; end: number }[] {
  const phrase = typed(query);
  if (!phrase) return [];
  const folded = foldWords(text);
  const wanted = folded.includes(phrase) ? [phrase] : phrase.split(' ').sort((a, b) => b.length - a.length);
  const pattern = new RegExp(wanted.map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'g');
  return [...folded.matchAll(pattern)].map((found) => ({ start: found.index, end: found.index + found[0].length }));
}

/** The text cut where the light goes on and off. */
export function litParts(written: string, query: string): { text: string; lit: boolean }[] {
  const text = whole(written);
  const parts: { text: string; lit: boolean }[] = [];
  let from = 0;
  for (const { start, end } of findWords(text, query)) {
    if (start > from) parts.push({ text: text.slice(from, start), lit: false });
    parts.push({ text: text.slice(start, end), lit: true });
    from = end;
  }
  if (from < text.length) parts.push({ text: text.slice(from), lit: false });
  return parts;
}

const LEAD = 32;
const LENGTH = 200;

/** The words around the first match, on one line. Null when none is in the text. */
export function wordsAround(written: string, query: string): string | null {
  const text = whole(written);
  const [first] = findWords(text, query);
  if (!first) return null;
  let start = Math.max(0, first.start - LEAD);
  if (start > 0) start = Math.min(first.start, text.indexOf(' ', start) + 1 || first.start);
  let end = Math.max(first.end, start + LENGTH);
  if (end < text.length) {
    const space = text.lastIndexOf(' ', end);
    if (space >= first.end) end = space;
    // Without a space to cut at, no character is cut in half.
    else if (/[\uD800-\uDBFF]/.test(text[end - 1])) end += 1;
  }
  return `${start > 0 ? '…' : ''}${text.slice(start, end)}${end < text.length ? '…' : ''}`;
}
