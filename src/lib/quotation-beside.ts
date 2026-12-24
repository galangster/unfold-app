/** A quotation on either side of its reference, with only a few plain words between. */
const QUOTE_BEFORE = /[“"]([^“”"]+)[”"][\s—–(.,;:-]*$/;
const QUOTE_AFTER = /^[^“”".!?]{0,24}[“"]([^“”"]+)[”"]/;

/** The quotation that a reference in running text belongs to. */
export function quotationBeside(before: string, after: string): string | null {
  return before.match(QUOTE_BEFORE)?.[1] ?? after.match(QUOTE_AFTER)?.[1] ?? null;
}
