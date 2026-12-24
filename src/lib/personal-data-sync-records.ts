import { enqueueSyncChanges, peekSyncOutbox } from './sync-outbox';
import { devotionalLifecycleSyncFields } from './devotional-lifecycle';
import { normalizeJournalMode, normalizeSoapResponses } from './journal-entry-state';
import { asArray, asBoolean, asNumber, asRecord, asString } from './sync-row-values';
import { readWritingSyncBase, setWritingSyncBase, type WritingSyncBase } from './writing-sync-base';
import type {
  BibleHighlight,
  BibleReadingPosition,
  Bookmark,
  CheckIn,
  Devotional,
  Highlight,
  JournalEntry,
  MethodUsageRecord,
  Note,
  NoteFolder,
  SeriesPersonaRecord,
  UsedScripture,
} from './store';
import type { Conversation, CompanionMessage } from './companion-chat-store';
import type { SyncPushChange, SyncTable } from './sync-types';

function compact(value: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(value).filter(([, entryValue]) => entryValue !== undefined)
  );
}

export function buildPersonalDataSyncChange(
  table: SyncTable,
  id: string,
  data: Record<string, unknown>,
  clientUpdatedAt: string,
  deleted = false
): SyncPushChange {
  return {
    table,
    id,
    data: deleted ? {} : compact(data),
    clientUpdatedAt,
    deleted,
  };
}

export function enqueuePersonalDataSyncChange(
  table: SyncTable,
  id: string,
  data: Record<string, unknown>,
  clientUpdatedAt = new Date().toISOString(),
  deleted = false
): void {
  enqueueSyncChanges([buildPersonalDataSyncChange(table, id, data, clientUpdatedAt, deleted)]);
}

export function journalEntrySyncData(entry: JournalEntry): Record<string, unknown> {
  return compact({
    devotionalId: entry.devotionalId,
    dayNumber: entry.dayNumber,
    content: entry.content,
    // The server keeps its own created_at. This copy is for a restore from
    // the outbox, so a recovered entry keeps the day it began.
    createdAt: entry.createdAt,
    journalMode: entry.journalMode,
    soapResponses: entry.soapResponses,
    prayerRequests: entry.prayerRequests,
    questionResponses: entry.questionResponses,
    deeperQuestions: entry.deeperQuestions,
  });
}

/**
 * The entry a journal sync row holds: the inverse of journalEntrySyncData. A
 * pulled row and a change still queued here both map through it, so the two
 * cannot drift. Null when the row names no day.
 */
export function journalEntryFromSyncData(id: string, data: unknown, updatedAt: string): JournalEntry | null {
  const row = asRecord(data);
  const devotionalId = asString(row.devotionalId);
  const dayNumber = asNumber(row.dayNumber);
  if (!devotionalId || !dayNumber) return null;
  return {
    id,
    devotionalId,
    dayNumber,
    content: asString(row.content) ?? '',
    createdAt: asString(row.createdAt) ?? updatedAt,
    updatedAt,
    // Normalise the same way the entry screen does: a synced "guided" value
    // (or anything else unrecognised) has no matching UI, so it becomes
    // "freewrite" here rather than reaching the screen unnormalised.
    journalMode: normalizeJournalMode(asString(row.journalMode)),
    // NULL column (every freewrite entry) → no object; the journal screens
    // read the four fields unguarded, so never hand them `{}` or a partial.
    soapResponses: normalizeSoapResponses(row.soapResponses),
    prayerRequests: asArray(row.prayerRequests) as JournalEntry['prayerRequests'],
    questionResponses: asArray(row.questionResponses) as JournalEntry['questionResponses'],
    deeperQuestions: asArray<string>(row.deeperQuestions),
  };
}

/**
 * Queues a piece of writing, remembering the row it started from while
 * nothing else is queued for it. A merge with another device's copy needs
 * that row. A change queued by a version that kept none leaves it unknown.
 */
function enqueueWriting(
  table: 'journal_entries' | 'notes',
  id: string,
  previous: { data: Record<string, unknown>; clock: string | null } | null,
  data: Record<string, unknown>,
  clientUpdatedAt: string,
): void {
  const queued = peekSyncOutbox().some((change) => change.table === table && change.id === id && !change.deleted);
  if (!queued) setWritingSyncBase(table, id, previous);
  enqueueSyncChanges([buildPersonalDataSyncChange(table, id, data, clientUpdatedAt)]);
}

/** What the server is known to hold for a note on this device, for a deletion or a change that undoes one. */
export function noteSyncBase(note: Note): WritingSyncBase {
  const base = readWritingSyncBase('notes', note.id);
  if (base) return base;
  // An unsent change queued by a version that kept no base: nothing is known.
  const isUnsent = peekSyncOutbox().some((change) => change.table === 'notes' && change.id === note.id && !change.deleted);
  return isUnsent
    ? { data: null, clock: null, sent: [] }
    : { data: noteSyncData(note), clock: note.updatedAt, sent: [] };
}

/** Whether a note's deletion can still be taken back before it leaves this device. */
export function isNoteDeletionUnsent(id: string): boolean {
  const deletion = peekSyncOutbox().find((change) => change.table === 'notes' && change.id === id && change.deleted);
  return deletion !== undefined && !readWritingSyncBase('notes', id)?.sent.includes(deletion.clientUpdatedAt);
}

/** `previous` is the entry before this change, or undefined when the change created it. */
export function enqueueJournalEntry(previous: JournalEntry | undefined, next: JournalEntry): void {
  enqueueWriting(
    'journal_entries',
    next.id,
    previous ? { data: journalEntrySyncData(previous), clock: previous.updatedAt ?? null } : null,
    journalEntrySyncData(next),
    next.updatedAt ?? next.createdAt,
  );
}

/** `previous` is the note before this change, or undefined when the change created it. */
export function enqueueNote(previous: Note | undefined, next: Note): void {
  enqueueWriting(
    'notes',
    next.id,
    previous ? { data: noteSyncData(previous), clock: previous.updatedAt } : null,
    noteSyncData(next),
    next.updatedAt,
  );
}

/** The entry this device and the server last agreed on, when it is known. */
export function journalEntryBase(id: string): JournalEntry | null {
  const base = readWritingSyncBase('journal_entries', id);
  return base?.data ? journalEntryFromSyncData(id, base.data, base.clock ?? '') : null;
}

/** The note this device and the server last agreed on, when it is known. */
export function noteBase(id: string): Note | null {
  const base = readWritingSyncBase('notes', id);
  return base?.data ? noteFromSyncData(id, base.data, base.clock ?? '') : null;
}

/**
 * Journal entries as their live changes still queued here say they are. A
 * write reaches the outbox at once and the store's disk a moment later, so
 * after a crash in between, the queued copy is newer than the row on this
 * device, or the row is gone.
 */
export function queuedJournalEntries(): JournalEntry[] {
  return peekSyncOutbox().flatMap((change) => {
    if (change.table !== 'journal_entries' || change.deleted) return [];
    const entry = journalEntryFromSyncData(change.id, change.data, change.clientUpdatedAt);
    return entry ? [entry] : [];
  });
}

/** Notes as their live changes still queued here say they are, for the same reason. */
export function queuedNotes(): Note[] {
  return peekSyncOutbox().flatMap((change) => (
    change.table === 'notes' && !change.deleted
      ? [noteFromSyncData(change.id, change.data, change.clientUpdatedAt)]
      : []
  ));
}

export function devotionalSyncData(devotional: Devotional): Record<string, unknown> {
  return compact({
    schemaVersion: 1,
    title: devotional.title,
    totalDays: devotional.totalDays,
    currentDay: devotional.currentDay,
    userContext: devotional.userContext,
    themeCategory: devotional.themeCategory,
    devotionalType: devotional.devotionalType,
    studySubject: devotional.studySubject,
    generationMode: devotional.generationMode,
    usedStoryIds: devotional.usedStoryIds,
    seriesArc: devotional.seriesArc,
    progressiveMemory: devotional.progressiveMemory,
    seriesStartDate: devotional.seriesStartDate,
    ...devotionalLifecycleSyncFields(devotional),
  });
}

export function bookmarkSyncData(bookmark: Bookmark): Record<string, unknown> {
  return compact({
    devotionalId: bookmark.devotionalId,
    devotionalTitle: bookmark.devotionalTitle,
    dayNumber: bookmark.dayNumber,
    dayTitle: bookmark.dayTitle,
    scriptureReference: bookmark.scriptureReference,
    scriptureText: bookmark.scriptureText,
    savedAt: bookmark.savedAt,
  });
}

export function devotionalHighlightSyncData(highlight: Highlight): Record<string, unknown> {
  return compact({
    devotionalId: highlight.devotionalId,
    devotionalTitle: highlight.devotionalTitle,
    dayNumber: highlight.dayNumber,
    dayTitle: highlight.dayTitle,
    highlightedText: highlight.highlightedText,
    serializedRange: highlight.serializedRange,
    color: highlight.color,
    contextBefore: highlight.contextBefore,
    contextAfter: highlight.contextAfter,
  });
}

export function bibleHighlightSyncData(highlight: BibleHighlight): Record<string, unknown> {
  return compact({
    bookId: highlight.bookId,
    bookName: highlight.bookName,
    chapter: highlight.chapter,
    verseStart: highlight.verseStart,
    verseEnd: highlight.verseEnd,
    text: highlight.text,
    color: highlight.color,
    note: highlight.note,
    translation: highlight.translation,
  });
}

export function bibleReadingPositionSyncData(position: BibleReadingPosition): Record<string, unknown> {
  return compact({
    bookId: position.bookId,
    bookName: position.bookName,
    chapter: position.chapter,
    verse: position.verse,
    translation: position.translation,
    lastReadAt: position.lastReadAt,
  });
}

export function checkInSyncData(checkIn: CheckIn): Record<string, unknown> {
  return compact({
    devotionalId: checkIn.devotionalId,
    dayNumber: checkIn.dayNumber,
    mood: checkIn.mood,
    moodLabel: checkIn.moodLabel,
    chipAnswer: checkIn.chipAnswer,
    freeText: checkIn.freeText,
    timeOfDay: checkIn.timeOfDay,
  });
}

/** The note a sync row holds: the inverse of noteSyncData, for a pulled row and for a queued change. */
export function noteFromSyncData(id: string, data: unknown, updatedAt: string): Note {
  const row = asRecord(data);
  return {
    id,
    title: asString(row.title) ?? '',
    content: asString(row.content) ?? '',
    createdAt: asString(row.createdAt) ?? updatedAt,
    updatedAt,
    category: (asString(row.category) ?? 'general') as Note['category'],
    tags: asArray<string>(row.tags),
    isFavorite: asBoolean(row.isFavorite) ?? false,
    scriptureRefs: asArray(row.scriptureRefs) as Note['scriptureRefs'],
    devotionalId: asString(row.devotionalId),
    dayNumber: asNumber(row.dayNumber),
    bibleBookId: asNumber(row.bibleBookId),
    bibleChapter: asNumber(row.bibleChapter),
    folderId: asString(row.folderId),
  };
}

export function noteSyncData(note: Note): Record<string, unknown> {
  return compact({
    title: note.title,
    content: note.content,
    // As for a journal entry: for a restore from the outbox.
    createdAt: note.createdAt,
    category: note.category,
    tags: note.tags,
    isFavorite: note.isFavorite,
    scriptureRefs: note.scriptureRefs,
    devotionalId: note.devotionalId,
    dayNumber: note.dayNumber,
    bibleBookId: note.bibleBookId,
    bibleChapter: note.bibleChapter,
    // Explicit null: the server applies null but ignores a missing key, and
    // compact() drops undefined — "move to no folder" / "delete folder (keep
    // notes)" must clear folder_id on every other device.
    folderId: note.folderId ?? null,
  });
}

export function noteFolderSyncData(folder: NoteFolder): Record<string, unknown> {
  return compact({
    name: folder.name,
    color: folder.color,
    // Same as folderId above: a folder moved back to the root must clear
    // parent_id server-side.
    parentId: folder.parentId ?? null,
    sortOrder: folder.sortOrder,
  });
}

export function usedScriptureSyncData(scripture: UsedScripture): Record<string, unknown> {
  return compact({
    reference: scripture.reference,
    book: scripture.book,
    usedAt: scripture.usedAt,
    devotionalId: scripture.devotionalId,
  });
}

export function seriesPersonaSyncData(record: SeriesPersonaRecord): Record<string, unknown> {
  return compact({
    devotionalId: record.devotionalId,
    primaryTrait: record.primaryTrait,
    secondaryTrait: record.secondaryTrait,
    templateSeed: record.templateSeed,
  });
}

export function methodUsageSyncData(record: MethodUsageRecord): Record<string, unknown> {
  return compact({
    methodId: record.methodId,
    devotionalId: record.devotionalId,
    dayNumber: record.dayNumber,
    usedAt: record.usedAt,
  });
}

export function companionConversationSyncData(conversation: Conversation): Record<string, unknown> {
  return compact({
    lastMessageAt: new Date(conversation.lastMessageAt).toISOString(),
    summary: conversation.title,
    topicTags: conversation.topicTags,
    archived: conversation.archived,
    startedAt: new Date(conversation.createdAt).toISOString(),
    pinned: conversation.pinned === true,
  });
}

export function companionMessageSyncData(message: CompanionMessage, conversationId: string): Record<string, unknown> {
  return compact({
    conversationId,
    role: message.role,
    content: message.content,
    timestamp: new Date(message.timestamp).toISOString(),
    status: message.status,
    citations: message.citations,
    suggestions: message.suggestions,
    feedback: message.feedback,
    feedbackReason: message.feedbackReason,
    deepLinks: message.deepLinks,
    // Explicit false after a successful retry clears a prior true on pull.
    interrupted: message.interrupted === true ? true : message.interrupted === false ? false : undefined,
    // Empty string on a user-stop so pull can clear a prior cause.
    errorCopy: message.errorCopy || (message.interrupted === true ? '' : undefined),
  });
}
