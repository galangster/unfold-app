import {
  ApiError,
  findDayJob,
  normalizeGenerationResult,
  pollJobStatus,
  recoverCompletedGenerationResult,
  retryJob,
  submitGenerationJob,
  type GenerationJobResponse,
} from './generation-api';
import { isSyncSessionCurrent, SyncSessionInvalidatedError } from './generation-session';
import type { DevotionalDay } from './store';
import type { PulledDevotionalContent } from './devotional-sync-pull';
import { isStrictActiveSeriesWinner } from './devotional-active-selection';
import { lifecycleTimestampMs } from './devotional-lifecycle';
import { drainSyncChange, peekSyncOutbox } from './sync-outbox';
import { requeueHeldDayRead } from './devotional-read-sync';
import type { SyncPushChange } from './sync-types';

export const DAILY_GENERATION_POLL_INTERVAL_MS = 15_000;
export const DAILY_GENERATION_SLOW_AFTER_MS = 2 * 60_000;
/** Longest wait between status requests while they keep failing. */
export const DAILY_GENERATION_POLL_BACKOFF_MAX_MS = 60_000;
/** Failed status requests in a row before the reader is told. Polling goes on. */
export const DAILY_GENERATION_FAILED_POLLS_BEFORE_NOTICE = 3;
/** How long a refused submit waits for the queued read the server needs. */
export const DAILY_GENERATION_READ_SYNC_TIMEOUT_MS = 5_000;
/**
 * Waits before a day the server called not ready is asked for again. Each ask
 * spends the small daily generation budget, so they grow. The last one repeats.
 */
export const DAILY_GENERATION_NOT_READY_DELAYS_MS = [2, 10, 30, 60].map((minutes) => minutes * 60_000);
/**
 * After this many automatic asks in vain, the timed checks wait for tomorrow. A
 * calendar refusal also holds back the asks on a return to the app.
 */
export const DAILY_GENERATION_NOT_READY_MAX_ASKS = 8;

export type DailyGenerationRecoveryState =
  | { status: 'idle'; discovered?: true }
  | { status: 'checking'; operation: 'discover' | 'retry' }
  | { status: 'running' | 'slow'; jobId: string }
  // retriesExhausted: the server refuses another retry of this job. Only a
  // server reopen on a later day runs it again, so checks keep looking.
  | { status: 'failed'; jobId: string; canRetry: boolean; failureKind: 'job' | 'invalid-result'; retriesExhausted?: true }
  | { status: 'offline'; jobId?: string }
  // read-sync-pending: the server has not yet received the read of the day
  // before, and its pacing gate waits for it.
  | { status: 'blocked'; reason: 'day-not-ready' | 'read-sync-pending' }
  // Only a locally paused watcher with an empty lookup may offer continuation.
  | { status: 'blocked'; reason: 'series-read-only'; discovered?: true }
  | { status: 'service-error'; jobId?: string }
  | { status: 'complete'; jobId?: string };

export interface DailyGenerationRecoveryDependencies {
  findDayJob: typeof findDayJob;
  submitGenerationJob: typeof submitGenerationJob;
  pollJobStatus: typeof pollJobStatus;
  recoverCompletedGenerationResult: typeof recoverCompletedGenerationResult;
  retryJob: typeof retryJob;
  peekSyncOutbox: typeof peekSyncOutbox;
  drainSyncChange: typeof drainSyncChange;
  /** Queues again a read of that day this phone holds and the server lacks. */
  requeueLocalRead: (devotionalId: string, dayNumber: number) => SyncPushChange | undefined;
  sleep: (ms: number) => Promise<void>;
  now: () => number;
  isSessionCurrent: (session: number) => boolean;
}

export interface DailyGenerationRecoveryController {
  /** An automatic check. It respects a recent "not ready" from the server. */
  start: () => Promise<void>;
  /** The reader's own check. It always asks the server for the day. */
  checkAgain: () => Promise<void>;
  retry: () => Promise<void>;
  setOnline: (online: boolean) => Promise<void>;
  cancel: () => void;
}

type ControllerOptions = {
  devotionalId: string;
  dayNumber: number;
  session: number;
  canMutate: boolean;
  onDay: (devotionalId: string, day: DevotionalDay) => void;
  onState: (state: DailyGenerationRecoveryState) => void;
  dependencies?: Partial<DailyGenerationRecoveryDependencies>;
};

const defaultDependencies: DailyGenerationRecoveryDependencies = {
  findDayJob,
  submitGenerationJob,
  pollJobStatus,
  recoverCompletedGenerationResult,
  retryJob,
  peekSyncOutbox,
  drainSyncChange,
  requeueLocalRead: (devotionalId, dayNumber) => {
    // Loaded on first use: the store brings the whole data layer, and this
    // module's callers and tests stay free of it.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { useUnfoldStore } = require('./store') as typeof import('./store');
    const devotional = useUnfoldStore.getState().devotionals.find((candidate) => candidate.id === devotionalId);
    return requeueHeldDayRead(devotional, dayNumber);
  },
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  now: () => Date.now(),
  isSessionCurrent: isSyncSessionCurrent,
};

type SubmissionFlight = { issuedAt: number; promise: ReturnType<typeof submitGenerationJob> };
type RetryFlight = { issuedAt: number; promise: ReturnType<typeof retryJob> };
const submissionFlights = new Map<string, SubmissionFlight>();
const retryFlights = new Map<string, RetryFlight>();
const demandFlights = new Map<string, SubmissionFlight>();
const demandAttempts = new Set<string>();
const knownJobs = new Map<string, GenerationJobResponse>();
// Shared by Today and the reader, so moving between them asks nothing twice.
type NotReadyAnswer = { at: number; until: number; refusals: number; byCalendar: boolean };
const notReadyAnswers = new Map<string, NotReadyAnswer>();

// A server refusal applies to the series, not just the screen or day that
// asked. It survives a Today → reader handoff, but never crosses identities.
type Refusal = { issuedAt: number; receivedAt: number };
type Revision = { readonly id: number; readonly observeOnly: boolean };
const initialRevision: Revision = { id: 0, observeOnly: false };
const seriesAccess = new Map<string, { revision: Revision; refusal: Refusal | null }>();
const accessListeners = new Set<() => void>();

export function subscribeDailyGenerationAccess(listener: () => void): () => void {
  accessListeners.add(listener);
  return () => { accessListeners.delete(listener); };
}

function notifyAccessChanged(): void {
  for (const listener of [...accessListeners]) listener();
}

export function dailyGenerationRevision(session: number, devotionalId: string): Revision {
  return seriesAccess.get(`${session}:${devotionalId}`)?.revision ?? initialRevision;
}

export function hasDailyGenerationReadOnlyVerdict(session: number, devotionalId: string | null | undefined): boolean {
  return !!devotionalId && isSyncSessionCurrent(session) && seriesAccess.get(`${session}:${devotionalId}`)?.refusal != null;
}

function retireDailyGenerationWatches(session: number, devotionalId: string, observeOnly: boolean): void {
  if (!isSyncSessionCurrent(session)) return;
  const access = seriesAccess.get(`${session}:${devotionalId}`);
  if (!access) return;
  // Retire old watches and flights. Even a late refusal cannot undo the resume.
  access.revision = { id: access.revision.id + 1, observeOnly };
  access.refusal = null;
  // Sync may already have mounted an eligible watcher with unchanged props.
  // Only its session/series snapshot changes. Discovery remains a hook effect.
  notifyAccessChanged();
}

/** Only after a user-confirmed switch has proved and activated the server winner. */
export function acknowledgeDailyGenerationResume(session: number, devotionalId: string): void {
  retireDailyGenerationWatches(session, devotionalId, false);
}

/**
 * Only for an explicit reader action after a fresh full pull, never focus or
 * passive sync. The caller also checks the current local selection and outbox.
 * This grants no mutation itself: only a newly mounted watch may re-evaluate.
 */
export function acknowledgeVerifiedDailyGenerationResume(
  session: number,
  devotionalId: string,
  pulled: Pick<PulledDevotionalContent, 'devotional' | 'canonicalSeries' | 'seriesDeleted' | 'timestamp'>,
): boolean {
  const refusal = seriesAccess.get(`${session}:${devotionalId}`)?.refusal;
  const { devotional, canonicalSeries } = pulled;
  if (refusal == null || !isSyncSessionCurrent(session) || pulled.seriesDeleted || !canonicalSeries
    || devotional?.id !== devotionalId || devotional.generationMode !== 'progressive' || devotional.archivedAt !== null
    || !isStrictActiveSeriesWinner(devotionalId, canonicalSeries)) return false;
  const matches = canonicalSeries.filter((candidate) => candidate.id === devotionalId);
  if (matches.length !== 1 || matches[0].archivedAt !== null || matches[0].archivedStateAt !== devotional.archivedStateAt) return false;

  // A different device can resume while a refusal is in transit. The full
  // snapshot must postdate receipt, but the activation need only postdate
  // the refused request on both clocks. Neither local time nor focus is proof.
  const activatedAt = lifecycleTimestampMs(devotional.archivedStateAt);
  const pulledAt = lifecycleTimestampMs(pulled.timestamp);
  const now = Date.now();
  const { issuedAt, receivedAt } = refusal;
  if (!Number.isFinite(now) || !Number.isFinite(issuedAt) || !Number.isFinite(receivedAt)
    || receivedAt < issuedAt || now < receivedAt || pulledAt <= receivedAt
    || activatedAt <= issuedAt || activatedAt > now || activatedAt > pulledAt
    || pulledAt - activatedAt >= now - issuedAt) return false;
  retireDailyGenerationWatches(session, devotionalId, true);
  return true;
}

function isActiveStatus(status: string): status is 'pending' | 'processing' | 'batched' {
  return status === 'pending' || status === 'processing' || status === 'batched';
}

function isSessionCancellation(error: unknown): boolean {
  return error instanceof SyncSessionInvalidatedError;
}

/**
 * A network error, a client timeout or a 5xx is not a verdict on the job,
 * which keeps running on the server. A 4xx is: 400/404 mean the job is gone,
 * and a 429 hands the wait to the shared read budget.
 */
function isTransientRequestFailure(error: unknown): boolean {
  return !(error instanceof ApiError) || error.status >= 500;
}

/** The request said nothing about the day or its job. */
function isRequestUnanswered(error: unknown): boolean {
  return isTransientRequestFailure(error) || (error instanceof ApiError && error.status === 429);
}

function nextPollDelayMs(failedPolls: number): number {
  return Math.min(DAILY_GENERATION_POLL_INTERVAL_MS * 2 ** failedPolls, DAILY_GENERATION_POLL_BACKOFF_MAX_MS);
}

function isReadOnlySeries(error: ApiError): boolean {
  return error.code === 'SERIES_ARCHIVED' || error.code === 'SERIES_NOT_ACTIVE';
}

function isWaitingOnRead(error: unknown): boolean {
  return error instanceof ApiError && error.code === 'DAY_NOT_READY' && error.reason === 'ahead_of_reading';
}

function isQueuedReadOf(change: SyncPushChange, devotionalId: string, dayNumber: number): boolean {
  return change.table === 'devotional_days'
    && !change.deleted
    && change.data.devotionalId === devotionalId
    && change.data.dayNumber === dayNumber
    && change.data.isRead === true;
}

/** A new date on the phone, or a clock set back, makes an old answer worthless. */
function isAnswerFromToday(answer: NotReadyAnswer, now: number): boolean {
  return now >= answer.at && new Date(now).toDateString() === new Date(answer.at).toDateString();
}

/** A new date may open the day, so no wait goes past midnight. */
function notReadyUntil(refusals: number, now: number): number {
  const delays = DAILY_GENERATION_NOT_READY_DELAYS_MS;
  const midnight = new Date(now).setHours(24, 0, 0, 0);
  if (refusals >= DAILY_GENERATION_NOT_READY_MAX_ASKS) return midnight;
  return Math.min(now + delays[Math.min(Math.max(refusals, 1), delays.length) - 1], midnight);
}

/**
 * Only automatic asks lengthen the wait. A tap leaves the next one where it was.
 * Once a day was refused, an ask that fails on the way counts like a refusal,
 * since the server may have charged it to the same budget. It says nothing
 * about a new date's calendar, though.
 */
function rememberNotReady(identityKey: string, error: unknown, now: number, automatic: boolean): void {
  const last = notReadyAnswers.get(identityKey);
  const refused = error instanceof ApiError && error.code === 'DAY_NOT_READY';
  if (!refused && !(last && isRequestUnanswered(error))) return;
  const byCalendar = refused ? error.reason === 'ahead_of_calendar' : last!.byCalendar && isAnswerFromToday(last!, now);
  const earlier = last && last.byCalendar === byCalendar && isAnswerFromToday(last, now) ? last : undefined;
  const refusals = (earlier?.refusals ?? 0) + (automatic ? 1 : 0);
  const until = !automatic && earlier && earlier.until > now ? earlier.until : notReadyUntil(refusals, now);
  notReadyAnswers.set(identityKey, { at: now, until, refusals, byCalendar });
}

function jobMatchesDay(job: GenerationJobResponse, devotionalId: string, dayNumber: number): boolean {
  return job.jobType === 'day'
    && job.devotionalId === devotionalId
    && job.dayNumber === dayNumber;
}

function resultMatchesDay(job: GenerationJobResponse, devotionalId: string, dayNumber: number): boolean {
  const result = job.result;
  if (!result?.devotionalDay) return false;
  return (result.devotionalId == null || result.devotionalId === devotionalId)
    && (result.devotionalDay.devotionalId == null || result.devotionalDay.devotionalId === devotionalId)
    && (result.devotionalDay.dayNumber == null || result.devotionalDay.dayNumber === dayNumber);
}

export function createDailyGenerationRecovery(options: ControllerOptions): DailyGenerationRecoveryController {
  const deps: DailyGenerationRecoveryDependencies = { ...defaultDependencies, ...options.dependencies };
  const { devotionalId, dayNumber, session, canMutate, onDay, onState } = options;
  const seriesKey = `${session}:${devotionalId}`;
  const access = seriesAccess.get(seriesKey) ?? { revision: initialRevision, refusal: null };
  seriesAccess.set(seriesKey, access);
  const revision = access.revision;
  const identityKey = `${seriesKey}:${revision.id}:${dayNumber}`;
  let currentState: DailyGenerationRecoveryState = { status: 'idle' };
  let online = true;
  let cancelled = false;
  let checkFlight: Promise<void> | null = null;
  let retryFlight: Promise<void> | null = null;
  let pollToken = 0;
  let readerAsked = false;
  // A check the page made by itself later on: the card changes only for news.
  let quiet = false;

  const isCurrentScope = () => access.revision === revision && deps.isSessionCurrent(session);
  const isCurrent = () => !cancelled && isCurrentScope();
  const publish = (state: DailyGenerationRecoveryState) => {
    if (!isCurrent()) return;
    currentState = state;
    onState(state);
  };

  const showReadOnly = () => publish({ status: 'blocked', reason: 'series-read-only' });

  // A request may settle after navigation. Remember the verdict for a sibling
  // watch in this same scope, without publishing into the unmounted view.
  const recordReadOnly = (error: unknown, issuedAt?: number): boolean => {
    if (!(error instanceof ApiError) || !isReadOnlySeries(error)) return false;
    if (isCurrentScope()) {
      // The API gives no decision timestamp. Attach the lower bound to the
      // original mutation, not a later subscriber. Unknown reads fail closed.
      const receivedAt = deps.now();
      const firstRefusal = access.refusal == null;
      access.refusal = {
        issuedAt: Math.max(access.refusal?.issuedAt ?? 0, issuedAt ?? receivedAt),
        receivedAt: Math.max(access.refusal?.receivedAt ?? 0, receivedAt),
      };
      showReadOnly();
      if (firstRefusal) notifyAccessChanged();
    }
    return true;
  };

  // A sibling day can be refused while this request is in flight. Keep
  // observing exact results, but don't recover a failure or write on its behalf.
  const stopFailureRecovery = (): boolean => {
    if (!isCurrent()) return true;
    if (access.refusal == null) return false;
    showReadOnly();
    return true;
  };

  const markConnectionLost = (jobId?: string) => {
    if (!isCurrent()) return;
    publish({ status: 'offline', ...(jobId ? { jobId } : {}) });
  };

  const markRequestFailure = (error: unknown, jobId?: string, issuedAt?: number) => {
    if (recordReadOnly(error, issuedAt) || stopFailureRecovery()) return;
    // A check that never reached an answer leaves the last one standing.
    if (!jobId && isRequestUnanswered(error)) {
      if (notReadyAnswers.has(identityKey)) {
        checkLater();
        if (quiet) return;
      }
    }
    if (!(error instanceof ApiError)) {
      markConnectionLost(jobId);
      return;
    }
    if (error.code === 'DAY_NOT_READY') {
      publish({ status: 'blocked', reason: isWaitingOnRead(error) ? 'read-sync-pending' : 'day-not-ready' });
      checkLater();
      return;
    }
    publish({ status: 'service-error', ...(jobId ? { jobId } : {}) });
  };

  // One quiet check while the page stays open. Any other check, going offline
  // or leaving the page replaces it.
  const checkLater = () => {
    const token = ++pollToken;
    const now = deps.now();
    const answer = notReadyAnswers.get(identityKey);
    const today = answer && isAnswerFromToday(answer, now) ? answer : undefined;
    const until = today && today.until > now ? today.until : notReadyUntil(today?.refusals ?? 0, now);
    void deps.sleep(until - now).then(() => {
      if (isCurrent() && online && token === pollToken) void check(true);
    });
  };

  const markInvalid = (jobId: string) => {
    knownJobs.delete(identityKey);
    if (stopFailureRecovery()) return;
    publish({
      status: 'failed',
      jobId,
      canRetry: false,
      failureKind: 'invalid-result',
    });
  };

  const poll = (initialJob: GenerationJobResponse) => {
    const token = ++pollToken;
    const firstSeenAt = deps.now();
    void (async () => {
      let job = initialJob;
      // A failed status request says nothing about the job, so the loop backs
      // off and keeps asking. The reader is told only after a few in a row.
      let failedPolls = 0;
      while (isCurrent() && online && token === pollToken && isActiveStatus(job.status)) {
        await deps.sleep(nextPollDelayMs(failedPolls));
        if (!isCurrent() || !online || token !== pollToken) return;
        try {
          job = await deps.pollJobStatus(job.jobId, session);
        } catch (error) {
          // A newer check owns the state now; this loop's failure is stale.
          if (isSessionCancellation(error) || !isCurrent() || token !== pollToken) return;
          if (!isTransientRequestFailure(error)) {
            markRequestFailure(error, initialJob.jobId);
            return;
          }
          failedPolls += 1;
          if (failedPolls >= DAILY_GENERATION_FAILED_POLLS_BEFORE_NOTICE) {
            markRequestFailure(error, initialJob.jobId);
          }
          continue;
        }
        failedPolls = 0;
        if (!isCurrent() || token !== pollToken) return;
        await observe(job, firstSeenAt);
      }
    })();
  };

  // The answer is noted once per request, however many pages share it.
  const issueSubmission = (automatic = !readerAsked): SubmissionFlight => ({
    issuedAt: deps.now(),
    promise: deps.submitGenerationJob({ devotionalId, dayNumber, jobType: 'day', session }).then(
      (submitted) => {
        notReadyAnswers.delete(identityKey);
        return submitted;
      },
      (error: unknown) => {
        rememberNotReady(identityKey, error, deps.now(), automatic);
        throw error;
      },
    ),
  });

  async function demandBatchedJob(job: GenerationJobResponse): Promise<void> {
    const demandKey = `${identityKey}:${job.jobId}`;
    demandAttempts.add(demandKey);
    const shared = demandFlights.get(demandKey) ?? issueSubmission();
    demandFlights.set(demandKey, shared);

    let issuedAt = shared.issuedAt;
    try {
      const demanded = await shared.promise;
      if (!isCurrent()) return;
      issuedAt = deps.now();
      const authoritative = await deps.pollJobStatus(demanded.jobId, session);
      if (!isCurrent()) return;
      await observe(authoritative);
    } catch (error) {
      if (recordReadOnly(error, issuedAt) || isSessionCancellation(error) || stopFailureRecovery()) return;
      if (error instanceof ApiError && error.status === 409 && error.existingJobId) {
        try {
          const terminal = await deps.pollJobStatus(error.existingJobId, session);
          if (!isCurrent()) return;
          await observe(terminal);
          return;
        } catch (pollError) {
          if (isSessionCancellation(pollError) || !isCurrent()) return;
          markRequestFailure(pollError, job.jobId);
          return;
        }
      }
      markRequestFailure(error, job.jobId);
    } finally {
      if (demandFlights.get(demandKey) === shared) demandFlights.delete(demandKey);
    }
  }

  async function observe(job: GenerationJobResponse, firstSeenAt = deps.now()): Promise<void> {
    if (!isCurrent()) return;
    if (!jobMatchesDay(job, devotionalId, dayNumber)) {
      markInvalid(job.jobId);
      return;
    }

    knownJobs.set(identityKey, job);
    notReadyAnswers.delete(identityKey);
    if (access.refusal != null && job.status !== 'complete') {
      // A job may still finish. Keep observing without promoting or retrying it.
      showReadOnly();
      if (isActiveStatus(job.status)) poll(job);
      return;
    }
    const demandKey = `${identityKey}:${job.jobId}`;
    if (job.status === 'batched' && canMutate && !demandAttempts.has(demandKey)) {
      await demandBatchedJob(job);
      return;
    }
    if (job.status === 'complete') {
      pollToken += 1;
      if (!resultMatchesDay(job, devotionalId, dayNumber)) {
        markInvalid(job.jobId);
        return;
      }
      try {
        const result = normalizeGenerationResult(job.result!, devotionalId, dayNumber);
        if (!isCurrent()) return;
        onDay(devotionalId, result.devotionalDay);
        knownJobs.delete(identityKey);
        publish({ status: 'complete', jobId: job.jobId });
      } catch {
        if (isCurrent()) markInvalid(job.jobId);
      }
      return;
    }

    if (job.status === 'failed') {
      pollToken += 1;
      publish({
        status: 'failed',
        jobId: job.jobId,
        canRetry: canMutate && job.canRetry !== false,
        failureKind: 'job',
        ...(job.canRetry === false ? { retriesExhausted: true as const } : {}),
      });
      return;
    }

    if (isActiveStatus(job.status)) {
      const createdAt = job.createdAt ? Date.parse(job.createdAt) : firstSeenAt;
      const runningSince = Number.isFinite(createdAt) ? createdAt : firstSeenAt;
      publish({
        status: deps.now() - runningSince >= DAILY_GENERATION_SLOW_AFTER_MS ? 'slow' : 'running',
        jobId: job.jobId,
      });
      poll(job);
      return;
    }

    markInvalid(job.jobId);
  }

  const submitShared = (automatic: boolean): SubmissionFlight => {
    const existing = submissionFlights.get(identityKey);
    if (existing) return existing;
    const flight = issueSubmission(automatic);
    submissionFlights.set(identityKey, flight);
    void flight.promise.finally(() => {
      if (submissionFlights.get(identityKey) === flight) submissionFlights.delete(identityKey);
    }).catch(() => undefined);
    return flight;
  };

  // The pacing gate counts only reads the server holds, so a read of the day
  // before that is still queued here makes the server refuse this day.
  const findQueuedPreviousRead = (): SyncPushChange | undefined => (
    dayNumber > 1
      ? deps.peekSyncOutbox().find((change) => isQueuedReadOf(change, devotionalId, dayNumber - 1))
      : undefined
  );

  const discover = async (readSyncAttempted = false): Promise<void> => {
    if (!isCurrent()) return;
    if (!online) {
      markConnectionLost(currentState.status === 'running' || currentState.status === 'slow' ? currentState.jobId : undefined);
      return;
    }
    if (!quiet) publish({ status: 'checking', operation: 'discover' });

    try {
      const discovered = await deps.findDayJob(devotionalId, dayNumber, session);
      if (!isCurrent()) return;
      if (discovered) {
        await observe(discovered);
        return;
      }

      if (dayNumber === 1) {
        const recovered = await deps.recoverCompletedGenerationResult({
          devotionalId,
          dayNumber,
          session,
        });
        if (!isCurrent()) return;
        if (recovered?.devotionalDay) {
          if (recovered.devotionalId !== devotionalId || recovered.devotionalDay.dayNumber !== dayNumber) {
            markInvalid('completed-day-1');
            return;
          }
          onDay(devotionalId, recovered.devotionalDay);
          knownJobs.delete(identityKey);
          publish({ status: 'complete' });
          return;
        }
      }

      const known = knownJobs.get(identityKey);
      if (known) {
        try {
          const authoritative = await deps.pollJobStatus(known.jobId, session);
          if (!isCurrent()) return;
          await observe({
            ...authoritative,
            devotionalId: authoritative.devotionalId ?? known.devotionalId,
            dayNumber: authoritative.dayNumber ?? known.dayNumber,
            jobType: authoritative.jobType ?? known.jobType,
          });
          return;
        } catch (error) {
          if (isSessionCancellation(error) || !isCurrent()) return;
          if (!(error instanceof ApiError) || (error.status !== 400 && error.status !== 404)) {
            markRequestFailure(error, known.jobId);
            return;
          }
          knownJobs.delete(identityKey);
        }
      }

      if (access.refusal != null) {
        publish({ status: 'blocked', reason: 'series-read-only', ...(!canMutate ? { discovered: true as const } : {}) });
        return;
      }
      if (!canMutate) {
        publish({ status: 'idle', discovered: true });
        return;
      }

      // A read of the day before can land at any moment, so only the calendar's
      // answer is worth remembering.
      const answer = notReadyAnswers.get(identityKey);
      if (answer?.byCalendar && !readerAsked && isAnswerFromToday(answer, deps.now()) && answer.until > deps.now()) {
        publish({ status: 'blocked', reason: 'day-not-ready' });
        checkLater();
        return;
      }

      const queuedRead = readSyncAttempted ? undefined : findQueuedPreviousRead();
      // The re-check after a saved read belongs to the ask before it.
      const submission = submitShared(!readerAsked && !readSyncAttempted);
      try {
        const submitted = await submission.promise;
        if (!isCurrent()) return;
        const submittedJob: GenerationJobResponse = {
          ...submitted,
          status: isActiveStatus(submitted.status) ? submitted.status : 'pending',
          devotionalId,
          dayNumber,
          jobType: 'day',
          createdAt: new Date(deps.now()).toISOString(),
        };
        knownJobs.set(identityKey, submittedJob);
        await observe(submittedJob);
      } catch (error) {
        if (recordReadOnly(error, submission.issuedAt) || isSessionCancellation(error) || stopFailureRecovery()) return;
        if (error instanceof ApiError && error.status === 409 && error.existingJobId) {
          const adopted = await deps.pollJobStatus(error.existingJobId, session);
          if (!isCurrent()) return;
          await observe(adopted);
          return;
        }
        // Wait briefly for that read, then check once more. One re-check per
        // discovery keeps a read the server keeps refusing from spending the
        // generate-day budget. With nothing queued, a read this phone holds
        // but never delivered (an app kill mid-push) is queued again first.
        const read = isWaitingOnRead(error) && !readSyncAttempted && dayNumber > 1
          ? queuedRead ?? deps.requeueLocalRead(devotionalId, dayNumber - 1)
          : undefined;
        if (read) {
          publish({ status: 'blocked', reason: 'read-sync-pending' });
          if (stopFailureRecovery()) return;
          const acknowledged = await deps.drainSyncChange(read, session, {
            deadlineAt: deps.now() + DAILY_GENERATION_READ_SYNC_TIMEOUT_MS,
            canStartFollowUp: () => isCurrent() && access.refusal == null,
          });
          if (stopFailureRecovery()) return;
          // A read absent from the outbox landed before the wait could observe it.
          const saved = acknowledged ? acknowledged.status !== 'rejected'
            : !deps.peekSyncOutbox().some((change) => change.table === read.table && change.id === read.id);
          if (saved) {
            await discover(true);
            return;
          }
        }
        markRequestFailure(error);
      }
    } catch (error) {
      if (isSessionCancellation(error) || !isCurrent()) return;
      markRequestFailure(error, currentState.status === 'running' || currentState.status === 'slow' ? currentState.jobId : undefined);
    }
  };

  function check(later = false): Promise<void> {
    if (checkFlight) return checkFlight;
    pollToken += 1;
    quiet = later;
    const flight = discover();
    checkFlight = flight;
    void flight.finally(() => {
      if (checkFlight !== flight) return;
      checkFlight = null;
      readerAsked = false;
      quiet = false;
    }).catch(() => undefined);
    return flight;
  }

  const checkAgain = (): Promise<void> => {
    // Also turns an automatic check already on its way into the reader's own.
    readerAsked = true;
    if (checkFlight && quiet) {
      quiet = false;
      publish({ status: 'checking', operation: 'discover' });
    }
    return check();
  };

  const retry = (): Promise<void> => {
    if (!isCurrent()) return Promise.resolve();
    if (retryFlight) return retryFlight;
    if (currentState.status !== 'failed' || !currentState.canRetry || currentState.failureKind !== 'job') {
      return Promise.resolve();
    }
    if (access.refusal != null) {
      showReadOnly();
      return Promise.resolve();
    }
    if (!online) {
      markConnectionLost(currentState.jobId);
      return Promise.resolve();
    }
    const failedJobId = currentState.jobId;
    const retryKey = `${identityKey}:${failedJobId}`;
    publish({ status: 'checking', operation: 'retry' });
    const shared = retryFlights.get(retryKey) ?? { issuedAt: deps.now(), promise: deps.retryJob(failedJobId, session) };
    retryFlights.set(retryKey, shared);
    const flight = (async () => {
      try {
        const retried = await shared.promise;
        if (!isCurrent()) return;
        const next: GenerationJobResponse = {
          jobId: retried.jobId,
          status: isActiveStatus(retried.status) ? retried.status : 'pending',
          jobType: 'day',
          devotionalId,
          dayNumber,
          createdAt: new Date(deps.now()).toISOString(),
        };
        knownJobs.set(identityKey, next);
        await observe(next);
      } catch (error) {
        if (isSessionCancellation(error)) return;
        // A read-only verdict is about the series, not a job race. Looking up
        // the old failed job again could offer the same forbidden retry.
        if (error instanceof ApiError && error.status === 409 && !isReadOnlySeries(error)) {
          if (!stopFailureRecovery()) await checkAgain();
          return;
        }
        markRequestFailure(error, failedJobId, shared.issuedAt);
      } finally {
        if (retryFlights.get(retryKey) === shared) retryFlights.delete(retryKey);
      }
    })();
    retryFlight = flight;
    void flight.finally(() => {
      if (retryFlight === flight) retryFlight = null;
    }).catch(() => undefined);
    return flight;
  };

  return {
    start: () => check(),
    checkAgain,
    retry,
    setOnline: async (nextOnline) => {
      const reconnected = !online && nextOnline;
      online = nextOnline;
      if (!online) {
        pollToken += 1;
        markConnectionLost(currentState.status === 'running' || currentState.status === 'slow' ? currentState.jobId : undefined);
      } else if (reconnected) {
        await check();
      }
    },
    cancel: () => {
      cancelled = true;
      pollToken += 1;
    },
  };
}

export function resetDailyGenerationRecoveryForTesting(): void {
  submissionFlights.clear();
  retryFlights.clear();
  demandFlights.clear();
  demandAttempts.clear();
  knownJobs.clear();
  notReadyAnswers.clear();
  seriesAccess.clear();
  accessListeners.clear();
}
