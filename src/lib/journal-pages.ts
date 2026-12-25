/** Where a written page opens, and what it is called. */
import type { Href } from 'expo-router';
import { pageWords, type WrittenPage } from '@/lib/journal-days';
import type { Devotional } from '@/lib/store';

export function pageHref(page: WrittenPage): Href {
  return page.kind === 'entry'
    ? { pathname: '/(tabs)/(journal)/journal-detail', params: { entryId: page.entry.id } }
    : { pathname: '/(tabs)/(journal)/note-detail', params: { noteId: page.note.id } };
}

/** The reading a page answers, or a note's own name unless that is all its words. */
export function pageTitle(page: WrittenPage, devotionals: readonly Devotional[]): string | undefined {
  if (page.kind === 'note') {
    const title = page.note.title.trim();
    return title && title !== pageWords(page) ? title : undefined;
  }
  const { devotionalId, dayNumber } = page.entry;
  return devotionals.find(({ id }) => id === devotionalId)?.days.find((day) => day.dayNumber === dayNumber)?.title;
}
