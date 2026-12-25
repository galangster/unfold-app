/**
 * The three free days a new reader gets. When the reading in setup is
 * finished, the app asks the server to go on with it: that reading becomes
 * day one of a short series, and days two and three are written without
 * Premium. Setup only promises the days once the server has said yes.
 *
 * Nothing here is ever shown as an error. A phone that loses its connection,
 * or is put away while the days are planned, picks up where it was the next
 * time Today opens.
 */
import { Keyboard } from 'react-native';

import { ApiError, pollJobStatus, retryJob, submitGenerationJob, type InitialArcUserContext } from '@/lib/generation-api';
import { captureSyncSession, isSyncSessionCurrent } from '@/lib/generation-session';
import { hasJournalDrafts } from '@/lib/writing-drafts';
import { landFirstDays } from '@/lib/first-days-landing';
import { isFirstDaysSeries } from '@/lib/auto-trial-series';
import { getDeviceTimezone } from '@/lib/device-timezone';
import {
  areFirstDaysPending,
  readFirstDays,
  writeFirstDays,
  type FirstDaysRecord,
} from '@/lib/first-days-record';
import { watchInflightInitialArc } from '@/lib/inflight-initial-arc-watch';
import { logBugError, logBugEvent } from '@/lib/bug-logger';
import { newId } from '@/lib/sync-ids';

/** How often a finished series looks whether the reader has stopped writing (ms). */
const TYPING_CHECK_MS = 1_000;

/** After this many attempts the server ended without a series, the reader keeps the one reading. */
export const FIRST_DAYS_MAX_FAILURES = 6;

/** Days two and three are as long as the reading setup gave (`buildOnboardingSampleGenerationRequest`). */
const FIRST_DAYS_READING_MINUTES = 5;

type Ask = {
  /** What the reader told setup, for the plan. Read when the server is asked. */
  context: () => InitialArcUserContext | null;
  /** True once nobody is on a screen that may take the days, such as Today losing focus. */
  isCancelled?: () => boolean;
};

type Run = { session: number; ask: Ask; done: Promise<void> };

let running: Run | null = null;

/** The run in progress belongs to one test. */
export function resetFirstDaysForTesting(): void {
  running = null;
}

/** The reading in setup is finished. Kept before the first ask, so a kill in between loses nothing. */
export function beginFirstDays(readingId: string): void {
  if (readFirstDays()) return;
  writeFirstDays({ status: 'asking', requestId: newId(), readingId, askedAt: Date.now(), failures: 0 });
}

/**
 * Asks, waits and lands, from wherever the record stands. Never throws. One
 * run at a time: a screen that calls while one goes on takes it over, so the
 * wait setup began is Today's once the reader is there.
 */
export function runFirstDays(ask: Ask): Promise<void> {
  const session = captureSyncSession();
  if (running && running.session === session) {
    running.ask = ask;
    return running.done;
  }
  const run: Run = { session, ask, done: Promise.resolve() };
  running = run;
  run.done = advance(run).catch((error: unknown) => {
    if (isSyncSessionCurrent(session)) void logBugError('generation', error, { phase: 'first-days' });
  }).finally(() => {
    if (running === run) running = null;
  });
  return run.done;
}

/** The record while it is still this reader's and still open. */
function openRecord(session: number): FirstDaysRecord | null {
  if (!isSyncSessionCurrent(session)) return null;
  const record = readFirstDays();
  return areFirstDaysPending(record) ? record : null;
}

async function advance(run: Run): Promise<void> {
  const { session } = run;
  const isCancelled = () => run.ask.isCancelled?.() ?? false;
  const isStopped = () => isCancelled() || !openRecord(session);
  if (isStopped()) return;
  const asked = await submit(run.ask.context, session);
  if (!asked?.jobId || isStopped()) return;

  const outcome = await watchInflightInitialArc({
    jobId: asked.jobId,
    fetchStatus: (jobId) => pollJobStatus(jobId, session),
    fallbackDevotionalId: asked.devotionalId ?? null,
    startedAt: asked.askedAt,
    isCancelled: isStopped,
  });
  if (outcome.kind === 'complete') await untilNothingIsTyped(asked.readingId, isStopped);
  const record = openRecord(session);
  if (!record || isCancelled()) return;

  if (outcome.kind === 'complete') {
    // Only the first days may take over the setup reading and be marked read.
    if (!isFirstDaysSeries({ seriesArc: outcome.result.arc })) {
      writeFirstDays({ ...record, status: 'refused' });
      void logBugEvent('generation', 'first-days-refused', { reason: 'another_series' });
      return;
    }
    const devotionalId = landFirstDays(outcome.result, record.readingId);
    writeFirstDays({ ...record, status: 'landed', devotionalId: devotionalId ?? record.devotionalId });
    void logBugEvent('generation', 'first-days-landed', { devotionalId, deletedHere: devotionalId === null });
    return;
  }
  if (outcome.kind === 'failed') {
    void logBugError('generation', new Error(outcome.message), { phase: `first-days-${outcome.phase}` });
    await keepTrying(record, outcome.phase === 'server-poll' && outcome.canRetry, session);
  }
  // Out of reach or cancelled: the job goes on, and the next run finds it.
}

/** Landing gives the field on Today to the new series, so it never comes in the middle of a sentence. */
async function untilNothingIsTyped(readingId: string, isStopped: () => boolean): Promise<void> {
  while (!isStopped() && (Keyboard.isVisible() || hasJournalDrafts(readingId, 1))) {
    await new Promise((resolve) => { setTimeout(resolve, TYPING_CHECK_MS); });
  }
}

/** Submits the ask unless a job is already out. Null when there is nothing to wait for. */
async function submit(context: Ask['context'], session: number): Promise<FirstDaysRecord | null> {
  const record = openRecord(session);
  if (!record || record.jobId) return record;
  const userContext = context();
  if (!userContext) return null;

  const timeZone = getDeviceTimezone();
  try {
    const job = await submitGenerationJob({
      requestId: record.requestId,
      dayNumber: 1,
      jobType: 'initial_arc',
      userContext: {
        ...userContext,
        readingDuration: FIRST_DAYS_READING_MINUTES,
        continuesFirstReading: true,
        ...(timeZone ? { firstReadingFinished: { at: new Date(record.askedAt).toISOString(), timeZone } } : {}),
      },
      session,
    });
    const asked = openRecord(session);
    if (!asked) return null;
    const next: FirstDaysRecord = {
      ...asked,
      status: 'writing',
      jobId: job.jobId,
      ...(job.devotionalId ? { devotionalId: job.devotionalId } : {}),
    };
    writeFirstDays(next);
    return next;
  } catch (error) {
    const asked = openRecord(session);
    if (!asked) return null;
    // Only the server's own answer ends it. Anything else is asked again later.
    if (error instanceof ApiError && error.code === 'FIRST_DAYS_UNAVAILABLE') {
      writeFirstDays({ ...asked, status: 'refused' });
      void logBugEvent('generation', 'first-days-refused', { reason: error.reason ?? null });
    }
    return null;
  }
}

/** A job that ended without a series: the same job again while the server allows it, otherwise a new ask. */
async function keepTrying(record: FirstDaysRecord, canRetry: boolean, session: number): Promise<void> {
  const failures = record.failures + 1;
  if (failures >= FIRST_DAYS_MAX_FAILURES) {
    writeFirstDays({ ...record, failures, status: 'refused' });
    return;
  }
  let current = record;
  let jobId: string | undefined;
  if (canRetry && record.jobId) {
    jobId = await retryJob(record.jobId, session).then(() => record.jobId, () => undefined);
    const open = openRecord(session);
    if (!open) return;
    current = open;
  }
  // The days were promised, so the record stays "writing". The next run waits
  // on the job, or asks again without one.
  writeFirstDays({ ...current, failures, jobId });
}
