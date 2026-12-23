/**
 * A switch the reader confirmed ("Continue this series") whose answer never
 * came back.
 *
 * The resume is sent once, by the reader screen. When the server saves it but
 * the reply is lost, the server writes the resumed series from then on while
 * this phone keeps Today on the old one, whose next day never comes. The
 * intent is kept here from just before the request leaves. A later pull that
 * shows the series resumed on exactly that clock proves the server took this
 * request, and the switch finishes the way an answered one does. Nothing is
 * ever sent again from here: a request that never arrived leaves no such row,
 * and the reader's choice stays theirs to repeat.
 *
 * `full-reset.ts` wipes the key with the account's other data.
 */
import type { ActiveSeriesCandidate } from './devotional-active-selection';
import { isSeriesComplete } from './book-of-seasons';
import { canPulledSeriesTakeEmptyToday } from './devotional-resume-selection';
import { mmkvStorage } from './mmkv-storage';
import { isSeriesReplacementPending } from './series-replacement';
import { captureSyncSession } from './sync-session-fence';

export const CONFIRMED_SERIES_RESUME_KEY = 'confirmed-series-resume-v1';

interface ConfirmedSeriesResume {
  devotionalId: string;
  /** The series Today showed when the reader confirmed. */
  expectedActiveId: string | null;
  /** The resumed series' lifecycle clock before the switch. */
  previousClock?: string;
  /** The clock of each request sent for this switch: any of them may have landed. */
  clocks: string[];
}

function readConfirmedResume(): ConfirmedSeriesResume | null {
  try {
    const raw = mmkvStorage.getItem(CONFIRMED_SERIES_RESUME_KEY);
    const value = typeof raw === 'string' ? JSON.parse(raw) as ConfirmedSeriesResume : null;
    return value && typeof value.devotionalId === 'string' && Array.isArray(value.clocks) ? value : null;
  } catch {
    return null;
  }
}

export function rememberConfirmedResume(resume: Omit<ConfirmedSeriesResume, 'clocks'>, clock: string): void {
  const known = readConfirmedResume();
  const sameSwitch = known?.devotionalId === resume.devotionalId && known.expectedActiveId === resume.expectedActiveId;
  try {
    mmkvStorage.setItem(CONFIRMED_SERIES_RESUME_KEY, JSON.stringify({
      ...resume, clocks: [...(sameSwitch ? known.clocks : []), clock],
    }));
  } catch {
    // The switch itself goes on. Only finishing it after a lost reply is off.
  }
}

/** The switch finished, or Today moved to another series since. */
export function forgetConfirmedResume(): void {
  if (mmkvStorage.getItem(CONFIRMED_SERIES_RESUME_KEY) != null) mmkvStorage.removeItem(CONFIRMED_SERIES_RESUME_KEY);
}

/**
 * The reader moved Today to a series. Another choice replaces the switch. The
 * resumed series itself is the same choice, and the pause is still owed.
 */
export function forgetConfirmedResumeUnlessTo(devotionalId: string): void {
  if (readConfirmedResume()?.devotionalId !== devotionalId) forgetConfirmedResume();
}

/**
 * Call after a pull is applied, never after a push answer, which holds only
 * the rows it answers. `pulled` is every series row the pull returned.
 */
export function finishConfirmedResume(pulled?: readonly ActiveSeriesCandidate[]): void {
  const resume = readConfirmedResume();
  // "Start a new series" is the later choice while the new series is on its
  // way. If the reader leaves that flow without one, or the app closed in it,
  // a later pull finishes this.
  if (!resume || isSeriesReplacementPending()) return;
  // Loaded only while a switch is unfinished: the store calls this after a pull.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { useUnfoldStore } = require('./store') as typeof import('./store');
  const { devotionals, currentDevotionalId, activateAcknowledgedDevotionalResume } = useUnfoldStore.getState();
  if (currentDevotionalId !== resume.expectedActiveId && currentDevotionalId !== resume.devotionalId) {
    forgetConfirmedResume();
    return;
  }
  const target = devotionals.find((series) => series.id === resume.devotionalId);
  if (!target || isSeriesComplete(target)) return;
  // A pull of one series leaves the other rows' clocks to the full sync, so read the proof from the pulled row.
  const proof = pulled?.find((series) => series.id === target.id) ?? target;
  const clock = proof.archivedStateAt;
  if (proof.archivedAt !== null || !clock || !resume.clocks.includes(clock)) return;
  const resumed = devotionals.map((series) => (series.id === target.id
    ? { ...series, archivedAt: null, archivedStateAt: clock } : series));
  if (!canPulledSeriesTakeEmptyToday(target.id, resumed, pulled)) return;
  // Activation forgets the switch and pauses the series it replaces, as the reader was told.
  if (!activateAcknowledgedDevotionalResume(target.id, resume.expectedActiveId, resume.previousClock, clock)) return;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const recovery = require('./daily-generation-recovery') as typeof import('./daily-generation-recovery');
  recovery.acknowledgeDailyGenerationResume(captureSyncSession(), target.id);
}
