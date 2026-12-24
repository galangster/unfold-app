/** A quotation on either side of its reference, with only a few plain words between. */
const QUOTE_BEFORE = /[“"]([^“”"]+)[”"][\s—–(.,;:-]*$/;
const QUOTE_AFTER = /^[^“”".!?]{0,24}[“"]([^“”"]+)[”"]/;

const BIBLE_ABBREVIATION = /\b(?:BSB|N?KJV|(?:NIV|ESV|NLT|NASB|CSB|NET)\d{2,4}|NIV|ESV|NLT|NASB|NRSV(?:ue)?|RSV|ASV|H?CSB|NABRE|GNT|CEV|LSB|YLT)\b/i;
/** These are ordinary words without their capitals. */
const BIBLE_ABBREVIATION_IN_CAPITALS = /\b(?:WEB|AMP|NET|MSG)\b/;
const BIBLE_NAME = /\b(?:King James|Berean|World English Bible|New International|English Standard|New Living|New American|Christian Standard|Revised Standard|(?:Version|Translation) of the Bible)\b/i;

/** Whether the writer already says which Bible the words are from. A second label could repeat it or contradict it. */
export function namesABible(text: string): boolean {
  return BIBLE_ABBREVIATION.test(text) || BIBLE_ABBREVIATION_IN_CAPITALS.test(text) || BIBLE_NAME.test(text);
}

/** The quotation that a reference in running text belongs to, unless the text names its Bible itself. */
export function quotationBeside(before: string, after: string): string | null {
  if (namesABible(before) || namesABible(after)) return null;
  return before.match(QUOTE_BEFORE)?.[1] ?? after.match(QUOTE_AFTER)?.[1] ?? null;
}
