/** Longer than this, an opening is a paragraph and not a line. */
const LONGEST_LEAD = 110;

/**
 * An entry's opening line, which is set larger, and everything after it. The
 * two put together are the text as written, apart from the space between them.
 */
export function splitLead(text: string): { lead: string; rest: string } {
  const written = text.trim();
  const opening = /^[^\n]*?[.!?…]["'”’)]*(?=\s|$)|^[^\n]+/.exec(written)?.[0].trim() ?? '';
  if (!opening || opening.length > LONGEST_LEAD) return { lead: '', rest: written };
  return { lead: opening, rest: written.slice(opening.length).trim() };
}
