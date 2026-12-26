/** The pages a copy of the journal holds. */
import { SOAP_FIELDS, SOAP_NAMES } from '@/lib/journal-entry-state';
import { noteBlocks, plainBlocks, type NoteBlock } from '@/lib/note-blocks';
import { isBlank } from '@/lib/note-html';
import { howAnswered } from '@/lib/prayers';
import type { Devotional, JournalEntry, Note } from '@/lib/store';

export interface ExportedPage {
  date: Date;
  title?: string;
  /** Where it came from: "Day 3 of Ruth", or a note's verses and tags. */
  origin: string;
  blocks: NoteBlock[];
}

const heading = (text: string): NoteBlock => ({ kind: 'heading', level: 1, runs: [{ text }] });
const BULLET = { mark: '•', depth: 0 };

/** All an entry holds, in the order its own page shows it. */
function entryBlocks(entry: JournalEntry): NoteBlock[] {
  const part = (title: string, words: string | undefined) => (words && !isBlank(words) ? [heading(title), ...plainBlocks(words)] : []);
  const prayers = (entry.prayerRequests ?? []).filter(({ text }) => !isBlank(text));
  return [
    ...plainBlocks(entry.content),
    ...SOAP_FIELDS.flatMap((field) => part(SOAP_NAMES[field], entry.soapResponses?.[field])),
    ...(entry.questionResponses ?? []).flatMap(({ question, response }) => part(question, response)),
    ...(prayers.length > 0 ? [heading('Prayer requests')] : []),
    ...prayers.map((prayer): NoteBlock => {
      const how = howAnswered(prayer);
      return {
        kind: 'paragraph',
        item: BULLET,
        runs: [{ text: prayer.text }, ...(prayer.isAnswered ? [{ text: how ? ` (answered: ${how})` : ' (answered)', italic: true }] : [])],
      };
    }),
  ];
}

/** A note counts with a name, a verse or a tag alone, though it has no words. */
const isKept = ({ title, scriptureRefs, tags }: Note, blocks: readonly NoteBlock[]) => (
  blocks.length > 0 || !isBlank(title) || scriptureRefs.length > 0 || tags.length > 0
);

/** Whether there is anything to export. It stops at the first page that holds something. */
export const hasPages = (entries: readonly JournalEntry[], notes: readonly Note[]) => (
  entries.some((entry) => entryBlocks(entry).length > 0) || notes.some((note) => isKept(note, noteBlocks(note.content)))
);

/** Everything written, the oldest page first, as a journal is read. */
export function exportedPages(entries: readonly JournalEntry[], notes: readonly Note[], devotionals: readonly Devotional[]): ExportedPage[] {
  // A page whose date is damaged still holds words, and stands first.
  const time = ({ date }: ExportedPage) => date.getTime() || 0;
  const series = new Map(devotionals.map((devotional) => [devotional.id, devotional]));
  const pages: ExportedPage[] = [];
  for (const entry of entries) {
    const blocks = entryBlocks(entry);
    if (blocks.length === 0) continue;
    const { dayNumber } = entry;
    const from = series.get(entry.devotionalId);
    pages.push({
      date: new Date(entry.createdAt),
      title: from?.days.find((day) => day.dayNumber === dayNumber)?.title,
      origin: from ? `Day ${dayNumber} of ${from.title}` : `Day ${dayNumber}`,
      blocks,
    });
  }
  for (const note of notes) {
    const { createdAt, title, content, scriptureRefs, tags } = note;
    const blocks = noteBlocks(content);
    if (!isKept(note, blocks)) continue;
    pages.push({
      date: new Date(createdAt),
      title: isBlank(title) ? undefined : title.trim(),
      origin: ['Note', ...scriptureRefs.map(({ reference }) => reference), ...tags.map((tag) => `#${tag}`)].join(' · '),
      blocks,
    });
  }
  return pages.sort((a, b) => time(a) - time(b));
}
