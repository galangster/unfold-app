import { parseCitationSpans } from '@/lib/bible-constants';
import { getTodayReaderDayNumber } from '@/lib/devotional-day-access';
import { noteHeading } from '@/lib/note-html';
import { entryWords } from '@/lib/journal-words';
import type { useUnfoldStore } from '@/lib/store';

/**
 * What a reader already has with a place in the Bible: the readings that were
 * about it, what they wrote there, and their notes. Nothing here leaves the phone.
 */

type Kept = Pick<ReturnType<typeof useUnfoldStore.getState>, 'devotionals' | 'currentDevotionalId' | 'journalEntries' | 'notes'>;

interface Part {
  key: string;
  from: number;
  to: number;
  /** When it was, in milliseconds. 0 where nobody knows. */
  at: number;
}
export interface ReadingPart extends Part {
  kind: 'reading';
  devotionalId: string;
  dayNumber: number;
  title: string;
  series: string;
  /** Of the series being read now. */
  now: boolean;
  /** The day the reader is on. */
  today: boolean;
  /** What they wrote that day. */
  words?: string;
}
export interface NotePart extends Part { kind: 'note'; noteId: string; title: string }
export type StoryPart = ReadingPart | NotePart;

const timeOf = (at?: string) => (at && Date.parse(at)) || 0;
/** A citation of a whole chapter says nothing about one verse in it. A span to the chapter's end has no last verse to give. */
const versesOf = ({ verse, verseEnd, toChapterEnd }: { verse: number; verseEnd?: number; toChapterEnd?: boolean }) => ({ from: verse, to: toChapterEnd ? Infinity : verseEnd ?? verse });

const weight = (part: StoryPart) => (part.kind === 'note' ? 0 : part.today ? 2 : Number(part.now));

/**
 * Every part of the reader's story in one chapter, the reading of today first
 * and then the newest. While the journal is locked it holds none of their words.
 */
export function storyOfChapter(
  { devotionals, currentDevotionalId, journalEntries, notes }: Kept,
  bookId: number,
  chapter: number,
  { locked, now = new Date() }: { locked: boolean; now?: Date },
): StoryPart[] {
  const parts: StoryPart[] = [];
  for (const series of devotionals) {
    const isNow = series.id === currentDevotionalId;
    const todays = isNow ? getTodayReaderDayNumber(series, now) : null;
    for (const day of series.days) {
      // A day still to come stays a surprise. The first one opens without a reveal.
      if (!day.isRead && !(isNow && (day.isRevealed || day.dayNumber === 1))) continue;
      // The last day of a finished series stays its current one, and is not today's any more.
      const today = day.dayNumber === todays && (!day.isRead || new Date(timeOf(day.readAt)).toDateString() === now.toDateString());
      for (const span of parseCitationSpans(day.scriptureReference ?? '') ?? []) {
        if (span.bookId !== bookId || span.chapter !== chapter || span.verse === undefined) continue;
        const entry = locked ? undefined : journalEntries.find((one) => one.devotionalId === series.id && one.dayNumber === day.dayNumber);
        parts.push({
          kind: 'reading', key: `${series.id}:${day.dayNumber}:${span.verse}`, ...versesOf({ ...span, verse: span.verse }), now: isNow, today,
          at: timeOf(day.readAt) || (today ? now.getTime() : 0), devotionalId: series.id, dayNumber: day.dayNumber, title: day.title, series: series.title,
          words: (entry && entryWords(entry)) || undefined,
        });
      }
    }
  }
  for (const note of locked ? [] : notes) {
    for (const ref of note.scriptureRefs ?? []) {
      if (ref.bookId !== bookId || ref.chapter !== chapter || !ref.verse) continue;
      parts.push({ kind: 'note', key: `${note.id}:${ref.verse}`, from: ref.verse, to: ref.verseEnd ?? ref.verse, at: timeOf(note.createdAt), noteId: note.id, title: noteHeading(note).title });
    }
  }
  return parts.sort((a, b) => weight(b) - weight(a) || b.at - a.at);
}

const isIn = ({ from, to }: Part, verses: ReadonlySet<number>) => {
  for (const verse of verses) if (verse >= from && verse <= to) return true;
  return false;
};

/** The parts about these verses, each reading and each note once. */
export function storyOfVerses(parts: readonly StoryPart[], verses: ReadonlySet<number>): StoryPart[] {
  const told = new Set<string>();
  return parts.filter((part) => {
    const what = part.kind === 'note' ? part.noteId : `${part.devotionalId}:${part.dayNumber}`;
    if (told.has(what) || !isIn(part, verses)) return false;
    told.add(what);
    return true;
  });
}

export const todaysReading = (parts: readonly StoryPart[]): ReadingPart | undefined =>
  parts.find((part): part is ReadingPart => part.kind === 'reading' && part.today);

/** "today", "in June", "in June 2025". Nothing where the time is not known. */
export function whenOf(at: number, now = new Date()): string | null {
  if (!at) return null;
  const then = new Date(at);
  if (then.toDateString() === now.toDateString()) return 'today';
  const month = then.toLocaleDateString('en-US', { month: 'long' });
  return then.getFullYear() === now.getFullYear() ? `in ${month}` : `in ${month} ${then.getFullYear()}`;
}

/** The one line the verse tray has room for. The strongest two things, never a list. */
export function storyLine(parts: readonly StoryPart[], now = new Date()): string | null {
  const readings = parts.filter((part): part is ReadingPart => part.kind === 'reading');
  const current = readings.find((part) => part.now);
  const written = readings.find((part) => part.words);
  const first = current ? (current.today ? 'Today’s reading' : `In your reading, day ${current.dayNumber}`) : null;
  const wrote = written ? [first ? 'you wrote here' : 'You wrote here', whenOf(written.at, now)].filter(Boolean).join(' ') : null;
  if (first || wrote) return [first, wrote].filter(Boolean).join(' · ');
  const other = parts[0];
  if (!other) return null;
  return other.kind === 'note' ? `In your notes, ${other.title}` : ['You read this', whenOf(other.at, now)].filter(Boolean).join(' ');
}
