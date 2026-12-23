import type { Bookmark, Devotional, Highlight, JournalEntry } from '@/lib/store';

interface KeptThings {
  highlights: readonly Pick<Highlight, 'devotionalId'>[];
  bookmarks: readonly Pick<Bookmark, 'devotionalId'>[];
  journalEntries: readonly Pick<JournalEntry, 'devotionalId'>[];
}

const counted = (count: number, one: string, many: string) => (count > 0 ? [`${count} ${count === 1 ? one : many}`] : []);

/** What a finished series' page can truthfully say about it, from the reader's own records. */
export function finishedSeriesSummary(series: Pick<Devotional, 'id' | 'days'>, kept: KeptThings): {
  finished: string;
  /** Null when nothing was saved from this series. */
  kept: string | null;
  firstDay: number;
} {
  const read = series.days.flatMap((day) => {
    const time = Date.parse(day.readAt ?? '');
    return Number.isFinite(time) ? [time] : [];
  });
  const ended = read.length > 0
    ? new Date(Math.max(...read)).toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' })
    : null;
  const mine = (items: readonly { devotionalId?: string }[]) => items.filter((item) => item.devotionalId === series.id).length;
  const things = [
    ...counted(mine(kept.highlights), 'highlight', 'highlights'),
    ...counted(mine(kept.bookmarks), 'bookmark', 'bookmarks'),
    ...counted(mine(kept.journalEntries), 'journal entry', 'journal entries'),
  ];
  const list = things.length > 1 ? `${things.slice(0, -1).join(', ')} and ${things[things.length - 1]}` : things[0];
  return {
    finished: ended ? `You finished this series on ${ended}` : 'You finished this series',
    kept: list ? `You kept ${list} from it.` : null,
    firstDay: series.days.length > 0 ? Math.min(...series.days.map((day) => day.dayNumber)) : 1,
  };
}
