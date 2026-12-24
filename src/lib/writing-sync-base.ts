/**
 * What the server is known to hold for writing with unsent changes.
 *
 * The outbox keeps only the newest local copy of a journal entry or a note,
 * and the server keeps whichever copy is dated last. When two devices write on
 * the same day, one of them would lose its words. To merge the two copies, a
 * device needs the text both started from, so it is kept here from the first
 * unsent change until the server accepts one.
 */
import { mmkvStorage } from './mmkv-storage';
import type { SyncPushChange, SyncTable } from './sync-types';

export const WRITING_SYNC_BASES_KEY = 'writing-sync-bases-v1';

export const WRITING_HELD_SINCE_KEY = 'writing-held-since-v1';

/** After a day of refused looks the push goes out anyway, so a page never stays on one phone for good. */
const MAX_HOLD_MS = 24 * 60 * 60 * 1000;

/**
 * How a look at what other devices wrote ended. `refused`: the server answered,
 * but not with something this device could use. `unreached`: no answer came.
 */
export type LookAtOtherDevices = 'seen' | 'refused' | 'unreached';

export type WritingSyncBase = {
  /** The row both sides last agreed on, or null when there was none. */
  data: Record<string, unknown> | null;
  /** The clock of that row. */
  clock: string | null;
  /** Clocks this device sent since. A reply can be lost, so the server may hold any of them. */
  sent: string[];
};

type WritingSyncBases = Record<string, WritingSyncBase>;

/** Enough for any run of failed pushes; the oldest go first. */
const MAX_SENT_CLOCKS = 50;

export function isWritingTable(table: SyncTable): boolean {
  return table === 'journal_entries' || table === 'notes';
}

const baseKey = (table: SyncTable, id: string) => `${table}:${id}`;

function readBases(): WritingSyncBases {
  const raw = mmkvStorage.getItem(WRITING_SYNC_BASES_KEY);
  if (typeof raw !== 'string') return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as WritingSyncBases : {};
  } catch {
    return {};
  }
}

function writeBases(bases: WritingSyncBases): void {
  if (Object.keys(bases).length === 0) mmkvStorage.removeItem(WRITING_SYNC_BASES_KEY);
  else mmkvStorage.setItem(WRITING_SYNC_BASES_KEY, JSON.stringify(bases));
}

export function readWritingSyncBase(table: SyncTable, id: string): WritingSyncBase | undefined {
  return readBases()[baseKey(table, id)];
}

export function setWritingSyncBase(
  table: SyncTable,
  id: string,
  row: { data: Record<string, unknown>; clock: string | null } | null,
): void {
  const bases = readBases();
  const key = baseKey(table, id);
  const clock = row?.clock ?? null;
  // A push sent after that row can still arrive.
  const sent = clock ? (bases[key]?.sent ?? []).filter((sentAt) => sentAt > clock) : [];
  bases[key] = { data: row?.data ?? null, clock, sent };
  writeBases(bases);
}

/** Puts a base back as it was, with the clocks sent since: this device's own late pushes are not another's writing. */
export function restoreWritingSyncBase(table: SyncTable, id: string, base: WritingSyncBase): void {
  writeBases({ ...readBases(), [baseKey(table, id)]: base });
}

export function forgetWritingSyncBases(records: readonly { table: SyncTable; id: string }[]): void {
  const bases = readBases();
  const keys = records.map((record) => baseKey(record.table, record.id)).filter((key) => key in bases);
  if (keys.length === 0) return;
  for (const key of keys) delete bases[key];
  writeBases(bases);
}

/** Before a push leaves: its reply can be lost after the server took it. */
export function noteSentWriting(changes: readonly SyncPushChange[]): void {
  const bases = readBases();
  let noted = false;
  for (const change of changes) {
    const base = isWritingTable(change.table) ? bases[baseKey(change.table, change.id)] : undefined;
    if (!base || base.sent.includes(change.clientUpdatedAt)) continue;
    base.sent = [...base.sent, change.clientUpdatedAt].slice(-MAX_SENT_CLOCKS);
    noted = true;
  }
  if (noted) writeBases(bases);
}

/**
 * The server accepted `change`, so it holds that text now. Writing done since
 * is still queued and was made on top of it; with none, both sides agree.
 */
export function settleAcceptedWriting(change: SyncPushChange, stillQueued: boolean): void {
  if (!isWritingTable(change.table)) return;
  if (stillQueued && !change.deleted) {
    setWritingSyncBase(change.table, change.id, { data: change.data, clock: change.clientUpdatedAt });
  } else forgetWritingSyncBases([change]);
}

/**
 * Whether writing may go out now. The server keeps the copy dated last, so a
 * push made without seeing what other devices wrote can replace it. Until a
 * look succeeds, the writing stays queued here. Time without a connection does
 * not count towards the longest wait: the next look can still succeed.
 */
export function mayPushWriting(look: LookAtOtherDevices, now = Date.now()): boolean {
  if (look === 'unreached') return false;
  const raw = mmkvStorage.getItem(WRITING_HELD_SINCE_KEY);
  const heldSince = typeof raw === 'string' ? Number(raw) : Number.NaN;
  if (look === 'seen') {
    if (raw !== null) mmkvStorage.removeItem(WRITING_HELD_SINCE_KEY);
    return true;
  }
  // A clock moved back would otherwise hold it for longer than a day.
  if (Number.isFinite(heldSince) && heldSince <= now) return now - heldSince >= MAX_HOLD_MS;
  mmkvStorage.setItem(WRITING_HELD_SINCE_KEY, String(now));
  return false;
}
