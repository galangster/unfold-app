import { isVisibleTabGroup } from '@/lib/visible-tabs';

/**
 * The tab to light. You has no tab, so a page there that was opened from
 * another tab, and goes back to it, keeps that tab lit.
 */
export function litTabGroup(focused: string, openedFrom: string | undefined): string {
  return isVisibleTabGroup(focused) ? focused : openedFrom ?? focused;
}
