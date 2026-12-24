import { lineToCarry } from './reading-ending';
import { pickHeldForDay, pickRememberThis, savedDayOf } from './remember-this';
import type { Devotional, Highlight } from './store';
import type { CopyVariation } from './variation-bag';

/** A line from a book, set under it on the shelf. It opens the day it is from. */
export interface ShelfLine {
  text: string;
  dayNumber: number;
  dayTitle: string;
  /** The reader's own mark, when the line is one. The reading opens at it. */
  highlightId?: string;
}

/**
 * What the reader marked comes first. Without marks, it is the line that a
 * finished day left to carry. One line holds for the day: what is marked or
 * read today joins tomorrow, unless there is nothing older of its kind.
 */
export function shelfLine(book: Pick<Devotional, 'id' | 'days'>, highlights: readonly Highlight[], today: CopyVariation): ShelfLine | null {
  const dayOf = (dayNumber: number) => book.days.find((day) => day.dayNumber === dayNumber);
  const marked = pickRememberThis(highlights.filter((mark) => mark.devotionalId === book.id && dayOf(mark.dayNumber)), [], today);
  if (marked?.kind === 'devotional') {
    const { id, dayNumber, highlightedText } = marked.highlight;
    return { text: highlightedText.replace(/\s+/g, ' ').trim(), dayNumber, dayTitle: dayOf(dayNumber)?.title ?? '', highlightId: id };
  }
  const day = pickHeldForDay(
    book.days.filter((item) => item.isRead && lineToCarry(item)).map((item) => ({
      pick: item,
      key: String(item.dayNumber).padStart(4, '0'),
      savedDay: savedDayOf(item.readAt ?? ''),
    })),
    today,
    `shelf-line|${book.id}`,
  );
  return day ? { text: lineToCarry(day), dayNumber: day.dayNumber, dayTitle: day.title } : null;
}
