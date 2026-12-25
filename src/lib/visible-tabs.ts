/**
 * The places the lamp leads to, left to right.
 */
export const VISIBLE_TAB_GROUPS = [
  '(today)',
  '(study)',
  '(bible)',
  '(ask)',
  '(journal)',
  '(you)',
] as const;

export type VisibleTabGroup = (typeof VISIBLE_TAB_GROUPS)[number];

/** User-facing titles. Internal group remains (study); the label is Devotional. */
export const VISIBLE_TAB_TITLES: Record<VisibleTabGroup, string> = {
  '(today)': 'Today',
  '(study)': 'Devotional',
  '(bible)': 'Bible',
  '(ask)': 'Companion',
  '(journal)': 'Journal',
  '(you)': 'You',
};

export const VISIBLE_TAB_COUNT = VISIBLE_TAB_GROUPS.length;

export function isVisibleTabGroup(name: string): name is VisibleTabGroup {
  return (VISIBLE_TAB_GROUPS as readonly string[]).includes(name);
}

export function titleForVisibleTab(name: string): string | undefined {
  return isVisibleTabGroup(name) ? VISIBLE_TAB_TITLES[name] : undefined;
}

/**
 * The params that open a tab at its first page with nothing under it. Going to
 * its `index` would keep pages that were opened there from other tabs. The
 * router takes each new object once, so every visit needs its own.
 */
export const atItsStart = () => ({ state: { index: 0, routes: [{ name: 'index' }] } });
