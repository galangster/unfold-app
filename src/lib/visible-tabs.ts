import { Spacing } from '@/constants/spacing';

/**
 * Tabs the custom bar actually draws. (you) is href:null and is not listed.
 * Tab layout, onboarding spotlight math, and compact-width fitting all read
 * this list so a sixth tab cannot drift the divisor again.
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

/**
 * Horizontal inset of the custom tab bar. Tightened from Spacing['6'] so five
 * labels fit compact widths before type is reduced. Onboarding uses the same
 * value so the spotlight stays aligned.
 */
export const TAB_BAR_HORIZONTAL_PADDING = Spacing['2'];

/** Tab labels never grow past this, however wide the bar is. */
const TAB_LABEL_MAX_SCALE = 1.2;
/** "Companion", the longest title, at its normal size, with a little air. */
const LONGEST_TAB_TITLE_WIDTH = 67;

/**
 * How far tab labels may grow with Dynamic Type before the longest title would
 * be cut. All five share it, so no tab looks smaller than the next.
 */
export function tabLabelMaxScale(barWidth: number): number {
  const tabWidth = (barWidth - TAB_BAR_HORIZONTAL_PADDING * 2) / VISIBLE_TAB_COUNT;
  return Math.min(TAB_LABEL_MAX_SCALE, Math.max(1, tabWidth / LONGEST_TAB_TITLE_WIDTH));
}

/**
 * Vertical insets of the tab row. Onboarding subtracts them from the measured
 * row so the tabs spotlight hugs the icons and labels.
 */
export const TAB_BAR_ROW_PADDING_TOP = Spacing['2'];

export function tabBarRowPaddingBottom(bottomInset: number): number {
  return Math.max(bottomInset, 8);
}

export function isVisibleTabGroup(name: string): name is VisibleTabGroup {
  return (VISIBLE_TAB_GROUPS as readonly string[]).includes(name);
}

export function titleForVisibleTab(name: string): string | undefined {
  return isVisibleTabGroup(name) ? VISIBLE_TAB_TITLES[name] : undefined;
}
