import { isVisibleTabGroup } from '@/lib/visible-tabs';

/**
 * The tab to light. You has no tab, so You and the pages inside it keep a tab
 * lit: the one the page says it was opened from, or else the last one the
 * reader was in. A link that lands straight in You lights none.
 */
export function litTabGroup(focused: string, openedFrom: string | undefined, lastVisible?: string): string {
  if (isVisibleTabGroup(focused)) return focused;
  if (openedFrom && isVisibleTabGroup(openedFrom)) return openedFrom;
  return lastVisible ?? focused;
}
