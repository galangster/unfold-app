import { SOAP_FIELDS } from './journal-entry-state';
import { entryTexts } from './journal-words';
import { escapeHtml } from './note-html';
import { parkNote, type DeletedNote } from './note-merge';
import type { Devotional, JournalEntry, Note } from './store';

const SOAP_NAMES = { scripture: 'Scripture', observation: 'Observation', application: 'Application', prayer: 'Prayer' } as const;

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
  const prayers = entry.prayerRequests?.map(({ text }) => text).join('\n');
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

/** Puts the written pages of a deleted series in Recently Deleted. */
export function parkJournalPages(
  deletedNotes: DeletedNote[],
  entries: readonly JournalEntry[],
  series: Devotional | undefined,
  deletedAt: string,
): DeletedNote[] {
  return entries
    .filter((entry) => entryTexts(entry).length > 0)
    .reduce((parked, entry) => parkNote(parked, { note: pageAsNote(entry, series), deletedAt }), deletedNotes);
}
