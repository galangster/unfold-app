/** Which days hold writing, and which older page to open again today. All of it stays on the phone. */
import type { JournalEntry, Note } from '@/lib/store';
import { entryWords } from '@/lib/journal-words';
import { isBlank, plainNoteWords } from '@/lib/note-html';
import { englishDate } from './english-date';

const DAY_MS = 86_400_000;
const WEEK = 7;

const dayStart = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());
/** Whole calendar days, whatever the clocks did in between. */
const daysBetween = (from: Date, to: Date) => Math.round((dayStart(to).getTime() - dayStart(from).getTime()) / DAY_MS);

export interface WrittenDay {
  key: string;
  /** "W" */
  initial: string;
  /** "Wednesday" */
  weekday: string;
  isToday: boolean;
  /** What was written that day. An entry comes before a note. */
  entryId?: string;
  noteId?: string;
}

/** The last seven days, today last. */
export function lastSevenDays(entries: readonly JournalEntry[], notes: readonly Note[], now: Date): WrittenDay[] {
  const today = dayStart(now);
  const days = Array.from({ length: WEEK }, (_, index): WrittenDay => {
    const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() - (WEEK - 1 - index));
    const weekday = englishDate(date, { weekday: 'long' });
    return { key: `${date.getMonth() + 1}-${date.getDate()}`, initial: weekday[0], weekday, isToday: index === WEEK - 1 };
  });
  const dayOf = (iso: string) => days[WEEK - 1 - daysBetween(new Date(iso), now)];
  const written = entries.filter(entryWords);
  // Coming back to an older page is writing too, but a day opens its own page first.
  for (const dateOf of [(entry: JournalEntry) => entry.createdAt, (entry: JournalEntry) => entry.updatedAt]) {
    for (const entry of written) {
      const day = dayOf(dateOf(entry));
      if (day && !day.entryId) day.entryId = entry.id;
    }
  }
  for (const note of notes) {
    const day = dayOf(note.createdAt);
    if (day && !day.noteId && pageWords({ kind: 'note', note })) day.noteId = note.id;
  }
  return days;
}

/** "Wednesday evening" */
export function partOfDay(now: Date): string {
  const hour = now.getHours();
  // One in the morning still belongs to the night before.
  const day = hour < 5 ? new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1) : now;
  const weekday = englishDate(day, { weekday: 'long' });
  if (hour < 5 || hour >= 21) return `${weekday} night`;
  if (hour < 12) return `${weekday} morning`;
  return `${weekday} ${hour < 17 ? 'afternoon' : 'evening'}`;
}

/** Whether anything was written on this page today. */
export const isFromToday = (page: { createdAt: string; updatedAt: string }, now: Date) =>
  [page.createdAt, page.updatedAt].some((iso) => daysBetween(new Date(iso), now) === 0);

/** Something written: a page of the journal, or a note. */
export type WrittenPage = { kind: 'entry'; entry: JournalEntry } | { kind: 'note'; note: Note };

export type LookBackPage = WrittenPage & {
  words: string;
  /** "A month ago" */
  when: string;
};

/** A note is replaced when it changes, so its words are read once. */
const noteWords = new WeakMap<Note, string>();

/** The words a page is known by: an entry's first, a note's own or its name. */
export function pageWords(page: WrittenPage): string {
  if (page.kind === 'entry') return entryWords(page.entry);
  const { note } = page;
  const known = noteWords.get(note);
  if (known !== undefined) return known;
  const body = plainNoteWords(note.content).replace(/\s+/g, ' ').trim();
  const title = note.title.trim();
  const words = !isBlank(body) ? body : isBlank(title) ? '' : title;
  noteWords.set(note, words);
  return words;
}

/** When a page was begun, then when an entry was last written in. A note's own date also moves when it is filed or starred. */
export const pageDates = (page: WrittenPage): string[] => (
  page.kind === 'entry' ? [page.entry.createdAt, page.entry.updatedAt] : [page.note.createdAt]
);

/** Every page with words on it. */
export function writtenPages(entries: readonly JournalEntry[], notes: readonly Note[]): WrittenPage[] {
  return [
    ...entries.map((entry): WrittenPage => ({ kind: 'entry', entry })),
    ...notes.map((note): WrittenPage => ({ kind: 'note', note })),
  ].filter(pageWords);
}

/** Too few words to be worth reading again. */
const FEWEST_LETTERS = 24;
const NUMBERS = ['', 'A', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven'];
const ago = (count: number, unit: string) => `${NUMBERS[count] ?? count} ${unit}${count === 1 ? '' : 's'} ago`;

/** How long ago, in the largest unit that fits. */
function howLongAgo(date: Date, now: Date): string {
  const months = (now.getFullYear() - date.getFullYear()) * 12 + now.getMonth() - date.getMonth()
    - (now.getDate() < date.getDate() ? 1 : 0);
  if (months >= 12) return ago(Math.floor(months / 12), 'year');
  if (months >= 1) return ago(months, 'month');
  return ago(Math.max(1, Math.floor(daysBetween(date, now) / WEEK)), 'week');
}

/**
 * One older page for today: from this day in an earlier year, else this day in
 * an earlier month, else one that changes each day. Nothing from the last week.
 */
export function pickLookBack(entries: readonly JournalEntry[], notes: readonly Note[], now: Date): LookBackPage | null {
  const pages = writtenPages(entries, notes).flatMap((page) => {
    const date = new Date(pageDates(page)[0]);
    const words = pageWords(page);
    return words.length >= FEWEST_LETTERS && daysBetween(date, now) >= WEEK ? [{ page, words, date }] : [];
  }).sort((a, b) => a.date.getTime() - b.date.getTime());
  if (pages.length === 0) return null;
  const sameDate = pages.filter(({ date }) => date.getDate() === now.getDate());
  const picked = sameDate.find(({ date }) => date.getMonth() === now.getMonth())
    ?? sameDate[0]
    ?? pages[Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / DAY_MS) % pages.length];
  return { ...picked.page, words: picked.words, when: howLongAgo(picked.date, now) };
}
