/**
 * Today follows the newest series the reader picked, on any device.
 *
 * The server writes only one series, the one started or continued last. When
 * that happened on another device, this phone used to keep Today on its own
 * series, whose next day never came. After a full sync this phone knows every
 * series and its dates, so it moves Today to the one the server writes.
 *
 * Only Today moves. The series it leaves is not paused from here: the device
 * where the reader chose does that, and a sync is no choice of the reader's.
 */
import { isSeriesComplete } from './book-of-seasons';
import { isConfirmedResumeOut } from './confirmed-series-resume';
import { isActiveSeriesCandidate, isStrictActiveSeriesWinner, type ActiveSeriesCandidate } from './devotional-active-selection';
import { isNewSeriesOnItsWay, isSeriesReplacementPending } from './series-replacement';
import { useUnfoldStore, type Devotional } from './store';
import { captureSyncSession } from './sync-session-fence';

let holds = 0;

/**
 * Keeps Today where it is while the reader decides about a switch, from the
 * question to the answer: moving Today then would cancel the newer choice.
 * Returns the release.
 */
export function holdToday(): () => void {
  holds += 1;
  let held = true;
  return () => {
    if (held) holds -= 1;
    held = false;
  };
}

/**
 * The series Today should move to, or null to stay. A choice made on this
 * phone and not settled yet is the newer one, so Today waits for its outcome:
 * a later full sync looks again.
 */
export function newestSeriesElsewhere(): Devotional | null {
  const { currentDevotionalId, devotionals } = useUnfoldStore.getState();
  const current = devotionals.find((series) => series.id === currentDevotionalId);
  // An empty, paused or finished Today, and onboarding's first reading, have their own rules.
  if (!current || !isActiveSeriesCandidate(current) || isSeriesComplete(current)) return null;
  if (holds > 0 || isSeriesReplacementPending() || isNewSeriesOnItsWay() || isConfirmedResumeOut()) return null;
  const newest = devotionals.find((series) => isStrictActiveSeriesWinner(series.id, devotionals));
  return newest && newest.id !== current.id && !isSeriesComplete(newest) ? newest : null;
}

/**
 * Whether Today's own refresh brought a series picked after the one Today
 * shows, or one a full sync brought is still to be followed because a choice
 * made here was not settled then. That pull saves one series only, so the
 * caller asks for a full sync, which follows it.
 */
export function pullShowsNewerSeries(pulled: readonly ActiveSeriesCandidate[] = []): boolean {
  if (newestSeriesElsewhere()) return true;
  const { currentDevotionalId, devotionals } = useUnfoldStore.getState();
  const current = devotionals.find((series) => series.id === currentDevotionalId);
  if (!current || !isActiveSeriesCandidate(current)) return false;
  const others = pulled.filter((series) => series.id !== current.id);
  return others.some((series) => isStrictActiveSeriesWinner(series.id, [current, ...others]));
}

/** Call only after a full sync is applied, once this phone's own switches have settled. */
export function followNewestSeries(): void {
  const newest = newestSeriesElsewhere();
  if (!newest) return;
  useUnfoldStore.getState().setCurrentDevotional(newest.id);
  // The server may have refused this series while another was active.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const recovery = require('./daily-generation-recovery') as typeof import('./daily-generation-recovery');
  recovery.acknowledgeDailyGenerationResume(captureSyncSession(), newest.id);
}
