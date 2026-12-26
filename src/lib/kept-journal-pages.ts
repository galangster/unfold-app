import { SOAP_FIELDS, SOAP_NAMES } from './journal-entry-state';
import { entryTexts } from './journal-words';
import { escapeHtml } from './note-html';
import { DAYS_KEPT, parkNote, type DeletedNote } from './note-merge';
import type { Devotional, JournalEntry, Note } from './store';

/** Every line of the text as a paragraph. A blank line stays a blank line. */
const paragraphs = (text: string | undefined) => (text?.trim() ?? '')
  .split(/\r?\n/)
  .map((line) => (line.trim() ? `<p>${escapeHtml(line)}</p>` : '<p><br></p>'));

const under = (heading: string, text: string | undefined) => (
  text?.trim() ? [`<p><strong>${escapeHtml(heading)}</strong></p>`, ...paragraphs(text)] : []
);

/** A journal page as a note, so it can stay when its series goes. */
function pageAsNote(entry: JournalEntry, series: Devotional | undefined): Note {
  const day = series?.days.find((item) => item.dayNumber === entry.dayNumber);
  const from = [`Day ${entry.dayNumber}`, series?.title, day?.scriptureReference].filter(Boolean).join(' · ');
  // Also a line that was hidden, since nothing else of the page is left.
  const prayers = entry.prayerRequests?.flatMap((prayer) => [prayer.text, prayer.how]).filter(Boolean).join('\n');
  return {
    id: `journal_${entry.id}`,
    title: day?.title || `Day ${entry.dayNumber}`,
    content: [
      `<p><em>${escapeHtml(from)}</em></p>`,
      ...(entry.content.trim() ? paragraphs(entry.content) : []),
      ...(entry.questionResponses ?? []).flatMap(({ question, response }) => under(question, response)),
      ...SOAP_FIELDS.flatMap((field) => under(SOAP_NAMES[field], entry.soapResponses?.[field])),
      ...under('Prayers', prayers),
    ].join(''),
    createdAt: entry.createdAt,
    updatedAt: entry.updatedAt,
    category: 'general',
    tags: [],
    isFavorite: false,
    scriptureRefs: [],
  };
}

/** What a delete confirmation adds when the reader wrote in the series. */
export function keptPagesLine(entries: readonly JournalEntry[], devotionalId: string): string | null {
  return entries.some((entry) => entry.devotionalId === devotionalId && entryTexts(entry).length > 0)
    ? `What you wrote in its journal stays in your Notebook, under Recently deleted, for ${DAYS_KEPT} days.`
    : null;
}

/** Puts the written pages of a deleted series in Recently Deleted. */
export function parkJournalPages(
  deletedNotes: DeletedNote[],
  entries: readonly JournalEntry[],
  devotionals: readonly Devotional[],
  deletedAt: string,
): DeletedNote[] {
  return entries
    .filter((entry) => entryTexts(entry).length > 0)
    .reduce((parked, entry) => parkNote(parked, {
      note: pageAsNote(entry, devotionals.find(({ id }) => id === entry.devotionalId)), deletedAt,
    }), deletedNotes);
}
