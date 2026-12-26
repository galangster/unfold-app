import NetInfo from '@react-native-community/netinfo';

import { getAuthHeaders, PRIMARY_BACKEND_URL } from './api-config';
import { clockAfter } from './clock-after';
import { authenticatedFetch } from './device-credential';
import { asNextPick, asTrimmedString, isAutoTrialSeries, isFirstDaysSeries, shouldInsertPulledDevotional } from './auto-trial-series';
import { finishConfirmedResume } from './confirmed-series-resume';
import {
  didDevotionalLifecycleChange,
  extractDevotionalLifecycle,
  mergeDevotionalLifecycle,
  parseLifecycleTimestamp,
} from './devotional-lifecycle';
import { selectSyncedCurrentDevotionalId } from './devotional-resume-selection';
import { clampCurrentDayToSeriesBoundary } from './devotional-series-boundary';
import { isSeriesComplete } from './book-of-seasons';
import { followNewestSeries } from './follow-newest-series';
import { landReplacementFoundByPull } from './initial-arc-result';
import { mmkvStorage } from './mmkv-storage';
import { logger } from './logger';
import { rememberPulledProfile } from './reader-profile-restore';
import { flushUnfoldStorePersist, flushUnfoldStorePersistAsync, recoverHeldDrafts, saveUnfoldStoreWhole, useUnfoldStore } from './store';
import { drainSyncOutbox, enqueueSyncChanges, peekSyncOutbox } from './sync-outbox';
import { areFirstDaysPending, readFirstDays } from './first-days-record';
import { rememberDeletedSeries, wasSeriesDeleted } from './deleted-series';
import {
  buildPersonalDataSyncChange,
  enqueueNote,
  journalEntryBase,
  journalEntryFromSyncData,
  journalEntrySyncData,
  noteBase,
  noteFromSyncData,
  noteSyncData,
  queuedJournalEntries,
} from './personal-data-sync-records';
import { LAST_PULLED_AT_KEY } from './damaged-library';
import { newId } from './sync-ids';
import { asArray, asBoolean, asNumber, asRecord, asString } from './sync-row-values';
import {
  canonicalJournalEntryId,
  mergeJournalEntryDuplicates,
  mergeJournalEntryThreeWay,
  onlyFillsEmptyFields,
} from './journal-entry-merge';
import { entryTexts } from './journal-words';
import { hasMeaningfulNoteContent } from './note-html';
import { parkJournalPages } from './kept-journal-pages';
import { asOwnNote, holdsNoteWords, mergeNoteThreeWay, parkNote, sameWords } from './note-merge';
import {
  forgetWritingSyncBases,
  noteSentWriting,
  readWritingSyncBase,
  setWritingSyncBase,
  type LookAtOtherDevices,
} from './writing-sync-base';
import type {
  BibleHighlight,
  BibleReadingPosition,
  Bookmark,
  CheckIn,
  Devotional,
  DevotionalDay,
  Highlight,
  JournalEntry,
  MethodUsageRecord,
  Note,
  NoteFolder,
  SeriesPersonaRecord,
  UsedScripture,
} from './store';
import { flushCompanionChatPersistAsync, useCompanionChatStore } from './companion-chat-store';
import { forgetCompanionDraft, markCompanionDraftEmptied } from './companion-drafts';
import { forgetCheckedChats } from './crisis-words';
import type { CompanionMessage, Conversation } from './companion-chat-store';
import type { SyncPullResponse, SyncPulledRecord, SyncPushResult, SyncTable } from './sync-types';
import {
  assertSyncSessionCurrent,
  captureSyncSession,
  isLocalResetInProgress,
  isSyncSessionCurrent,
  registerSyncTransport,
  SyncSessionInvalidatedError,
} from './sync-session-fence';

export { LAST_PULLED_AT_KEY };

type PullAllUserDataOptions = {
  /** Force a first-sync style restore. Normal app-start pulls should stay incremental. */
  full?: boolean;
};

function syncGet(key: string): string | null {
  const value = mmkvStorage.getItem(key);
  return value instanceof Promise ? null : value;
}

function asPositiveInteger(value: unknown): number | undefined {
  const parsed = asNumber(value);
  return parsed !== undefined && Number.isInteger(parsed) && parsed > 0 ? parsed : undefined;
}

type PendingClientUpdatedAtByRecord = Map<string, string>;

function pendingKey(table: SyncTable, id: string): string {
  return `${table}:${id}`;
}

function pendingClientUpdatedAtsByRecord(): PendingClientUpdatedAtByRecord {
  const pending = new Map<string, string>();
  for (const change of peekSyncOutbox()) {
    const key = pendingKey(change.table, change.id);
    const existing = pending.get(key);
    if (!existing || change.clientUpdatedAt > existing) {
      pending.set(key, change.clientUpdatedAt);
    }
  }
  return pending;
}

function pendingDeletedRecords(): Set<string> {
  return new Set(
    peekSyncOutbox().filter((change) => change.deleted).map((change) => pendingKey(change.table, change.id)),
  );
}

/**
 * The clock for a merged entry queued as a repair: later than now, than the
 * entries it folds, and than a change already queued for it. Older than any
 * of them, the repair would lose to an unmerged snapshot in the queue or to
 * the server's row, even after the device clock moved back.
 */
function repairClock(now: string, folded: string | undefined, pending: string | undefined): string {
  return [now, clockAfter(folded) ?? now, clockAfter(pending) ?? now].reduce((latest, value) => (value > latest ? value : latest));
}

function pendingDevotionalArchivedStateAtById(): Map<string, string> {
  const pending = new Map<string, string>();
  for (const change of peekSyncOutbox()) {
    if (change.table !== 'devotionals' || change.deleted) continue;
    const archivedStateAt = parseLifecycleTimestamp(asRecord(change.data).archivedStateAt);
    if (typeof archivedStateAt !== 'string') continue;
    const existing = pending.get(change.id);
    if (!existing || existing < archivedStateAt) pending.set(change.id, archivedStateAt);
  }
  return pending;
}

function pendingBibleReadingByChapter(): Map<string, string> {
  const pending = new Map<string, string>();
  for (const change of peekSyncOutbox()) {
    if (change.table !== 'bible_reading_positions' || change.deleted) continue;
    const data = asRecord(change.data);
    const bookId = asNumber(data.bookId);
    const chapter = asNumber(data.chapter);
    if (!bookId || !chapter) continue;
    const key = `${bookId}:${chapter}`;
    const existing = pending.get(key);
    if (!existing || change.clientUpdatedAt > existing) {
      pending.set(key, change.clientUpdatedAt);
    }
  }
  return pending;
}

function recordClientUpdatedAt(record: SyncPulledRecord): string | undefined {
  return asString(asRecord(record.data).clientUpdatedAt);
}

function recordUpdatedAt(record: SyncPulledRecord): string {
  return recordClientUpdatedAt(record) ?? record.updatedAt;
}

function localUpdatedAt(value: { updatedAt?: string; createdAt?: string } | undefined): string | undefined {
  return value?.updatedAt ?? value?.createdAt;
}

function shouldApply(
  record: SyncPulledRecord,
  current: { updatedAt?: string; createdAt?: string } | undefined,
  table: SyncTable,
  pendingClientUpdatedAtByRecord: PendingClientUpdatedAtByRecord,
): boolean {
  const pendingClientUpdatedAt = pendingClientUpdatedAtByRecord.get(pendingKey(table, record.id));
  const remoteClientUpdatedAt = recordClientUpdatedAt(record);
  if (pendingClientUpdatedAt && (!remoteClientUpdatedAt || pendingClientUpdatedAt > remoteClientUpdatedAt)) {
    return false;
  }
  const currentUpdatedAt = localUpdatedAt(current);
  return !currentUpdatedAt || recordUpdatedAt(record) > currentUpdatedAt;
}

function upsertRecord<T extends { id?: string; updatedAt?: string; createdAt?: string }>(
  items: T[],
  record: SyncPulledRecord,
  table: SyncTable,
  pendingClientUpdatedAtByRecord: PendingClientUpdatedAtByRecord,
  mapper: (record: SyncPulledRecord) => T | null
): T[] {
  const existing = items.find((item) => item.id === record.id);
  if (!shouldApply(record, existing, table, pendingClientUpdatedAtByRecord)) return items;
  if (record.deleted) return items.filter((item) => item.id !== record.id);
  const mapped = mapper(record);
  if (!mapped) return items;
  const mappedId = mapped.id;
  if (!mappedId) return items;
  return existing
    ? items.map((item) => (item.id === mappedId ? mapped : item))
    : [mapped, ...items];
}

/**
 * One entry per (devotionalId, dayNumber), without touching a store that is
 * already canonical. Only days that actually gained a second entry are
 * rewritten, so an ordinary pull returns the same array it was given.
 */
function collapseJournalEntryDays(entries: JournalEntry[]): JournalEntry[] {
  const seen = new Set<string>();
  let duplicated = false;
  for (const entry of entries) {
    if (!entry || typeof entry.devotionalId !== 'string' || typeof entry.dayNumber !== 'number') continue;
    const key = `${entry.devotionalId}|${entry.dayNumber}`;
    if (seen.has(key)) { duplicated = true; break; }
    seen.add(key);
  }
  if (!duplicated) return entries;
  const keyable = entries.filter(
    (entry) => entry && typeof entry.devotionalId === 'string' && typeof entry.dayNumber === 'number'
  );
  const rest = entries.filter((entry) => entry && !keyable.includes(entry));
  return [...mergeJournalEntryDuplicates(keyable), ...rest];
}

/**
 * The entries a collapse moved to a canonical id or merged. The server holds
 * neither under the canonical id, so a later pull of that row, written from
 * an unmerged copy, would replace the folded writing on this device.
 */
function journalEntriesChangedByCollapse(before: JournalEntry[], after: JournalEntry[]): Set<string> {
  const changed = new Set<string>();
  if (after === before) return changed;
  for (const entry of after) {
    const prior = before.find((candidate) => candidate.id === entry.id);
    if (!prior || JSON.stringify(journalEntrySyncData(prior)) !== JSON.stringify(journalEntrySyncData(entry))) {
      changed.add(entry.id);
    }
  }
  return changed;
}

function mapJournalEntry(record: SyncPulledRecord): JournalEntry | null {
  return journalEntryFromSyncData(record.id, record.data, recordUpdatedAt(record));
}

function mapBookmark(record: SyncPulledRecord): Bookmark | null {
  const row = asRecord(record.data);
  const devotionalId = asString(row.devotionalId);
  const dayNumber = asNumber(row.dayNumber);
  if (!devotionalId || !dayNumber) return null;
  return {
    id: record.id,
    devotionalId,
    devotionalTitle: asString(row.devotionalTitle) ?? '',
    dayNumber,
    dayTitle: asString(row.dayTitle) ?? '',
    scriptureReference: asString(row.scriptureReference) ?? '',
    scriptureText: asString(row.scriptureText) ?? '',
    savedAt: asString(row.savedAt) ?? recordUpdatedAt(record),
    updatedAt: recordUpdatedAt(record),
  };
}

function mapHighlight(record: SyncPulledRecord): Highlight | null {
  const row = asRecord(record.data);
  const devotionalId = asString(row.devotionalId);
  const dayNumber = asNumber(row.dayNumber);
  const highlightedText = asString(row.highlightedText);
  if (!devotionalId || !dayNumber || !highlightedText) return null;
  return {
    id: record.id,
    devotionalId,
    devotionalTitle: asString(row.devotionalTitle) ?? '',
    dayNumber,
    dayTitle: asString(row.dayTitle) ?? '',
    highlightedText,
    serializedRange: asString(row.serializedRange),
    color: asString(row.color) as Highlight['color'],
    contextBefore: asString(row.contextBefore),
    contextAfter: asString(row.contextAfter),
    createdAt: asString(row.createdAt) ?? recordUpdatedAt(record),
    updatedAt: recordUpdatedAt(record),
  };
}

function mapBibleHighlight(record: SyncPulledRecord): BibleHighlight | null {
  const row = asRecord(record.data);
  const bookId = asNumber(row.bookId);
  const chapter = asNumber(row.chapter);
  const verseStart = asNumber(row.verseStart);
  const verseEnd = asNumber(row.verseEnd) ?? verseStart;
  if (!bookId || !chapter || !verseStart || !verseEnd) return null;
  return {
    id: record.id,
    bookId,
    bookName: asString(row.bookName) ?? '',
    chapter,
    verseStart,
    verseEnd,
    text: asString(row.text) ?? '',
    color: (row.color === null ? null : asString(row.color) ?? null) as BibleHighlight['color'],
    note: asString(row.note),
    translation: asString(row.translation) ?? 'BSB',
    createdAt: asString(row.createdAt) ?? recordUpdatedAt(record),
    updatedAt: recordUpdatedAt(record),
  };
}

function bibleReadingChapterKey(row: { bookId: number; chapter: number }): string {
  return `${row.bookId}:${row.chapter}`;
}

function bibleReadingContentClock(row: { updatedAt?: string; createdAt?: string } | undefined): string {
  return localUpdatedAt(row) ?? '';
}

function bibleReadingTime(row: BibleReadingPosition): string {
  return row.lastReadAt || row.updatedAt || '';
}

function pendingBibleReadingWriteIsNewer(
  record: SyncPulledRecord,
  pendingByRecord: PendingClientUpdatedAtByRecord,
): boolean {
  const pendingClientUpdatedAt = pendingByRecord.get(pendingKey('bible_reading_positions', record.id));
  const remoteClientUpdatedAt = recordClientUpdatedAt(record);
  return Boolean(pendingClientUpdatedAt && (!remoteClientUpdatedAt || pendingClientUpdatedAt > remoteClientUpdatedAt));
}

function newestBibleReadingRow(rows: BibleReadingPosition[]): BibleReadingPosition | undefined {
  return rows.reduce<BibleReadingPosition | undefined>((best, row) => {
    if (!best) return row;
    return bibleReadingContentClock(row) > bibleReadingContentClock(best) ? row : best;
  }, undefined);
}

function coalesceBibleReadingChapters(items: BibleReadingPosition[]): BibleReadingPosition[] {
  const winners = new Map<string, BibleReadingPosition>();
  for (const item of items) {
    const key = bibleReadingChapterKey(item);
    const existing = winners.get(key);
    if (!existing || bibleReadingContentClock(item) > bibleReadingContentClock(existing)) {
      winners.set(key, item);
    }
  }
  return [...winners.values()];
}

function uniquifyBibleReadingIds(
  items: BibleReadingPosition[],
  keep: BibleReadingPosition | undefined,
): BibleReadingPosition[] {
  const used = new Set<string>();
  if (keep?.id) used.add(keep.id);
  return items.map((item) => {
    if (item === keep) return item;
    if (item.id && !used.has(item.id)) {
      used.add(item.id);
      return item;
    }
    const nextId = newId();
    used.add(nextId);
    return { ...item, id: nextId };
  });
}

function finalizeBibleReadingHistory(
  items: BibleReadingPosition[],
  keep: BibleReadingPosition | undefined,
): BibleReadingPosition[] {
  const coalesced = coalesceBibleReadingChapters(items);
  const keepRow = keep
    ? coalesced.find((item) => item === keep)
    : undefined;
  return uniquifyBibleReadingIds(coalesced, keepRow)
    .sort((left, right) => {
      const rightTime = bibleReadingTime(right);
      const leftTime = bibleReadingTime(left);
      if (rightTime > leftTime) return 1;
      if (rightTime < leftTime) return -1;
      return 0;
    })
    .slice(0, 100);
}

function upsertBibleReadingHistory(
  items: BibleReadingPosition[],
  record: SyncPulledRecord,
  pendingByRecord: PendingClientUpdatedAtByRecord,
  pendingByChapter: Map<string, string>,
): BibleReadingPosition[] {
  if (record.deleted) {
    const existing = newestBibleReadingRow(items.filter((item) => item.id === record.id));
    if (!shouldApply(record, existing, 'bible_reading_positions', pendingByRecord)) return items;
    return items.filter((item) => item.id !== record.id);
  }

  const mapped = mapBibleReadingPosition(record);
  if (!mapped?.id) return items;

  if (pendingBibleReadingWriteIsNewer(record, pendingByRecord)) return items;

  const pendingChapterAt = pendingByChapter.get(`${mapped.bookId}:${mapped.chapter}`);
  const remoteClientUpdatedAt = recordClientUpdatedAt(record);
  if (pendingChapterAt && (!remoteClientUpdatedAt || pendingChapterAt > remoteClientUpdatedAt)) {
    return items;
  }

  const incomingClock = recordUpdatedAt(record);
  const sameIdWinner = newestBibleReadingRow(items.filter((item) => item.id === mapped.id));
  const sameIdClock = bibleReadingContentClock(sameIdWinner);
  if (sameIdWinner && sameIdClock && incomingClock < sameIdClock) {
    return items;
  }
  if (
    sameIdWinner
    && sameIdClock
    && incomingClock === sameIdClock
    && (sameIdWinner.bookId !== mapped.bookId || sameIdWinner.chapter !== mapped.chapter)
  ) {
    return items;
  }

  const destWinner = newestBibleReadingRow(
    items.filter((item) => item.bookId === mapped.bookId && item.chapter === mapped.chapter),
  );
  const destClock = bibleReadingContentClock(destWinner);

  if (destWinner && destClock && incomingClock < destClock) {
    return items;
  }

  if (destWinner && destClock && incomingClock === destClock) {
    if (destWinner.translation !== mapped.translation) return items;
    if (destWinner.id === mapped.id) return items;
    const incomingRow = { ...destWinner, id: mapped.id };
    return finalizeBibleReadingHistory(
      items.map((item) => (item === destWinner ? incomingRow : item)),
      incomingRow,
    );
  }

  return finalizeBibleReadingHistory([mapped, ...items], mapped);
}

function mapBibleReadingPosition(record: SyncPulledRecord): BibleReadingPosition | null {
  const row = asRecord(record.data);
  const bookId = asNumber(row.bookId);
  const chapter = asNumber(row.chapter);
  if (!bookId || !chapter) return null;
  return {
    id: record.id,
    bookId,
    bookName: asString(row.bookName) ?? '',
    chapter,
    verse: asPositiveInteger(row.verse),
    translation: asString(row.translation) ?? 'BSB',
    lastReadAt: asString(row.lastReadAt) ?? recordUpdatedAt(record),
    updatedAt: recordUpdatedAt(record),
  };
}

function mapCheckIn(record: SyncPulledRecord): CheckIn | null {
  const row = asRecord(record.data);
  const devotionalId = asString(row.devotionalId);
  const dayNumber = asNumber(row.dayNumber);
  const mood = asNumber(row.mood) as CheckIn['mood'] | undefined;
  if (!devotionalId || !dayNumber || !mood) return null;
  return {
    id: record.id,
    devotionalId,
    dayNumber,
    mood,
    moodLabel: asString(row.moodLabel) ?? '',
    chipAnswer: asString(row.chipAnswer),
    freeText: asString(row.freeText),
    createdAt: asString(row.createdAt) ?? recordUpdatedAt(record),
    timeOfDay: (asString(row.timeOfDay) ?? 'companion') as CheckIn['timeOfDay'],
    updatedAt: recordUpdatedAt(record),
  };
}

function mapNote(record: SyncPulledRecord): Note {
  return noteFromSyncData(record.id, record.data, recordUpdatedAt(record));
}

function mapNoteFolder(record: SyncPulledRecord): NoteFolder | null {
  const row = asRecord(record.data);
  return {
    id: record.id,
    name: asString(row.name) ?? '',
    color: asString(row.color),
    parentId: asString(row.parentId),
    sortOrder: asNumber(row.sortOrder) ?? 0,
    createdAt: asString(row.createdAt) ?? recordUpdatedAt(record),
    updatedAt: recordUpdatedAt(record),
  };
}

function mapUsedScripture(record: SyncPulledRecord): UsedScripture | null {
  const row = asRecord(record.data);
  const reference = asString(row.reference);
  const devotionalId = asString(row.devotionalId);
  if (!reference || !devotionalId) return null;
  return {
    id: record.id,
    reference,
    book: asString(row.book) ?? '',
    usedAt: asString(row.usedAt) ?? recordUpdatedAt(record),
    devotionalId,
    updatedAt: recordUpdatedAt(record),
  };
}

function mapSeriesPersona(record: SyncPulledRecord): SeriesPersonaRecord | null {
  const row = asRecord(record.data);
  const devotionalId = asString(row.devotionalId);
  if (!devotionalId) return null;
  return {
    id: record.id,
    devotionalId,
    primaryTrait: asString(row.primaryTrait) ?? '',
    secondaryTrait: asString(row.secondaryTrait) ?? '',
    templateSeed: asNumber(row.templateSeed) ?? 0,
    createdAt: asString(row.createdAt) ?? recordUpdatedAt(record),
    updatedAt: recordUpdatedAt(record),
  };
}

function mapMethodUsage(record: SyncPulledRecord): MethodUsageRecord | null {
  const row = asRecord(record.data);
  const methodId = asString(row.methodId);
  const devotionalId = asString(row.devotionalId);
  const dayNumber = asNumber(row.dayNumber);
  if (!methodId || !devotionalId || !dayNumber) return null;
  return {
    id: record.id,
    methodId,
    devotionalId,
    dayNumber,
    usedAt: asString(row.usedAt) ?? recordUpdatedAt(record),
    updatedAt: recordUpdatedAt(record),
  };
}

function mapDevotional(record: SyncPulledRecord, current?: Devotional): Devotional | null {
  const row = asRecord(record.data);
  const now = recordUpdatedAt(record);
  // Calendar anchor for day gating. If this is ever undefined,
  // getCalendarDayNumber() returns null and isCurrentDayAfterCalendarDay()
  // fails CLOSED — pinning the reader to whatever day was read today and
  // locking catch-up users out of days they are entitled to. Prefer the
  // server's value, then whatever we already had, then the creation date.
  const syncedSeriesStartDate = asString(row.seriesStartDate);

  if (current) {
    return {
      ...current,
      title: asString(row.title) ?? current.title,
      totalDays: asNumber(row.totalDays) ?? current.totalDays,
      currentDay: asNumber(row.currentDay) ?? current.currentDay,
      seriesArc: row.seriesArc ? asRecord(row.seriesArc) as unknown as Devotional['seriesArc'] : current.seriesArc,
      seriesStartDate:
        syncedSeriesStartDate ?? current.seriesStartDate ?? current.createdAt,
      updatedAt: now,
    };
  }

  const createdAt = asString(row.createdAt) ?? now;

  return {
    id: record.id,
    title: asString(row.title) ?? 'Restored devotional',
    totalDays: asNumber(row.totalDays) ?? 1,
    currentDay: asNumber(row.currentDay) ?? 1,
    days: [],
    createdAt,
    seriesStartDate: syncedSeriesStartDate ?? createdAt,
    userContext: { name: '', aboutMe: '', currentSituation: '', emotionalState: '' },
    seriesArc: asRecord(row.seriesArc) as unknown as Devotional['seriesArc'],
    progressiveMemory: asRecord(row.progressiveMemory) as unknown as Devotional['progressiveMemory'],
    generationMode: (asString(row.generationMode) ?? 'progressive') as Devotional['generationMode'],
    updatedAt: now,
  };
}

/**
 * Progress only moves forward. A series row the server stamped after a day was
 * finished here still holds the earlier day: taking it would send Today back
 * to a finished reading that cannot be finished again.
 */
function forwardCurrentDay(local: Devotional, next: Devotional, pulledCurrentDay: unknown): number {
  return clampCurrentDayToSeriesBoundary(
    Math.max(local.currentDay || 1, asNumber(pulledCurrentDay) ?? 1),
    next,
  );
}

/**
 * A finished day stays finished, whichever side holds the newer row. The server
 * saves a read without moving the row's content clock, so the read can arrive
 * on a row older than this device's copy.
 */
function keepFinishedDay(day: DevotionalDay, finished: DevotionalDay | undefined): DevotionalDay {
  if (day.isRead || !finished?.isRead) return day;
  return { ...day, isRead: true, readAt: finished.readAt, isRevealed: finished.isRevealed ?? day.isRevealed };
}

function mapDevotionalDay(record: SyncPulledRecord): DevotionalDay | null {
  const row = asRecord(record.data);
  const content = asRecord(row.content);
  const devotionalId = asString(row.devotionalId) ?? asString(content.devotionalId);
  const dayNumber = asNumber(row.dayNumber) ?? asNumber(content.dayNumber);
  const title = asString(row.title) ?? asString(content.title);
  const scriptureReference = asString(row.scriptureReference) ?? asString(content.scriptureReference);
  const scriptureText = asString(row.scriptureText) ?? asString(content.scriptureText);
  const bodyText = asString(row.bodyText) ?? asString(content.bodyText);
  const quotableLine = asString(row.quotableLine) ?? asString(content.quotableLine);
  if (!devotionalId || !dayNumber || !title || !scriptureReference || !scriptureText || !bodyText || !quotableLine) return null;

  const nextPickLine = asTrimmedString(content.nextPickLine ?? row.nextPickLine);

  return {
    ...content,
    id: record.id,
    devotionalId,
    dayNumber,
    title,
    scriptureReference,
    scriptureText,
    bodyText,
    quotableLine,
    isRead: asBoolean(row.isRead) ?? asBoolean(content.isRead) ?? false,
    readAt: asString(row.readAt) ?? asString(content.readAt),
    shapedByCheckIn: content.shapedByCheckIn === true ? true : undefined,
    nextPick: asNextPick(content.nextPick),
    nextPickLine,
    updatedAt: recordUpdatedAt(record),
  } as DevotionalDay;
}

function mapConversation(record: SyncPulledRecord, current?: Conversation): Conversation | null {
  const row = asRecord(record.data);
  const lastMessageAt = Date.parse(asString(row.lastMessageAt) ?? recordUpdatedAt(record));
  const startedAt = Date.parse(asString(row.startedAt) ?? asString(row.createdAt) ?? recordUpdatedAt(record));
  const remotePinned = asBoolean(row.pinned);
  return {
    id: record.id,
    messages: current?.messages ?? [],
    createdAt: Number.isFinite(startedAt) ? startedAt : Date.now(),
    lastMessageAt: Number.isFinite(lastMessageAt) ? lastMessageAt : Date.now(),
    title: asString(row.summary) ?? current?.title ?? null,
    topicTags: asArray<string>(row.topicTags),
    archived: asBoolean(row.archived) ?? current?.archived ?? false,
    pinned: remotePinned === undefined ? current?.pinned : remotePinned,
    updatedAt: recordUpdatedAt(record),
  };
}

/** Absent `errorCopy` is a legacy record — keep the local cause. `''` is a user-stop clear. */
function pulledCompanionErrorCopy(
  row: Record<string, unknown>,
  status: CompanionMessage['status'],
  currentErrorCopy?: string,
): string | undefined {
  if (status === 'complete') return undefined;
  if (!('errorCopy' in row)) return currentErrorCopy;
  return asString(row.errorCopy);
}

function mapMessage(
  record: SyncPulledRecord,
  current?: CompanionMessage,
): (CompanionMessage & { conversationId: string }) | null {
  const row = asRecord(record.data);
  const conversationId = asString(row.conversationId);
  if (!conversationId) return null;
  const remoteInterrupted = asBoolean(row.interrupted);
  const status = (asString(row.status) ?? 'complete') as CompanionMessage['status'];
  return {
    id: record.id,
    conversationId,
    role: (asString(row.role) === 'user' ? 'user' : 'companion'),
    content: asString(row.content) ?? '',
    timestamp: Date.parse(asString(row.timestamp) ?? recordUpdatedAt(record)),
    status,
    citations: asArray(row.citations) as CompanionMessage['citations'],
    suggestions: asArray<string>(row.suggestions),
    feedback: (asString(row.feedback) as CompanionMessage['feedback']) ?? null,
    feedbackReason: asString(row.feedbackReason) ?? null,
    deepLinks: asArray(row.deepLinks) as CompanionMessage['deepLinks'],
    earlierChats: current?.earlierChats,
    remembered: current?.remembered,
    // What was done is this phone's to show and undo. It is never read from a row.
    action: current?.action,
    interrupted: remoteInterrupted === undefined ? current?.interrupted : remoteInterrupted,
    errorCopy: pulledCompanionErrorCopy(row, status, current?.errorCopy),
    updatedAt: recordUpdatedAt(record),
  };
}

/**
 * How another device's copy of a piece of writing meets this device's unsent
 * one. Null when there is nothing to merge: this device has no unsent change,
 * or the row is one it already had or sent itself.
 *
 * `rejected` marks the server's answer to a push it refused. The change has
 * left the queue then, so nothing else says that this device's text is unsent.
 */
function unsentWriting(
  table: 'journal_entries' | 'notes',
  record: SyncPulledRecord,
  queued: string | undefined,
  rejected: boolean,
): { base: 'remote' | 'kept' | 'unknown' } | null {
  if (record.deleted || (!queued && !rejected)) return null;
  const base = readWritingSyncBase(table, record.id);
  const clock = recordUpdatedAt(record);
  if (base && (base.clock === clock || base.sent.includes(clock))) {
    // Its own earlier copy. A refused push was written on top of it.
    return rejected ? { base: 'remote' } : null;
  }
  if (rejected) return { base: base ? 'kept' : 'unknown' };
  // A row with no writer's clock cannot be placed before or after this one's.
  if (!recordClientUpdatedAt(record)) return null;
  // A late answer can carry a row older than the one this device started from.
  if (base) return !base.clock || clock > base.clock ? { base: 'kept' } : null;
  return queued && clock > queued ? { base: 'unknown' } : null;
}

type MergedWriting<T> = { merged: T; remote: T; record: SyncPulledRecord };

function applyMainStoreChanges(
  payload: SyncPullResponse,
  { holdsEverySeries, rejectedPushes }: { holdsEverySeries: boolean; rejectedPushes: boolean },
): void {
  const changes = payload.changes;
  const pendingByRecord = pendingClientUpdatedAtsByRecord();
  const pendingByChapter = pendingBibleReadingByChapter();
  const pendingLifecycleById = pendingDevotionalArchivedStateAtById();
  const collapsedAt = new Date().toISOString();
  const pendingDeletes = pendingDeletedRecords();
  const queuedEntries = queuedJournalEntries();
  const pendingLive = (table: SyncTable, id: string) => (
    pendingDeletes.has(pendingKey(table, id)) ? undefined : pendingByRecord.get(pendingKey(table, id))
  );
  let collapsedJournalEntries: JournalEntry[] = [];
  let deletedJournalPages: JournalEntry[] = [];
  /** Pages still live here after another device deleted their series. */
  let leftPages: JournalEntry[] = [];
  let mergedEntries: MergedWriting<JournalEntry>[] = [];
  let mergedNotes: MergedWriting<Note>[] = [];
  /** Notes whose queued delete replaces words this device had not seen. */
  const overwrittenByDelete = new Set<string>();
  let keptNoteCopies: Note[] = [];
  useUnfoldStore.setState((state) => {
    const previousDevotionals = state.devotionals;
    let devotionals = previousDevotionals;
    const incomingDevotionals = changes.devotionals ?? [];
    const firstDays = readFirstDays();
    // Also when this phone gave up on days the server had already begun: they
    // come with a sync, and nothing would move the reader's page to them.
    const isReadingReplaced = areFirstDaysPending(firstDays) || (firstDays?.status === 'refused'
      && (devotionals.some(isFirstDaysSeries) || incomingDevotionals.some((record) => (
        !record.deleted && isFirstDaysSeries({ seriesArc: asRecord(asRecord(record.data).seriesArc) })))));
    const replacedReadingId = isReadingReplaced ? firstDays?.readingId : undefined;
    const hasAutoTrialSeries = devotionals.some(isAutoTrialSeries)
      || incomingDevotionals.some((record) => {
        if (record.deleted) return false;
        const current = devotionals.find((item) => item.id === record.id);
        if (!shouldApply(record, current, 'devotionals', pendingByRecord)) return false;
        return isAutoTrialSeries({
          seriesArc: asRecord(asRecord(record.data).seriesArc),
        });
      });
    // Series this pull deleted. A journal repair must not rebuild their days.
    const acceptedSeriesDeletes = new Map<string, string>();
    // Only a series this device still held. A full pull brings old deletes again,
    // and a page typed since must not go with them.
    const isOfRemovedSeries = ({ devotionalId }: JournalEntry) => acceptedSeriesDeletes.has(devotionalId)
      && previousDevotionals.some((item) => item.id === devotionalId);
    for (const record of incomingDevotionals) {
      const current = devotionals.find((item) => item.id === record.id);
      const contentShouldApply = shouldApply(record, current, 'devotionals', pendingByRecord);
      const mergedLifecycle = mergeDevotionalLifecycle({
        local: current,
        incoming: extractDevotionalLifecycle(asRecord(record.data)),
        pendingArchivedStateAt: pendingLifecycleById.get(record.id),
      });
      const lifecycleChanged = didDevotionalLifecycleChange(current, mergedLifecycle);
      // Tombstones stay content-LWW. Archive/resume uses archivedStateAt, so a
      // pending read must not block a newer remote lifecycle decision.
      if (record.deleted) {
        if (!contentShouldApply) continue;
        // The server replaced the setup reading with the first days, which
        // take over what the reader left on it when they land (landFirstDays).
        if (record.id === replacedReadingId) continue;
        acceptedSeriesDeletes.set(record.id, recordUpdatedAt(record));
        rememberDeletedSeries(record.id, record.updatedAt);
        devotionals = devotionals.filter((item) => item.id !== record.id);
        continue;
      }
      if (current && !contentShouldApply) {
        // Another device's progress can arrive under a clock older than this
        // device's own copy of the row.
        const currentDay = forwardCurrentDay(current, current, asRecord(record.data).currentDay);
        if (currentDay > current.currentDay) {
          devotionals = devotionals.map((item) => (item.id === record.id ? { ...item, currentDay } : item));
        }
      }
      if (!contentShouldApply && !lifecycleChanged) continue;
      if (contentShouldApply) {
        const mapped = mapDevotional(record, current);
        if (!mapped) {
          if (current && lifecycleChanged) {
            devotionals = devotionals.map((item) => (
              item.id === record.id ? { ...item, ...mergedLifecycle } : item
            ));
          }
          continue;
        }
        const next = { ...mapped, ...mergedLifecycle };
        if (current) {
          next.currentDay = forwardCurrentDay(current, next, mapped.currentDay);
          devotionals = devotionals.map((item) => (item.id === record.id ? next : item));
          continue;
        }
        if (!shouldInsertPulledDevotional(next, hasAutoTrialSeries)) continue;
        // A reply that left the server before a delete applied here is older
        // than the delete and does not bring the series back.
        if (wasSeriesDeleted(record.id, record.updatedAt)) continue;
        devotionals = [next, ...devotionals];
        continue;
      }
      if (current && lifecycleChanged) {
        devotionals = devotionals.map((item) => (
          item.id === record.id ? { ...item, ...mergedLifecycle } : item
        ));
      }
    }

    for (const record of changes.devotional_days ?? []) {
      const day = mapDevotionalDay(record);
      const devotionalId = day?.devotionalId ?? asString(asRecord(record.data).devotionalId);
      if (!devotionalId || (record.deleted && devotionalId === replacedReadingId)) continue;
      devotionals = devotionals.map((devotional) => {
        if (devotional.id !== devotionalId) return devotional;
        const existing = devotional.days.find(
          (item) => item.id === record.id || (day ? item.id === day.id || item.dayNumber === day.dayNumber : false),
        );
        if (!shouldApply(record, existing, 'devotional_days', pendingByRecord)) {
          // The content stays, but a day another device finished is finished.
          if (record.deleted || !existing || existing.isRead || !day?.isRead) return devotional;
          return {
            ...devotional,
            days: devotional.days.map((item) => (item === existing ? keepFinishedDay(existing, day) : item)),
          };
        }
        if (record.deleted) return { ...devotional, days: devotional.days.filter((item) => item.id !== record.id) };
        if (!day) return devotional;
        // The act answer and the reveal are local-only, so a newer server row
        // never carries them.
        const days = existing
          ? devotional.days.map((item) => (item.id === existing.id || item.dayNumber === day.dayNumber
            ? {
                ...keepFinishedDay(day, item),
                isRevealed: item.isRevealed || day.isRevealed,
                actOutcome: item.actOutcome ?? day.actOutcome,
              }
            : item))
          : [...devotional.days, day];
        return { ...devotional, days: days.sort((a, b) => a.dayNumber - b.dayNumber), updatedAt: record.updatedAt };
      });
    }

    // Each held series ranks by the creation time the server returned for it:
    // a shell a pull built without series dates carries this phone's guess.
    // The server's mode decides whether it writes the series at all.
    const pulledCreation = incomingDevotionals.flatMap((record) => {
      const data = asRecord(record.data);
      const createdAt = asString(data.createdAt);
      return !record.deleted && createdAt && devotionals.some((item) => item.id === record.id)
        ? [{ id: record.id, createdAt, generationMode: asString(data.generationMode) }]
        : [];
    });
    // Kept on the row too: a series that landed here first carries its first
    // day's noon instead, and a later pull without the row would rank by that.
    // The mode too: a shell built from a pull of one series assumes progressive,
    // and the server writes days only for a series that is.
    const pulledById = new Map(pulledCreation.map((row) => [row.id, row]));
    devotionals = devotionals.map((item) => {
      const row = pulledById.get(item.id);
      const createdAt = row?.createdAt ?? item.createdAt;
      const generationMode = (row?.generationMode ?? item.generationMode) as Devotional['generationMode'];
      return createdAt === item.createdAt && generationMode === item.generationMode ? item : { ...item, createdAt, generationMode };
    });
    // Most pulls bring nothing for the series. The same list then draws no screen again and saves nothing.
    // A profile is the exception: useReturningReader looks for one only when it gets a new list.
    if (!changes.users?.length && devotionals.length === previousDevotionals.length && devotionals.every((item, index) => item === previousDevotionals[index])) {
      devotionals = previousDevotionals;
    }

    return {
      devotionals,
      currentDevotionalId: selectSyncedCurrentDevotionalId({
        previousCurrentId: state.currentDevotionalId,
        previous: previousDevotionals,
        next: devotionals,
        pulled: pulledCreation,
        isFinished: isSeriesComplete,
        holdsEverySeries,
      }),
      // Journal rows the server minted before entry ids were day-derived still
      // carry random ids, so upserting them by id alone re-creates exactly the
      // per-day duplicates the v41→42 migration merged. Collapse the day again
      // after applying: the merge is idempotent and keeps every piece of text.
      journalEntries: (() => {
        // A queued copy newer than this device's row stands in for it, so a
        // repair below carries the reader's latest writing rather than
        // replacing it in the outbox. Only on a day this pull brings rows for,
        // in a series still here (a delete queued here or applied by this pull
        // has removed it), and only for an entry whose row is older or gone. A
        // legacy-id copy whose day already has an entry was folded into it and
        // stays gone; the day's canonical copy always stands in, since a crash
        // can leave the store on the legacy rows it was folded from. In a series
        // this pull deletes every newer queued copy stands in, on any day and under
        // any id, so the latest words are the ones parked.
        const dayKey = (entry: { devotionalId: string; dayNumber: number }) => `${entry.devotionalId}:${entry.dayNumber}`;
        const pulledDays = new Set((changes.journal_entries ?? [])
          .map((record) => mapJournalEntry(record))
          .filter((entry): entry is JournalEntry => entry != null)
          .map(dayKey));
        const local = queuedEntries.reduce((items, queued) => {
          if (!isOfRemovedSeries(queued) && (!pulledDays.has(dayKey(queued))
            || !devotionals.some((item) => item.id === queued.devotionalId))) return items;
          const current = items.find((item) => item.id === queued.id);
          if (current && (localUpdatedAt(current) ?? '') >= (queued.updatedAt ?? '')) return items;
          if (!current && !isOfRemovedSeries(queued)
            && queued.id !== canonicalJournalEntryId(queued.devotionalId, queued.dayNumber)
            && items.some((item) => dayKey(item) === dayKey(queued))) return items;
          // The copy keeps when the entry began: the row's own date, else the
          // server's copy of it in this pull, else the date the copy carries.
          if (current) return items.map((item) => (item.id === queued.id ? { ...queued, createdAt: item.createdAt } : item));
          const serverCopy = (changes.journal_entries ?? []).find((record) => record.id === queued.id && !record.deleted);
          const began = serverCopy ? mapJournalEntry(serverCopy)?.createdAt : undefined;
          return [{ ...queued, createdAt: began ?? queued.createdAt }, ...items];
        }, state.journalEntries);
        const acceptedEntryDeletes = new Set<string>();
        const merges: MergedWriting<JournalEntry>[] = [];
        // Typed after the series was deleted, on a page of its own. It stays, and
        // the words here that it replaces are parked.
        const typedAfterDelete = new Set<string>();
        const replacedPages: JournalEntry[] = [];
        const applied = (changes.journal_entries ?? []).reduce((items, record) => {
          if (record.deleted
            && shouldApply(record, items.find((item) => item.id === record.id), 'journal_entries', pendingByRecord)) {
            acceptedEntryDeletes.add(record.id);
          }
          const mine = items.find((item) => item.id === record.id);
          const remote = record.deleted ? null : mapJournalEntry(record);
          const typedSinceDelete = remote !== null && isOfRemovedSeries(remote)
            && recordUpdatedAt(record) > (acceptedSeriesDeletes.get(remote.devotionalId) ?? '');
          if (remote && typedSinceDelete
            && shouldApply(record, mine, 'journal_entries', pendingByRecord)) {
            typedAfterDelete.add(remote.id);
            if (mine && entryTexts(mine).some((text) => !entryTexts(remote).includes(text))) replacedPages.push(mine);
            return [remote, ...items.filter((item) => item !== mine)];
          }
          const queuedAt = pendingLive('journal_entries', record.id);
          // Also while this device's own delete of the series is still queued: that
          // took its pages, so one here now was typed since. With no change queued,
          // a row with the clock of the one here is that row coming back, after the
          // server refused its delete, and holds nothing unsent.
          const unsent = mine && remote && (queuedAt || localUpdatedAt(mine) !== recordUpdatedAt(record))
            ? unsentWriting('journal_entries', record, queuedAt, rejectedPushes)
            : null;
          if (mine && remote && unsent) {
            // A page begun after the delete never held the words here: without a
            // shared base the merge keeps both.
            const base = typedSinceDelete ? null : unsent.base === 'remote' ? remote : journalEntryBase(record.id);
            const both = mergeJournalEntryThreeWay(base, mine, remote);
            const merged = { ...both, updatedAt: repairClock(collapsedAt, both.updatedAt, queuedAt) };
            if (!isOfRemovedSeries(mine)) merges.push({ merged, remote, record });
            return items.map((item) => (item === mine ? merged : item));
          }
          return upsertRecord(items, record, 'journal_entries', pendingByRecord, mapJournalEntry);
        }, local);
        mergedEntries = merges;
        leftPages = applied.filter((entry) => isOfRemovedSeries(entry) && !typedAfterDelete.has(entry.id));
        const pulled = leftPages.length > 0 ? applied.filter((entry) => !leftPages.includes(entry)) : applied;
        const collapsed = collapseJournalEntryDays(pulled);
        // Another device deleted the series, and with it every page here. Outside
        // such a delete, a day that still has a page only lost a copy of it. Words
        // not saved yet belong to the open page, or to the next launch.
        deletedJournalPages = [...replacedPages, ...collapseJournalEntryDays([...leftPages, ...local.filter((entry) => acceptedEntryDeletes.has(entry.id)
          && (acceptedSeriesDeletes.has(entry.devotionalId) || !collapsed.some((item) => dayKey(item) === dayKey(entry))))])];
        const changed = journalEntriesChangedByCollapse(pulled, collapsed);
        // A delete stays a delete: one the reader queued here, or one this pull
        // applied for the entry or its series. A repair would push the legacy
        // rows' text over it.
        for (const id of changed) {
          const entry = collapsed.find((item) => item.id === id);
          if (pendingDeletes.has(pendingKey('journal_entries', id))
            || acceptedEntryDeletes.has(id)
            || (entry && (pendingDeletes.has(pendingKey('devotionals', entry.devotionalId))
              || acceptedSeriesDeletes.has(entry.devotionalId)))) {
            changed.delete(id);
          }
        }
        // A fold that only fills fields the day's own row holds empty, from
        // rows no newer than it, stays on this device. That row can be a day
        // the reader cleared after an earlier fold, and a repair would push
        // the old text back over it on every device. The legacy rows stay on
        // the server, so nothing is lost.
        for (const id of changed) {
          const own = pulled.find((item) => item.id === id);
          const entry = collapsed.find((item) => item.id === id);
          if (!own || !entry) continue;
          const folded = pulled.filter((item) => item !== own
            && item.devotionalId === own.devotionalId && item.dayNumber === own.dayNumber);
          const ownIsNewest = folded.every((item) => (item.updatedAt ?? '') <= (own.updatedAt ?? ''));
          if (ownIsNewest && onlyFillsEmptyFields(own, entry)) changed.delete(id);
        }
        if (changed.size === 0) return collapsed;
        const stamped = collapsed.map((entry) => (
          changed.has(entry.id)
            ? { ...entry, updatedAt: repairClock(collapsedAt, entry.updatedAt, pendingByRecord.get(pendingKey('journal_entries', entry.id))) }
            : entry
        ));
        collapsedJournalEntries = stamped.filter((entry) => changed.has(entry.id));
        return stamped;
      })(),
      bookmarks: (changes.bookmarks ?? []).reduce(
        (items, record) => upsertRecord(items, record, 'bookmarks', pendingByRecord, mapBookmark),
        state.bookmarks
      ),
      highlights: (changes.highlights ?? []).reduce(
        (items, record) => upsertRecord(items, record, 'highlights', pendingByRecord, mapHighlight),
        state.highlights
      ),
      bibleHighlights: (changes.bible_highlights ?? []).reduce(
        (items, record) => upsertRecord(items, record, 'bible_highlights', pendingByRecord, mapBibleHighlight),
        state.bibleHighlights
      ),
      bibleReadingHistory: (changes.bible_reading_positions ?? []).reduce(
        (items, record) => upsertBibleReadingHistory(items, record, pendingByRecord, pendingByChapter),
        state.bibleReadingHistory
      ),
      checkIns: (changes.check_ins ?? []).reduce(
        (items, record) => upsertRecord(items, record, 'check_ins', pendingByRecord, mapCheckIn),
        state.checkIns
      ),
      ...(() => {
        const merges: MergedWriting<Note>[] = [];
        const copies: Note[] = [];
        const isUnseenUnderDelete = (record: SyncPulledRecord) => {
          if (record.deleted || !pendingDeletes.has(pendingKey('notes', record.id))) return false;
          const base = readWritingSyncBase('notes', record.id);
          const clock = recordUpdatedAt(record);
          return base?.clock !== clock && !base?.sent.includes(clock);
        };
        let deletedNotes = parkJournalPages(state.deletedNotes, deletedJournalPages, previousDevotionals, collapsedAt);
        const notes = (changes.notes ?? []).reduce((items, record) => {
          const mine = items.find((item) => item.id === record.id);
          const queuedAt = pendingLive('notes', record.id);
          const unsent = mine ? unsentWriting('notes', record, queuedAt, rejectedPushes) : null;
          if (mine && unsent) {
            const remote = mapNote(record);
            const base = unsent.base === 'remote' ? remote : noteBase(record.id);
            const { note, otherCopy } = mergeNoteThreeWay(base, mine, remote);
            const merged = { ...note, updatedAt: repairClock(collapsedAt, note.updatedAt, queuedAt) };
            merges.push({ merged, remote, record });
            const withMerged = items.map((item) => (item === mine ? merged : item));
            const known = !otherCopy || [...items, ...deletedNotes.map((entry) => entry.note)]
              .some((item) => item.id === otherCopy.id);
            if (known) return withMerged;
            const copy = { ...otherCopy, updatedAt: collapsedAt };
            copies.push(copy);
            return [copy, ...withMerged];
          }
          const next = upsertRecord(items, record, 'notes', pendingByRecord, mapNote);
          // Deleted on another device, which may never have seen the words here:
          // the note leaves the list and waits in Recently Deleted.
          if (
            record.deleted && mine && next !== items
            && hasMeaningfulNoteContent({ title: mine.title, html: mine.content })
          ) {
            deletedNotes = parkNote(deletedNotes, { note: mine, deletedAt: collapsedAt });
          }
          // Deleted here, and written on elsewhere before the delete went out. The
          // delete replaces those words on the server, so they wait beside the
          // note in Recently Deleted.
          if (!mine && next === items && isUnseenUnderDelete(record)) {
            const unseen = asOwnNote(mapNote(record));
            const known = items.some((note) => sameWords(note, unseen)) || deletedNotes.some(({ note }) => (
              note.id === unseen.id || (note.id === record.id && holdsNoteWords(note, unseen))
            ));
            if (!known && hasMeaningfulNoteContent({ title: unseen.title, html: unseen.content })) {
              // An earlier copy kept this way gives way to one that holds its words.
              const isOlderCopy = (note: Note) => note.id.startsWith(`${record.id}_`) && holdsNoteWords(unseen, note);
              deletedNotes = [...deletedNotes.filter(({ note }) => !isOlderCopy(note)), { note: unseen, deletedAt: collapsedAt }];
              overwrittenByDelete.add(record.id);
            }
          }
          return next;
        }, state.notes);
        mergedNotes = merges;
        keptNoteCopies = copies;
        return { notes, deletedNotes };
      })(),
      folders: (changes.note_folders ?? []).reduce(
        (items, record) => upsertRecord(items, record, 'note_folders', pendingByRecord, mapNoteFolder),
        state.folders
      ),
      usedScriptures: (changes.used_scriptures ?? []).reduce(
        (items, record) => upsertRecord(items, record, 'used_scriptures', pendingByRecord, mapUsedScripture),
        state.usedScriptures
      ),
      seriesPersonaHistory: (changes.series_persona_history ?? []).reduce(
        (items, record) => upsertRecord(items, record, 'series_persona_history', pendingByRecord, mapSeriesPersona),
        state.seriesPersonaHistory
      ),
      methodUsageHistory: (changes.method_usage_history ?? []).reduce(
        (items, record) => upsertRecord(items, record, 'method_usage_history', pendingByRecord, mapMethodUsage),
        state.methodUsageHistory
      ),
    };
  });
  // An unsent change can hold the only copy on disk, so the parked words go there
  // first. A write that fails throws: the change stays queued, and the page is
  // live on the server until a device that holds the series syncs.
  if (deletedJournalPages.length > 0) flushUnfoldStorePersist();
  // Parked here, so no device keeps them as pages without a series.
  if (leftPages.length > 0) {
    enqueueSyncChanges(leftPages.map(({ id, updatedAt }) => buildPersonalDataSyncChange(
      'journal_entries', id, {}, repairClock(collapsedAt, updatedAt, pendingByRecord.get(pendingKey('journal_entries', id))), true,
    )));
    forgetWritingSyncBases(leftPages.map(({ id }) => ({ table: 'journal_entries', id })));
  }
  // The merged writing goes to the server under the canonical id. Until the
  // push lands, its queued change keeps an older copy of the row from
  // replacing it here. The legacy rows stay on the server: removing one
  // before the merged row is safely stored could lose its text.
  if (collapsedJournalEntries.length > 0) {
    enqueueSyncChanges(collapsedJournalEntries.map((entry) => buildPersonalDataSyncChange(
      'journal_entries', entry.id, journalEntrySyncData(entry), entry.updatedAt ?? collapsedAt,
    )));
    // A folded entry starts from several rows. No single one is its base.
    forgetWritingSyncBases(collapsedJournalEntries.map((entry) => ({ table: 'journal_entries', id: entry.id })));
  }
  // Queued before the server's row becomes the new starting point: a kill in
  // between only merges the same two copies again.
  const repaired = new Set(collapsedJournalEntries.map((entry) => entry.id));
  for (const { merged, remote, record } of mergedEntries) {
    if (repaired.has(record.id)) continue;
    enqueueSyncChanges([buildPersonalDataSyncChange(
      'journal_entries', merged.id, journalEntrySyncData(merged), merged.updatedAt ?? collapsedAt,
    )]);
    setWritingSyncBase('journal_entries', record.id, { data: journalEntrySyncData(remote), clock: recordUpdatedAt(record) });
  }
  for (const { merged, remote, record } of mergedNotes) {
    enqueueSyncChanges([buildPersonalDataSyncChange('notes', merged.id, noteSyncData(merged), merged.updatedAt)]);
    setWritingSyncBase('notes', record.id, { data: noteSyncData(remote), clock: recordUpdatedAt(record) });
  }
  for (const copy of keptNoteCopies) enqueueNote(undefined, copy);
  // Such a delete is not taken back: a restore under the same id would replace
  // those words too. Counted as sent, it goes out and the restore gets its own id.
  noteSentWriting(peekSyncOutbox().filter((change) => (
    change.table === 'notes' && change.deleted && overwrittenByDelete.has(change.id)
  )));

  const mergedKeys = new Set([
    ...mergedEntries.map(({ record }) => pendingKey('journal_entries', record.id)),
    ...mergedNotes.map(({ record }) => pendingKey('notes', record.id)),
  ]);
  for (const table of ['journal_entries', 'notes'] as const) {
    for (const record of changes[table] ?? []) {
      if (mergedKeys.has(pendingKey(table, record.id))) continue;
      const base = readWritingSyncBase(table, record.id);
      if (!base) continue;
      if (rejectedPushes) forgetWritingSyncBases([{ table, id: record.id }]);
      // The server took a push whose answer was lost. Writing done since was
      // made on top of it.
      else if (!record.deleted && base.sent.includes(recordUpdatedAt(record))) {
        setWritingSyncBase(table, record.id, { data: asRecord(record.data), clock: recordUpdatedAt(record) });
      }
    }
  }
}

function applyCompanionChanges(payload: SyncPullResponse): void {
  const { companion_conversations: conversationRecords = [], companion_messages: messageRecords = [] } = payload.changes;
  if (conversationRecords.length === 0 && messageRecords.length === 0) return;
  const pendingByRecord = pendingClientUpdatedAtsByRecord();
  const conversationsBefore = useCompanionChatStore.getState().conversations;

  useCompanionChatStore.setState((state) => {
    let conversations = state.conversations;

    for (const record of conversationRecords) {
      const current = conversations.find((item) => item.id === record.id);
      // Conversation.createdAt is a number timestamp — narrow to the string
      // updatedAt the LWW compare understands (the old inline compare did too).
      if (!shouldApply(record, current ? { updatedAt: current.updatedAt } : undefined, 'companion_conversations', pendingByRecord)) continue;
      if (record.deleted) {
        conversations = conversations.filter((item) => item.id !== record.id);
        continue;
      }
      const mapped = mapConversation(record, current);
      if (!mapped) continue;
      conversations = current
        ? conversations.map((item) => (item.id === record.id ? mapped : item))
        : [mapped, ...conversations];
    }

    for (const record of messageRecords) {
      const conversationIdHint = asString(asRecord(record.data).conversationId);
      const existingForMap = conversationIdHint
        ? conversations.find((conversation) => conversation.id === conversationIdHint)
          ?.messages?.find((item) => item.id === record.id)
        : undefined;
      const message = mapMessage(record, existingForMap);
      const conversationId = message?.conversationId ?? conversationIdHint;
      if (!conversationId) continue;
      conversations = conversations.map((conversation) => {
        if (conversation.id !== conversationId) return conversation;
        const existing = (conversation.messages ?? []).find((item) => item.id === record.id);
        if (!shouldApply(record, existing, 'companion_messages', pendingByRecord)) return conversation;
        if (record.deleted) return { ...conversation, messages: (conversation.messages ?? []).filter((item) => item.id !== record.id) };
        if (!message) return conversation;
        const { conversationId: _conversationId, ...cleanMessage } = message;
        const messages = existing
          ? (conversation.messages ?? []).map((item) => (item.id === message.id ? cleanMessage : item))
          : [...(conversation.messages ?? []), cleanMessage];
        return { ...conversation, messages, lastMessageAt: Math.max(conversation.lastMessageAt, cleanMessage.timestamp), updatedAt: record.updatedAt };
      });
    }

    const activeStillPresent = conversations.some((conversation) => conversation.id === state.activeConversationId);
    return {
      conversations,
      activeConversationId: activeStillPresent ? state.activeConversationId : null,
    };
  });

  forgetCheckedChats();

  // A conversation deleted on another device takes its unsent text with it.
  // One that only lost its messages keeps its text, which never moves to a new chat.
  const remaining = new Map(useCompanionChatStore.getState().conversations.map((conversation) => [conversation.id, conversation]));
  conversationsBefore.forEach((conversation) => {
    const kept = remaining.get(conversation.id);
    if (!kept) forgetCompanionDraft(conversation.id);
    else if ((conversation.messages ?? []).length > 0 && (kept.messages ?? []).length === 0) markCompanionDraftEmptied(conversation.id);
  });
}

export function applyPulledUserData(
  payload: SyncPullResponse,
  { holdsEverySeries = true, rejectedPushes = false } = {},
): void {
  rememberPulledProfile(payload.changes.users);
  applyMainStoreChanges(payload, { holdsEverySeries, rejectedPushes });
  recoverHeldDrafts();
  applyCompanionChanges(payload);
}

/**
 * Push conflicts: the server kept its (newer) row and returned it as
 * serverData. Apply it exactly like a pulled record — the same mappers and
 * the same LWW guard (a newer local change still pending in the outbox
 * wins) — so this device converges on the server's version instead of
 * keeping one the server has already rejected. Writing is the exception: the
 * refused text exists only here, so it is merged with the server's row and
 * sent again. The conflicted row's
 * updated_at did not move, so no later incremental pull would bring it.
 */
export function applyServerConflictRecords(results: SyncPushResult[]): void {
  const changes: SyncPullResponse['changes'] = {};
  let timestamp = '';
  for (const result of results) {
    if (result.status !== 'conflict' || !result.serverData) continue;
    const data = asRecord(result.serverData);
    const records = changes[result.table] ?? (changes[result.table] = []);
    records.push({
      id: result.id,
      data,
      updatedAt: result.serverUpdatedAt,
      deleted: Boolean(data.deletedAt),
    });
    if (result.serverUpdatedAt > timestamp) timestamp = result.serverUpdatedAt;
  }
  if (Object.keys(changes).length === 0) return;
  // These rows answer one push. A series started on another device can still be
  // missing here, so they cannot prove which held series the server writes:
  // Today would settle on an older live series and stay there.
  const before = useUnfoldStore.getState().currentDevotionalId;
  applyPulledUserData({ changes, timestamp: timestamp || new Date().toISOString() }, { holdsEverySeries: false, rejectedPushes: true });
  // The answer ended the series Today showed. Only a full sync can name the next one.
  if (before && !useUnfoldStore.getState().currentDevotionalId) {
    void triggerUserDataPullAfterInFlight('current-series-ended');
  }
}

/** Whether any part of the state was replaced. Most pulls bring back only what this phone just sent. */
function hasOtherParts(before: object, after: object): boolean {
  return Object.entries(after).some(([key, part]) => !Object.is(part, (before as Record<string, unknown>)[key]));
}

export async function pullAllUserData(options: PullAllUserDataOptions = {}): Promise<SyncPullResponse> {
  const session = captureSyncSession();
  assertSyncSessionCurrent(session, 'sync pull');
  const lastPulledAt = options.full ? null : syncGet(LAST_PULLED_AT_KEY);
  // A lost library leaves its unsent changes behind. The server's row of a
  // series with one is held back as older, and with no copy here the series
  // would be skipped and the position saved past it. So those go out first.
  if (!lastPulledAt && useUnfoldStore.getState().devotionals.length === 0 && peekSyncOutbox().length > 0) {
    await drainSyncOutbox();
    assertSyncSessionCurrent(session, 'sync pull');
  }
  const headers = await getAuthHeaders();
  assertSyncSessionCurrent(session, 'sync pull');

  const controller = new AbortController();
  const unregister = registerSyncTransport(controller);
  try {
    const response = await authenticatedFetch(`${PRIMARY_BACKEND_URL}/api/sync/pull`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ lastPulledAt }),
      signal: controller.signal,
    });

    answeredPulls += 1;
    if (!response.ok) {
      const body = await response.text().catch(() => '');
      // See devotional-sync-pull.ts: the body is diagnostics, not an error
      // message, because `scrubException` lets an exception value through.
      logger.warn('[sync/pull-all] pull failed', response.status, body.slice(0, 120));
      throw new Error(`Sync pull failed: ${response.status}`);
    }

    const payload = await response.json() as SyncPullResponse;
    assertSyncSessionCurrent(session, 'sync pull');
    const before = useUnfoldStore.getState();
    applyPulledUserData(payload);
    finishConfirmedResume();
    // The cursor moves only once the pulled rows are on disk, in both stores
    // the pull writes. Their writes wait up to a few seconds, and a kill in
    // that window with the cursor already saved would skip those rows on
    // every later pull.
    // A replacement the pull brought is part of what must be on disk.
    landReplacementFoundByPull();
    // Last, so a choice made on this phone settles before another device's is followed.
    followNewestSeries();
    // Rows behind the cursor are never asked for again, so an older version of
    // the app, which reads only the whole library, has to find them there. What
    // this phone sent itself waits for the next whole write; void changes make
    // the next sync ask for everything.
    if (hasOtherParts(before, useUnfoldStore.getState())) saveUnfoldStoreWhole();
    await Promise.all([flushUnfoldStorePersistAsync(), flushCompanionChatPersistAsync()]);
    assertSyncSessionCurrent(session, 'sync pull');
    mmkvStorage.setItem(LAST_PULLED_AT_KEY, payload.timestamp);
    completedPulls += 1;
    return payload;
  } catch (error) {
    if (!isSyncSessionCurrent(session)) {
      throw new SyncSessionInvalidatedError('sync pull');
    }
    throw error;
  } finally {
    unregister();
  }
}

type InFlightPull = {
  session: number;
  promise: Promise<void>;
};

let pullInFlight: InFlightPull | null = null;
let completedPulls = 0;
/** Pulls the server answered, whether or not the answer could be used. */
let answeredPulls = 0;

/**
 * Brings in what other devices wrote before this one's writing goes out. The
 * server keeps the copy dated last, so a push made without looking could
 * replace a page written elsewhere that this device never saw.
 *
 * The first pull into an empty library waits for the push itself, so it cannot
 * come first (see pullAllUserData).
 */
export async function pullBeforePushingWriting(): Promise<LookAtOtherDevices> {
  if (!syncGet(LAST_PULLED_AT_KEY) && useUnfoldStore.getState().devotionals.length === 0) return 'seen';
  const completed = completedPulls;
  const answered = answeredPulls;
  await triggerUserDataPull('before-push');
  if (completedPulls > completed) return 'seen';
  return answeredPulls > answered ? 'refused' : 'unreached';
}

export function triggerUserDataPull(reason: string, options: PullAllUserDataOptions = {}): Promise<void> {
  if (isLocalResetInProgress()) {
    return Promise.resolve();
  }
  const session = captureSyncSession();
  if (pullInFlight && pullInFlight.session === session) {
    return pullInFlight.promise;
  }
  const promise = pullAllUserData(options)
    .then((payload) => {
      logger.log(`[sync/pull-all] ${reason} applied timestamp=${payload.timestamp}`);
    })
    .catch((error) => {
      if (error instanceof SyncSessionInvalidatedError) {
        logger.log(`[sync/pull-all] ${reason} discarded after session change`);
        return;
      }
      logger.warn(`[sync/pull-all] ${reason} failed`, error);
    })
    .finally(() => {
      if (pullInFlight?.promise === promise) {
        pullInFlight = null;
      }
    });
  pullInFlight = { session, promise };
  return promise;
}

/**
 * A pull that must see what changed after any pull already out, such as a
 * delete another device made. Joining that pull is not enough: its reply can
 * predate the change. This one starts once the pull already out settles.
 */
export function triggerUserDataPullAfterInFlight(reason: string): Promise<void> {
  const inFlight = pullInFlight && pullInFlight.session === captureSyncSession() ? pullInFlight.promise : null;
  return inFlight ? inFlight.then(() => triggerUserDataPull(reason)) : triggerUserDataPull(reason);
}

export function resetUserDataPullForTesting(): void {
  pullInFlight = null;
}

export function registerUserDataPullOnReconnect(): () => void {
  const unsubscribe = NetInfo.addEventListener((state) => {
    if (state.isConnected && state.isInternetReachable !== false) {
      void triggerUserDataPull('reconnect');
    }
  });
  return unsubscribe;
}
