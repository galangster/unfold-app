/** One search over everything in the journal: entries, notes and what was saved. All of it stays on the phone. */
import { pageWords, type WrittenPage } from '@/lib/journal-days';
import { entryTexts, entryWords } from '@/lib/journal-words';
import { filterSavedEntries, type SavedEntry } from '@/lib/saved-items';
import type { Devotional, JournalEntry, Note } from '@/lib/store';
import { findsWords, foldWords } from '@/lib/word-search';

export type JournalMatch = WrittenPage | { kind: 'saved'; saved: SavedEntry };

/** Entries and notes are replaced when they change, so each is folded once. */
const folded = new WeakMap<JournalEntry | Note, string>();

function pageText(page: WrittenPage): string {
  const source = page.kind === 'entry' ? page.entry : page.note;
  const known = folded.get(source);
  if (known !== undefined) return known;
  const text = foldWords((page.kind === 'entry'
    ? [...entryTexts(page.entry), ...(page.entry.questionResponses ?? []).map(({ question }) => question)]
    : [page.note.title, pageWords(page), ...page.note.tags, ...page.note.scriptureRefs.map(({ reference }) => reference)]
  ).join(' '));
  folded.set(source, text);
  return text;
}

/** A series is replaced when it or one of its days changes. */
const readings = new WeakMap<Devotional, Map<number, string>>();

/** The names of the day and the series an entry was written in. */
function readingText(devotional: Devotional | undefined, dayNumber: number): string {
  if (!devotional) return '  ';
  const days = readings.get(devotional) ?? new Map<number, string>();
  readings.set(devotional, days);
  const known = days.get(dayNumber);
  if (known !== undefined) return known;
  const day = devotional.days.find((item) => item.dayNumber === dayNumber);
  const text = foldWords(` ${day?.title ?? ''} ${devotional.title ?? ''}`);
  days.set(dayNumber, text);
  return text;
}

const pageDate = (page: WrittenPage) => Date.parse(page.kind === 'entry' ? page.entry.createdAt : page.note.updatedAt) || 0;

/** Everything the reader wrote, the latest first. A note is there as the notebook lists it, also when it is only a tag. */
export function writtenLatestFirst(entries: readonly JournalEntry[], notes: readonly Note[]): WrittenPage[] {
  return [
    ...entries.filter(entryWords).map((entry): WrittenPage => ({ kind: 'entry', entry })),
    ...notes.map((note): WrittenPage => ({ kind: 'note', note })),
  ].map((page) => ({ page, at: pageDate(page) })).sort((a, b) => b.at - a.at).map(({ page }) => page);
}

/** What the reader wrote, then what they saved. Before anything is typed, it is all they have written. */
export function searchJournal({ pages, saved, devotionals }: {
  pages: readonly WrittenPage[];
  saved: SavedEntry[];
  devotionals: readonly Devotional[];
}, query: string): readonly JournalMatch[] {
  if (!query.trim()) return pages;
  const series = new Map(devotionals.map((devotional) => [devotional.id, devotional]));
  const reading = (page: WrittenPage) => (
    page.kind === 'note' ? '' : readingText(series.get(page.entry.devotionalId), page.entry.dayNumber)
  );
  const matches = findsWords(query);
  return [
    ...pages.filter((page) => matches(pageText(page) + reading(page))),
    ...filterSavedEntries(saved, { source: 'all', type: 'all', query }).map((item): JournalMatch => ({ kind: 'saved', saved: item })),
  ];
}
