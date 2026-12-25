/**
 * The places the lamp leads to, left to right. (you) is href:null and is not listed.
 */
export const VISIBLE_TAB_GROUPS = [
  '(today)',
  '(study)',
  '(bible)',
  '(ask)',
  '(journal)',
] as const;

export type VisibleTabGroup = (typeof VISIBLE_TAB_GROUPS)[number];

/** User-facing titles. Internal group remains (study); the label is Devotional. */
export const VISIBLE_TAB_TITLES: Record<VisibleTabGroup, string> = {
  '(today)': 'Today',
  '(study)': 'Devotional',
  '(bible)': 'Bible',
  '(ask)': 'Companion',
  '(journal)': 'Journal',
};

export const VISIBLE_TAB_COUNT = VISIBLE_TAB_GROUPS.length;

export function isVisibleTabGroup(name: string): name is VisibleTabGroup {
  return (VISIBLE_TAB_GROUPS as readonly string[]).includes(name);
}

export function titleForVisibleTab(name: string): string | undefined {
  return isVisibleTabGroup(name) ? VISIBLE_TAB_TITLES[name] : undefined;
}
