/**
 * Which tab stack a shared screen opens in.
 *
 * Screens mounted in more than one tab group receive their host tab as a
 * STATIC prop from the route file; they never infer the host at runtime.
 * Runtime inference via useSegments() is not available here: series-detail's
 * render tests mock expo-router with only useRouter and useLocalSearchParams.
 */
export type TabGroup = '(today)' | '(study)' | '(you)';

export type SharedScreen =
  | 'series-detail'
  | 'past-devotionals'
  | 'reading'
  | 'day-menu'
  | 'journal'
  | 'journal-detail'
  | 'prayers'
  | 'your-sky';

/** Tab groups that actually contain a file route for each shared screen. */
const SHARED_SCREEN_HOSTS: Readonly<Record<SharedScreen, ReadonlySet<TabGroup>>> = {
  'series-detail': new Set<TabGroup>(['(today)', '(study)', '(you)']),
  'past-devotionals': new Set<TabGroup>(['(today)', '(study)', '(you)']),
  reading: new Set<TabGroup>(['(today)', '(study)']),
  'day-menu': new Set<TabGroup>(['(today)', '(study)']),
  journal: new Set<TabGroup>(['(today)', '(study)']),
  'journal-detail': new Set<TabGroup>(['(today)', '(study)']),
  prayers: new Set<TabGroup>(['(today)', '(study)']),
  'your-sky': new Set<TabGroup>(['(today)', '(study)', '(you)']),
};

/** Where a screen opens when the requested host does not mount it. */
const CANONICAL_HOST: Readonly<Record<SharedScreen, TabGroup>> = {
  'series-detail': '(you)',
  'past-devotionals': '(you)',
  reading: '(today)',
  'day-menu': '(today)',
  journal: '(today)',
  'journal-detail': '(today)',
  prayers: '(today)',
  'your-sky': '(you)',
};

export function resolveStackRoute(
  hostTab: TabGroup | undefined,
  screen: SharedScreen,
): string {
  const host =
    hostTab && SHARED_SCREEN_HOSTS[screen].has(hostTab)
      ? hostTab
      : CANONICAL_HOST[screen];
  return `/(tabs)/${host}/${screen}`;
}

/** The same for a page the Journal tab has too: opened from there, it stays there. */
export function resolveJournalRoute(segments: readonly string[], hostTab: TabGroup | undefined, screen: 'journal-detail' | 'prayers'): string {
  return segments.includes('(journal)') ? `/(tabs)/(journal)/${screen}` : resolveStackRoute(hostTab, screen);
}
