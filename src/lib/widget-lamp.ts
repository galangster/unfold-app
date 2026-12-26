import { BOOK_BY_ID, citationBookName } from './bible-constants';
import type { BibleReadingPosition, Devotional } from './store';
import type { WidgetSharedProps } from './widget-timeline';

/** What the widget "The lamp" is sent. */
export type LampProps = {
  /** Today's reading, or what stands in its place. */
  title: string;
  /** What that is. */
  note: string;
  /** Today's reading is still to come, so the light stands at Today and not at the Bible. */
  isReadingOpen: boolean;
  /** Where the reader stopped in the Bible. Missing until they have opened it. */
  leftOff?: { chapter: string; verse: string; url: string };
  /** The reader is through the welcome, so the roads may lead past it. */
  canOpen: boolean;
};

/** `shared` is one entry of the timeline that the other widgets get too. */
export function lampProps(
  shared: Pick<WidgetSharedProps, 'dayTitle' | 'dayNumber' | 'scriptureReference' | 'seriesReadToday' | 'isSeriesDone'>,
  {
    devotional,
    position,
    canOpen,
  }: {
    devotional: Devotional | null | undefined;
    position: Pick<BibleReadingPosition, 'bookId' | 'chapter' | 'verse'> | null;
    canOpen: boolean;
  },
): LampProps {
  const { dayNumber, seriesReadToday, isSeriesDone } = shared;
  // A reader who went back to a skipped day may have read the one after it already.
  const isKept = devotional?.days?.find((day) => day.dayNumber === dayNumber)?.isRead === true;
  const isReadingOpen = dayNumber > 0 && !seriesReadToday && !isSeriesDone && !isKept;
  const leftOff = position && placeInBible(position);
  return {
    title: shared.dayTitle,
    note: seriesReadToday ? 'Read today' : isReadingOpen && shared.scriptureReference !== '' ? 'Today’s reading' : 'Today',
    isReadingOpen,
    canOpen,
    // iOS stores the props as a property list, which has no null.
    ...(leftOff && { leftOff }),
  };
}

function placeInBible({ bookId, chapter, verse = 1 }: Pick<BibleReadingPosition, 'bookId' | 'chapter' | 'verse'>): LampProps['leftOff'] {
  const book = BOOK_BY_ID[bookId];
  if (!book) return undefined;
  const name = `${citationBookName(book.name)} ${chapter}`;
  return {
    chapter: name,
    verse: `${name}:${verse}`,
    url: `unfold://(tabs)/(bible)/reader?bookId=${bookId}&chapter=${chapter}&verse=${verse}`,
  };
}
