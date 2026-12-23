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

/** One request sent for a switch. Any of them may have landed. */
interface ResumeAttempt {
  devotionalId: string;
  /** The resumed series' lifecycle clock before the switch. */
  previousClock?: string;
  clock: string;
  /** This phone's time when it was sent. `clock` can run ahead of it. */
  sentAt: number;
}

/** Longer than one request can take (15 s). */
const REQUEST_MS = 20_000;

interface ConfirmedSeriesResume {
  /** The series Today showed when the reader confirmed. */
  expectedActiveId: string | null;
  /** Oldest first. A switch that failed can be followed by one to another series. */
  attempts: ResumeAttempt[];
}

function readConfirmedResume(): ConfirmedSeriesResume | null {
  try {
    const raw = mmkvStorage.getItem(CONFIRMED_SERIES_RESUME_KEY);
    const value = typeof raw === 'string' ? JSON.parse(raw) as ConfirmedSeriesResume : null;
    return value && Array.isArray(value.attempts) && value.attempts.length > 0 ? value : null;
  } catch {
    return null;
  }
}

function writeConfirmedResume(resume: ConfirmedSeriesResume): void {
  try {
    mmkvStorage.setItem(CONFIRMED_SERIES_RESUME_KEY, JSON.stringify(resume));
  } catch {
    // The switch itself goes on. Only finishing it after a lost reply is off.
  }
}

export function rememberConfirmedResume(expectedActiveId: string | null, attempt: Omit<ResumeAttempt, 'sentAt'>): void {
  const known = readConfirmedResume();
  const earlier = known?.expectedActiveId === expectedActiveId ? known.attempts : [];
  writeConfirmedResume({ expectedActiveId, attempts: [...earlier, { ...attempt, sentAt: Date.now() }] });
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
  const resume = readConfirmedResume();
  const attempts = resume?.attempts.filter((attempt) => attempt.devotionalId === devotionalId) ?? [];
  if (!resume || attempts.length === 0) forgetConfirmedResume();
  else if (attempts.length < resume.attempts.length) writeConfirmedResume({ ...resume, attempts });
}

function mayStillBeOut(attempt: ResumeAttempt): boolean {
  const ago = Date.now() - attempt.sentAt;
  return ago >= 0 && ago < REQUEST_MS;
}

/** A switch the reader just confirmed here may still be waiting for its answer. */
export function isConfirmedResumeOut(): boolean {
  return readConfirmedResume()?.attempts.some(mayStillBeOut) ?? false;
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
  const { currentDevotionalId } = useUnfoldStore.getState();
  if (currentDevotionalId !== resume.expectedActiveId
    && !resume.attempts.some((attempt) => attempt.devotionalId === currentDevotionalId)) {
    forgetConfirmedResume();
    return;
  }
  // While the latest request may still be out, only it can finish: moving Today
  // for an older one would cancel it. A later pull finishes the older one.
  const { attempts, expectedActiveId } = resume;
  const latestIsOut = mayStillBeOut(attempts[attempts.length - 1]);
  const latestId = attempts[attempts.length - 1].devotionalId;
  // Once the old series is finished or gone, a pull can move Today to one
  // attempt's series by itself. That is the series a later attempt replaces.
  const movedToId = currentDevotionalId !== expectedActiveId ? currentDevotionalId : null;
  // Only the series the server writes can finish, so at most one does.
  const done = attempts.findIndex((attempt) => (!latestIsOut || attempt.devotionalId === latestId)
    && finishAttempt(attempt, movedToId && movedToId !== attempt.devotionalId ? movedToId : expectedActiveId, pulled));
  if (done < 0) return;
  // Activation forgot the switch. A later one may still reach the server.
  const finished = attempts[done].devotionalId;
  const later = attempts.slice(done + 1).filter((attempt) => attempt.devotionalId !== finished);
  if (later.length > 0) writeConfirmedResume({ expectedActiveId: finished, attempts: later });
}

function finishAttempt(
  attempt: ResumeAttempt,
  expectedActiveId: string | null,
  pulled?: readonly ActiveSeriesCandidate[],
): boolean {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { useUnfoldStore } = require('./store') as typeof import('./store');
  const { devotionals, activateAcknowledgedDevotionalResume } = useUnfoldStore.getState();
  const target = devotionals.find((series) => series.id === attempt.devotionalId);
  if (!target || isSeriesComplete(target)) return false;
  // A pull of one series leaves the other rows' clocks to the full sync, so read the proof from the pulled row.
  const proof = pulled?.find((series) => series.id === target.id) ?? target;
  if (proof.archivedAt !== null || proof.archivedStateAt !== attempt.clock) return false;
  const resumed = devotionals.map((series) => (series.id === target.id
    ? { ...series, archivedAt: null, archivedStateAt: attempt.clock } : series));
  if (!canPulledSeriesTakeEmptyToday(target.id, resumed, pulled)) return false;
  // Activation forgets the switch and pauses the series it replaces, as the reader was told.
  if (!activateAcknowledgedDevotionalResume(target.id, expectedActiveId, attempt.previousClock, attempt.clock)) return false;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const recovery = require('./daily-generation-recovery') as typeof import('./daily-generation-recovery');
  recovery.acknowledgeDailyGenerationResume(captureSyncSession(), target.id);
  return true;
}
