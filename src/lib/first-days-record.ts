/**
 * Where a new reader's three free days stand, kept on disk so an app kill
 * costs nothing: the reading finished during setup is day one, and the server
 * writes days two and three. One record per install, wiped by a full reset.
 *
 * It is separate from the in-flight record of a series the reader asked for
 * (inflight-generation-job.ts): nobody waits on a screen for these days, and
 * a failure is never shown.
 */
import { mmkvStorage } from '@/lib/mmkv-storage';

export const FIRST_DAYS_KEY = 'first-days';

/**
 * asking: the server has not answered yet, or the last attempt ended.
 * writing: the server said yes, so the days can be promised.
 * landed: the series is on this phone.
 * refused: this reader doesn't get them, or they could not be written.
 */
export type FirstDaysStatus = 'asking' | 'writing' | 'landed' | 'refused';

export interface FirstDaysRecord {
  status: FirstDaysStatus;
  /** Sent with every ask, so the server never writes two of these. */
  requestId: string;
  /** The series row the setup reading is kept under until the three days land. */
  readingId: string;
  askedAt: number;
  jobId?: string;
  /** The series the three days land in. */
  devotionalId?: string;
  /** Attempts the server ended without a series. */
  failures: number;
  /** The reader has seen "That was day one", so setup keeps to these days. */
  promised?: boolean;
  /** No answer came in time, so setup went on as usual. The days can still come. */
  wentOnWithout?: boolean;
}

const STATUSES: readonly FirstDaysStatus[] = ['asking', 'writing', 'landed', 'refused'];

const listeners = new Set<() => void>();
/** The last raw value read and what it meant, so a subscriber gets one object per change. */
let cached: { raw: string | null; record: FirstDaysRecord | null } = { raw: null, record: null };

function parse(raw: string | null): FirstDaysRecord | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<FirstDaysRecord> | null;
    if (!value || !STATUSES.includes(value.status as FirstDaysStatus)) return null;
    if (typeof value.requestId !== 'string' || typeof value.readingId !== 'string') return null;
    return {
      status: value.status as FirstDaysStatus,
      requestId: value.requestId,
      readingId: value.readingId,
      askedAt: typeof value.askedAt === 'number' ? value.askedAt : 0,
      failures: typeof value.failures === 'number' ? value.failures : 0,
      ...(typeof value.jobId === 'string' ? { jobId: value.jobId } : {}),
      ...(typeof value.devotionalId === 'string' ? { devotionalId: value.devotionalId } : {}),
      ...(value.promised === true ? { promised: true } : {}),
      ...(value.wentOnWithout === true ? { wentOnWithout: true } : {}),
    };
  } catch {
    return null;
  }
}

export function readFirstDays(): FirstDaysRecord | null {
  const raw = mmkvStorage.getItem(FIRST_DAYS_KEY) as string | null;
  if (raw !== cached.raw) cached = { raw, record: parse(raw) };
  return cached.record;
}

export function writeFirstDays(record: FirstDaysRecord): void {
  mmkvStorage.setItem(FIRST_DAYS_KEY, JSON.stringify(record));
  listeners.forEach((listener) => listener());
}

export function subscribeFirstDays(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The server said yes: the three days are on this phone, or on their way. */
export function hasFirstDays(record: FirstDaysRecord | null): boolean {
  return record?.status === 'writing' || record?.status === 'landed';
}

/** Still something to ask or wait for. */
export function areFirstDaysPending(record: FirstDaysRecord | null): boolean {
  return record?.status === 'asking' || record?.status === 'writing';
}

export function markFirstDaysPromised(): void {
  const record = readFirstDays();
  if (record && !record.promised) writeFirstDays({ ...record, promised: true });
}

export function markWentOnWithoutFirstDays(): void {
  const record = readFirstDays();
  if (record && !record.wentOnWithout) writeFirstDays({ ...record, wentOnWithout: true });
}

/**
 * The reader starts another series. Days the server never said yes to are
 * dropped, so a late yes can't bring a second series beside it.
 */
export function dropUnansweredFirstDays(): void {
  const record = readFirstDays();
  if (record?.status === 'asking') writeFirstDays({ ...record, status: 'refused' });
}
