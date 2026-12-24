/** A quotation on either side of its reference, with only a few plain words between. */
const QUOTE_BEFORE = /[“"]([^“”"]+)[”"][\s—–(.,;:-]*$/;
const QUOTE_AFTER = /^[^“”".!?]{0,24}[“"]([^“”"]+)[”"]/;

/** Abbreviations keep their capitals, so "amp" and "net" stay ordinary words. */
const BIBLE_ABBREVIATION = /\b(?:BSB|KJV|NKJV|WEB|NIV|ESV|NLT|NASB|NRSV(?:ue)?|RSV|ASV|CSB|HCSB|AMP|NET|NABRE|GNT|CEV|MSG|LSB|YLT)\b/;
const BIBLE_NAME = /\b(?:King James|Berean|World English Bible|New International|English Standard|New Living|New American|Christian Standard|Revised Standard|(?:Version|Translation) of the Bible)\b/i;

/** Whether the writer already says which Bible the words are from. A second label could repeat it or contradict it. */
export function namesABible(text: string): boolean {
  return BIBLE_ABBREVIATION.test(text) || BIBLE_NAME.test(text);
}

/** The quotation that a reference in running text belongs to, unless the text names its Bible itself. */
export function quotationBeside(before: string, after: string): string | null {
  if (namesABible(before) || namesABible(after)) return null;
  return before.match(QUOTE_BEFORE)?.[1] ?? after.match(QUOTE_AFTER)?.[1] ?? null;
}
