/**
 * Landing a finished first-series (`initial_arc`) job in the store. Moved out
 * of /generating so Today can land the same result when the reader chose to
 * wait there instead: same devotional shell, same scripture bookkeeping, same
 * session bookkeeping, whichever screen sees the job finish.
 */
import { flushUnfoldStorePersist, useUnfoldStore, type Devotional, type DevotionalDay, type SeriesArc, type UserProfile } from '@/lib/store';
import { abandonAutoTrialIntentForDeletedSeries, readAutoTrialIntent, settleLandedAutoTrialSeries, transitionAutoTrialIntent } from '@/lib/auto-trial-intent';
import { isOnboardingFirstReading, isOnboardingSampleDevotionalId } from '@/lib/auto-trial-series';
import { isSeriesComplete } from '@/lib/book-of-seasons';
import { isDevotionalArchived } from '@/lib/devotional-lifecycle';
import { activeSeriesRank, isStrictActiveSeriesWinner } from '@/lib/devotional-active-selection';
import { clearInflightGenerationJob, readInflightGenerationJob, requestAnsweredByInflightJob } from '@/lib/inflight-generation-job';
import { clearInitialGenerationRequestId, readInitialGenerationRequestId } from '@/lib/initial-generation-request';
import { extractBookFromReference } from '@/lib/devotional-service';
import type { InflightInitialArcWatchOutcome } from '@/lib/inflight-initial-arc-watch';
import { logBugEvent, logBugError } from '@/lib/bug-logger';
import { logger } from '@/lib/logger';
import { wasSeriesDeleted } from '@/lib/deleted-series';
import { bindReplacementSeries, clearReplacedSeries, isSeriesReplacementPending, readBoundReplacementSeries, readReplacedSeries, readReplacedSeriesChosenAt, readReplacedSeriesState } from '@/lib/series-replacement';
import {
  assertSyncSessionCurrent,
  isGenerationSessionInvalidatedError,
  isSyncSessionCurrent,
} from '@/lib/generation-session';

export const DEFAULT_SERIES_TITLE = 'Your Devotional';

export interface InitialArcResult {
  devotionalDay: DevotionalDay;
  seriesTitle?: string;
  totalDays?: number;
  arc?: SeriesArc;
  devotionalId?: string | null;
  seriesStartDate?: string;
}

interface InitialArcResultContext {
  user: UserProfile | null | undefined;
  devotionalLength: number;
  /** Originating reset session. Required so a late apply cannot recapture. */
  session: number;
  /**
   * The job answered the stored generation request, so a waiting "Start a
   * new series" choice is waiting for this series.
   */
  answersCurrentRequest?: boolean;
  /** When the reader asked for this series. Without it, the job's record says. */
  requestedAt?: number;
}

interface AppliedInitialArcResult {
  devotionalId: string;
  seriesTitle: string;
  day1: DevotionalDay;
}

export function requireCanonicalDevotionalId(devotionalId?: string | null, context = 'generation completion'): string {
  if (!devotionalId) {
    throw new Error(`${context} did not return a canonical devotionalId`);
  }

  return devotionalId;
}

type ReaderContext = Pick<Devotional, 'userContext' | 'themeCategory' | 'devotionalType' | 'studySubject'>;

/**
 * A landing for a series the reader deleted on this phone. It neither brings
 * the series back nor ends the series it was to replace.
 */
export class DeletedSeriesResultError extends Error {
  constructor() {
    super('The landed series was deleted on this phone');
    this.name = 'DeletedSeriesResultError';
  }
}

/**
 * Today holds no series the reader chose: none, one that is gone or
 * archived, or onboarding's first reading.
 */
export function holdsNoChosenSeries(current: Devotional | undefined): boolean {
  return !current
    || isDevotionalArchived(current)
    || isOnboardingSampleDevotionalId(current.id)
    || isOnboardingFirstReading(current);
}

/**
 * Whether a landed series the store already holds may become current. The
 * sync pull inserts a new series without selecting it (it adopts only an
 * explicit resume), so a pull that beats the job result used to leave Today
 * empty. Select it as a fresh shell is selected, but only in place of no
 * chosen series, the finished journey it was started from, or this
 * generation's own series: never over a live series the reader picked
 * meanwhile. An archived row is never selected, because selecting it would
 * unarchive a series archived on another device. And only the series the
 * server writes, the strict active winner, is selected: beside a newer live
 * series (one another device started, say) this one stays off Today, where
 * its later days would be refused as not active.
 */
function canSelectLandedSeries(landed: Devotional): boolean {
  if (isDevotionalArchived(landed)) return false;
  const { currentDevotionalId, devotionals } = useUnfoldStore.getState();
  if (!isStrictActiveSeriesWinner(landed.id, devotionals)) return false;
  if (currentDevotionalId === landed.id) return true;
  const current = devotionals.find((row) => row.id === currentDevotionalId);
  return holdsNoChosenSeries(current) || isSeriesComplete(current);
}

/**
 * A shell the sync pull landed first carries only the series columns. Give
 * it the reader context the land-first shell is built with, on this device
 * only, without replacing anything the row already holds.
 */
function fillMissingReaderContext(devotionalId: string, context: ReaderContext): void {
  useUnfoldStore.setState((state) => ({
    devotionals: state.devotionals.map((row) => (row.id !== devotionalId ? row : {
      ...row,
      userContext: Object.values(row.userContext ?? {}).some(Boolean) ? row.userContext : context.userContext,
      themeCategory: row.themeCategory ?? context.themeCategory,
      devotionalType: row.devotionalType ?? context.devotionalType,
      studySubject: row.studySubject ?? context.studySubject,
    })),
  }));
}

/**
 * Whether a landing result still ends the series it replaces. A later choice
 * about either series stands over an old result: the replaced series resumed
 * or paused after the reader chose to replace it (its lifecycle clock moved
 * since the choice), or the replacement already paused, as another device
 * can do before this result lands here, unless the server writes a third
 * series by then.
 */
function replacementStillEnds(replacedId: string, replacementId: string): boolean {
  const { devotionals } = useUnfoldStore.getState();
  const replacement = devotionals.find((d) => d.id === replacementId);
  const replaced = devotionals.find((d) => d.id === replacedId);
  const seenStateAt = readReplacedSeriesState();
  // Another device paused the replacement for a series of its own: the
  // server writes that one now, so the replaced series would wait for a day
  // that never comes.
  if (replacement && isDevotionalArchived(replacement)) {
    return seenStateAt !== null && (replaced?.archivedStateAt ?? '') === seenStateAt
      && devotionals.some((d) => d.id !== replacedId && isStrictActiveSeriesWinner(d.id, devotionals));
  }
  return !replaced || seenStateAt === null || (replaced.archivedStateAt ?? '') === seenStateAt;
}

/**
 * The server writes the newest live series, the one that just landed, even
 * when Today shows another. The later choice wins: a series started or
 * continued after the reader asked for the new one keeps Today, and the new
 * one waits in the library. Otherwise the new one takes Today. Either way the
 * other is paused, so Today never waits on a series nobody writes.
 *
 * Judged by when the reader asked, not by the landed row's date: a result
 * carries the series' first day (noon), not when the server saved it.
 */
function settleTodayWithLanded(landedId: string, todayId: string | null, requestedAt: number): void {
  const { devotionals, archiveReplacedDevotional } = useUnfoldStore.getState();
  const landed = devotionals.find((d) => d.id === landedId);
  const today = devotionals.find((d) => d.id === todayId);
  if (!landed || isDevotionalArchived(landed)) return;
  if (!today || today.id === landedId || holdsNoChosenSeries(today) || isSeriesComplete(today)) return;
  const others = devotionals.filter((d) => d.id !== landedId);
  if (!isStrictActiveSeriesWinner(today.id, others)) return;
  const newTakesToday = activeSeriesRank(today) <= requestedAt;
  if (newTakesToday) archiveReplacedDevotional(today.id, landedId, new Date(requestedAt).toISOString());
  else archiveReplacedDevotional(landedId, today.id);
  useUnfoldStore.getState().setCurrentDevotional(newTakesToday ? landedId : today.id);
}

/**
 * When the reader asked for the series the waiting screen lands, from the
 * job's own record. The screen can reopen by itself after an app kill, so
 * being on it is no newer choice. A dismissed request leaves the job as the
 * latest ask; a newer request does not.
 */
function recordedAskTime(devotionalId: string): number | undefined {
  const job = readInflightGenerationJob();
  if (!job?.requestId || job.superseded || job.devotionalId !== devotionalId) return undefined;
  const storedRequestId = readInitialGenerationRequestId();
  return !storedRequestId || storedRequestId === job.requestId ? job.submittedAt : undefined;
}

/**
 * A new series that sync brought and no job result will land: the reader
 * dismissed a submission whose answer was lost, and the server had it after
 * all. The server writes that series from now on, so it replaces the one the
 * reader chose to end, as its result would have.
 */
export function landReplacementFoundByPull(): void {
  const replacedId = readReplacedSeries();
  const chosenAt = readReplacedSeriesChosenAt();
  if (!replacedId || !chosenAt || isSeriesReplacementPending()) return;
  const { currentDevotionalId, devotionals, archiveReplacedDevotional } = useUnfoldStore.getState();
  if (currentDevotionalId !== replacedId) return;
  const found = devotionals.find((d) => d.id !== replacedId
    && !d.archivedStateAt
    && !isSeriesComplete(d)
    && Date.parse(d.createdAt) > Date.parse(chosenAt)
    && isStrictActiveSeriesWinner(d.id, devotionals));
  if (!found || !replacementStillEnds(replacedId, found.id)) return;
  archiveReplacedDevotional(replacedId, found.id, chosenAt);
  // On disk first: a kill in between would leave the old series on Today with no record of the choice.
  writeLandedSeriesToDisk();
  clearReplacedSeries();
}

/**
 * Writes the landed series to disk now. A failed write (a full disk) is
 * logged and the landing goes on: the reader continues with the series in
 * memory, and the server, which already holds it, brings it back on the next
 * pull. The recovery records are cleared either way, so the finished job is
 * never offered again as pending work.
 */
function writeLandedSeriesToDisk(): void {
  try {
    flushUnfoldStorePersist();
  } catch (err) {
    void logBugError('generation', err, { phase: 'persist-landed-series' });
  }
}

/**
 * Put day 1 in the store, record its scripture, drop the in-flight record and
 * mark the generation session complete. Idempotent: when the shell already
 * exists (a retry, or the sync pull landed it first) only the day is added,
 * and the store ignores a day it already holds; the series still becomes
 * current when the server writes it and nothing the reader chose holds Today.
 */
export function applyInitialArcResult(
  result: InitialArcResult,
  { user, devotionalLength, session, answersCurrentRequest = false, requestedAt }: InitialArcResultContext,
): AppliedInitialArcResult {
  assertSyncSessionCurrent(session, 'apply initial arc');
  const devotionalId = requireCanonicalDevotionalId(result.devotionalId);
  // A row sync kept past the delete here (the delete lost) is live again.
  const held = useUnfoldStore.getState().devotionals.find((d) => d.id === devotionalId);
  if (wasSeriesDeleted(devotionalId, held?.updatedAt)) throw new DeletedSeriesResultError();
  const seriesTitle = result.seriesTitle ?? DEFAULT_SERIES_TITLE;
  const totalDays = result.totalDays ?? devotionalLength;
  const day1 = result.devotionalDay;

  // The series "Start a new series" replaces ends now that this one exists.
  // First, so Today moves off the old series: to this one when a sync pull
  // already landed it, otherwise to the shell added below.
  // Only the series the reader started in its place ends it.
  if (answersCurrentRequest) bindReplacementSeries(devotionalId);
  const replacedId = readReplacedSeries() && readBoundReplacementSeries() === devotionalId ? readReplacedSeries() : null;
  if (replacedId && replacedId !== devotionalId && replacementStillEnds(replacedId, devotionalId)) {
    // Dated from the reader's choice, so a resume made elsewhere after it
    // still wins on the server. The archive clock still moves past the one
    // the reader saw, which can run ahead of this phone.
    const endedAt = readReplacedSeriesChosenAt() ?? new Date().toISOString();
    // Paused elsewhere, the new series gives Today to the one the server writes instead.
    const { devotionals, archiveReplacedDevotional } = useUnfoldStore.getState();
    const landed = devotionals.find((d) => d.id === devotionalId);
    const nextId = landed && isDevotionalArchived(landed)
      ? devotionals.find((d) => isStrictActiveSeriesWinner(d.id, devotionals))?.id
      : devotionalId;
    archiveReplacedDevotional(replacedId, nextId ?? devotionalId, endedAt);
  }
  const askedAt = requestedAt ?? recordedAskTime(devotionalId);
  const todayId = useUnfoldStore.getState().currentDevotionalId;

  const store = useUnfoldStore.getState();

  const existingDevotional = store.devotionals.find((d) => d.id === devotionalId);
  const readerContext: ReaderContext = {
    userContext: {
      name: user?.name ?? '',
      aboutMe: user?.aboutMe ?? '',
      currentSituation: user?.currentSituation ?? '',
      emotionalState: user?.emotionalState ?? '',
    },
    themeCategory: user?.selectedTheme,
    devotionalType: user?.selectedType || 'personal',
    studySubject: user?.selectedStudySubject,
  };

  // Set when the undated new series is held back from Today, so the trial
  // step below does not hand Today to it by its guessed start either.
  let heldFromToday = false;
  if (existingDevotional) {
    store.addGeneratedDay(devotionalId, day1);
    fillMissingReaderContext(devotionalId, readerContext);
    if (canSelectLandedSeries(existingDevotional)) {
      store.setCurrentDevotional(devotionalId);
    }
  } else {
    const serverAnchor = [result.seriesStartDate, day1.generatedAt].find(
      (value): value is string => typeof value === 'string' && !Number.isNaN(new Date(value).getTime()),
    );
    const seriesStartDate = serverAnchor ?? new Date().toISOString();
    const newDevotional: Devotional = {
      id: devotionalId,
      title: seriesTitle,
      totalDays,
      currentDay: 1,
      days: [day1],
      createdAt: seriesStartDate,
      seriesStartDate,
      ...readerContext,
      generationMode: 'progressive',
      seriesArc: result.arc,
      progressiveMemory: { fullDays: [], summaries: [], narrative: null },
    };
    const previousCurrentId = useUnfoldStore.getState().currentDevotionalId;
    store.addDevotional(newDevotional);
    // addDevotional makes the new series current. Beside a newer live series,
    // such as the replaced one resumed elsewhere after the choice, the server
    // writes that one, so the new series gives Today back. Without a server
    // date the new series' start is this phone's guess, so it takes Today
    // only when no other chosen, unfinished series is held here, current or
    // not, and its guess ranks nothing.
    const landedState = useUnfoldStore.getState();
    heldFromToday = !serverAnchor && landedState.devotionals.some((d) => (
      d.id !== devotionalId && !holdsNoChosenSeries(d) && !isSeriesComplete(d)
    ));
    const keepsPrevious = !isStrictActiveSeriesWinner(devotionalId, landedState.devotionals) || heldFromToday;
    if (keepsPrevious) {
      // The previous series keeps Today only while the server would pick it.
      // Otherwise Today stays empty: another held series can carry a guessed
      // start of its own, so this never moves Today to one.
      const rivals = serverAnchor
        ? landedState.devotionals
        : landedState.devotionals.filter((d) => d.id !== devotionalId);
      const keeps = previousCurrentId !== null && isStrictActiveSeriesWinner(previousCurrentId, rivals);
      useUnfoldStore.setState({ currentDevotionalId: keeps ? previousCurrentId : null });
    }
  }

  const intent = readAutoTrialIntent();
  // A trial starts itself, so its landing is no choice of the reader's.
  if (askedAt !== undefined && intent?.devotionalId !== devotionalId) settleTodayWithLanded(devotionalId, todayId, askedAt);

  if (intent && intent.devotionalId === devotionalId) {
    settleLandedAutoTrialSeries(intent, devotionalId, { mayTakeToday: !heldFromToday });
  }

  if (day1.scriptureReference) {
    // The same book key the scripture variance engine writes, so day 1's
    // reference counts against the books it avoids.
    store.addUsedScriptures([{
      reference: day1.scriptureReference,
      book: extractBookFromReference(day1.scriptureReference),
      usedAt: new Date().toISOString(),
      devotionalId,
    }]);
  }

  // Generation succeeded — nothing is in flight any more. The new series and
  // the replaced one's end reach disk before their recovery records go: the
  // outbox already holds that end, and a crash before the store's delayed
  // write would otherwise leave no new series and no way to land it again.
  // Landing the same result twice is safe.
  store.completeGenerationSession({ title: seriesTitle });
  writeLandedSeriesToDisk();
  if (replacedId) clearReplacedSeries();
  clearInflightGenerationJob();
  clearInitialGenerationRequestId();

  return { devotionalId, seriesTitle, day1 };
}

/**
 * Settle a Today-side watch the way /generating settles its own poll loop:
 * a finished job lands in the store, a failed one clears the in-flight record
 * and marks the session failed. An unreachable server is not a verdict: the
 * session takes the connection copy so Today shows the failed card, but the
 * record stays for the next attempt. A cancelled watch leaves everything for
 * the next watcher.
 */
export function settleInflightInitialArcWatch(
  outcome: InflightInitialArcWatchOutcome,
  { jobId, session }: { jobId: string; session: number },
): void {
  if (outcome.kind === 'cancelled') return;
  if (!isSyncSessionCurrent(session)) return;

  const store = useUnfoldStore.getState();
  const inflight = readInflightGenerationJob();
  const answered = inflight?.jobId === jobId
    ? requestAnsweredByInflightJob(inflight, readInitialGenerationRequestId())
    : null;

  if (outcome.kind === 'complete') {
    // While a newer request is out, this older job is not the reader's latest ask.
    const storedRequestId = readInitialGenerationRequestId();
    const isLatestAsk = inflight?.jobId === jobId && (!storedRequestId || storedRequestId === answered);
    try {
      const user = store.user;
      const applied = applyInitialArcResult(outcome.result, {
        user,
        devotionalLength: user?.devotionalLength ?? 7,
        session,
        answersCurrentRequest: answered !== null && answered === readInitialGenerationRequestId(),
        requestedAt: isLatestAsk ? inflight.submittedAt : undefined,
      });
      void logBugEvent('generation', 'server-generation-complete', {
        devotionalId: applied.devotionalId,
        title: applied.seriesTitle,
        dayTitle: applied.day1.title,
        landedOn: 'today',
      });
    } catch (err) {
      if (isGenerationSessionInvalidatedError(err) || !isSyncSessionCurrent(session)) {
        return;
      }
      if (err instanceof DeletedSeriesResultError) {
        // The reader deleted this series: its job is done, and nothing is left
        // to watch or retry.
        clearInflightGenerationJob();
        if (answered && answered === readInitialGenerationRequestId()) clearInitialGenerationRequestId();
        store.clearGenerationSession();
        abandonAutoTrialIntentForDeletedSeries(outcome.result.devotionalId ?? '', Date.now());
        return;
      }
      const message = err instanceof Error ? err.message : String(err);
      logger.error('[home] Could not land the finished first series:', message);
      clearInflightGenerationJob();
      store.failGenerationSession(message);
      void logBugError('generation', err, { jobId, phase: 'today-apply-initial-arc' });
    }
    return;
  }

  if (outcome.kind === 'unreachable') {
    if (!isSyncSessionCurrent(session)) return;
    logger.warn('[home] server-poll-unreachable:', outcome.message);
    store.failGenerationSession(outcome.message);
    void logBugError('generation', new Error(outcome.message), { jobId, phase: 'server-poll-unreachable' });
    return;
  }

  if (!isSyncSessionCurrent(session)) return;
  logger.error(`[home] ${outcome.phase}:`, outcome.message);
  // The server ruled on this job, and resubmitting the request it answered
  // only returns the same job, so Today's Try again would loop on it. That
  // request is retired with the job. A newer request stays.
  clearInflightGenerationJob();
  if (answered && answered === readInitialGenerationRequestId()) clearInitialGenerationRequestId();
  store.failGenerationSession(outcome.message);
  void logBugError('generation', new Error(outcome.message), { jobId, phase: outcome.phase });

  const writeFailed = outcome.kind === 'failed' && (
    (outcome.phase === 'server-poll' && outcome.canRetry === false)
    || outcome.phase === 'server-poll-invalid-result'
  );
  if (!writeFailed) return;
  const intent = readAutoTrialIntent();
  if (intent?.status !== 'submitted' || intent.jobId !== jobId) return;
  transitionAutoTrialIntent('failed', { failureCode: outcome.phase }, { nowMs: Date.now() });
}
