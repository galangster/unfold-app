/**
 * Putting the three free days on this phone. The reading finished during setup
 * becomes day one of the new series, with everything the reader left on it,
 * and its own one-day row goes, as it does on the server.
 */
import { isFirstReadingRow } from '@/lib/auto-trial-series';
import { wasSeriesDeleted } from '@/lib/deleted-series';
import { FIRST_DAYS_LENGTH } from '@/lib/first-days-words';
import { extractBookFromReference } from '@/lib/devotional-service';
import { normalizeDevotionalIdentity } from '@/lib/generation-reconciliation';
import { DEFAULT_SERIES_TITLE, holdsNoChosenSeries, type InitialArcResult } from '@/lib/initial-arc-result';
import { mergeJournalEntryDuplicates } from '@/lib/journal-entry-merge';
import {
  bookmarkSyncData,
  buildPersonalDataSyncChange,
  checkInSyncData,
  devotionalHighlightSyncData,
  devotionalSyncData,
  enqueueJournalEntry,
  enqueueNote,
} from '@/lib/personal-data-sync-records';
import { flushUnfoldStorePersist, useUnfoldStore, type Devotional, type DevotionalDay } from '@/lib/store';
import { enqueueSyncChanges } from '@/lib/sync-outbox';
import type { SyncPushChange } from '@/lib/sync-types';

const firstDay = (row: Devotional | undefined) => row?.days.find((day) => day.dayNumber === 1);

/**
 * The server's day one, with what this phone knows about how it was read. The
 * setup reading comes before a day one a sync brought: it was finished here,
 * and the server guesses the time when it plans before that read reaches it.
 */
function readDayOne(
  written: DevotionalDay,
  { finished, pulled, now }: { finished?: DevotionalDay; pulled?: DevotionalDay; now: string },
): DevotionalDay {
  const actOutcome = finished?.actOutcome ?? pulled?.actOutcome;
  return {
    ...written,
    isRead: true,
    readAt: finished?.readAt ?? pulled?.readAt ?? written.readAt ?? now,
    isRevealed: true,
    ...(actOutcome ? { actOutcome } : {}),
  };
}

/** The rows that belong to the setup reading, moved to the series, and what to send. */
function moveKept<T extends { id: string; devotionalId: string; updatedAt?: string }>(
  rows: T[],
  { from, to, now }: { from: string; to: Partial<T>; now: string },
  toChange: (row: T) => SyncPushChange,
): { rows: T[]; changes: SyncPushChange[] } {
  const changes: SyncPushChange[] = [];
  const moved = rows.map((row) => {
    if (row.devotionalId !== from) return row;
    const next: T = { ...row, ...to, updatedAt: now };
    changes.push(toChange(next));
    return next;
  });
  return { rows: moved, changes };
}

/**
 * Safe to run twice, and after a sync pull that brought the series first.
 * Returns the series id, or null when the reader deleted the series here.
 */
export function landFirstDays(result: InitialArcResult & { devotionalId: string }, readingId: string): string | null {
  const id = result.devotionalId;
  const before = useUnfoldStore.getState();
  const pulled = before.devotionals.find((row) => row.id === id);
  if (wasSeriesDeleted(id, pulled?.updatedAt)) return null;

  const now = new Date().toISOString();
  const reading = before.devotionals.find((row) => row.id === readingId && isFirstReadingRow(row));
  const dayOne = readDayOne(result.devotionalDay, { finished: firstDay(reading), pulled: firstDay(pulled), now });
  const startedAt = result.seriesStartDate ?? dayOne.readAt ?? now;
  const user = before.user;

  const base: Devotional = pulled ?? {
    id,
    title: result.seriesTitle ?? DEFAULT_SERIES_TITLE,
    totalDays: result.totalDays ?? FIRST_DAYS_LENGTH,
    currentDay: 2,
    days: [],
    createdAt: startedAt,
    seriesStartDate: startedAt,
    userContext: reading?.userContext ?? {
      name: user?.name ?? '',
      aboutMe: user?.aboutMe ?? '',
      currentSituation: user?.currentSituation ?? '',
      emotionalState: user?.emotionalState ?? '',
    },
    devotionalType: 'personal',
    generationMode: 'progressive',
    progressiveMemory: { fullDays: [], summaries: [], narrative: null },
  };
  const series: Devotional = normalizeDevotionalIdentity({
    ...base,
    seriesArc: base.seriesArc ?? result.arc,
    currentDay: Math.max(base.currentDay, 2),
    days: [{ ...dayOne, updatedAt: now }, ...base.days.filter((day) => day.dayNumber !== 1)],
    updatedAt: now,
  });

  const changes: SyncPushChange[] = [
    buildPersonalDataSyncChange('devotionals', id, devotionalSyncData(series), now),
  ];

  useUnfoldStore.setState((state) => {
    const owned = { from: readingId, now };
    const named = { devotionalId: id, devotionalTitle: series.title };
    const highlights = moveKept(state.highlights, { ...owned, to: named }, (row) => (
      buildPersonalDataSyncChange('highlights', row.id, devotionalHighlightSyncData(row), now)));
    const bookmarks = moveKept(state.bookmarks, { ...owned, to: named }, (row) => (
      buildPersonalDataSyncChange('bookmarks', row.id, bookmarkSyncData(row), now)));
    const checkIns = moveKept(state.checkIns, { ...owned, to: { devotionalId: id } }, (row) => (
      buildPersonalDataSyncChange('check_ins', row.id, checkInSyncData(row), now)));
    changes.push(...highlights.changes, ...bookmarks.changes, ...checkIns.changes);

    // A journal page is named after its series and day, so it moves to a new
    // row and the old one is deleted.
    const pages = state.journalEntries.filter((entry) => entry.devotionalId === readingId);
    const journalEntries = pages.length === 0 ? state.journalEntries : [
      ...state.journalEntries.filter((entry) => entry.devotionalId !== readingId && entry.devotionalId !== id),
      ...mergeJournalEntryDuplicates([
        ...state.journalEntries.filter((entry) => entry.devotionalId === id),
        ...pages.map((entry) => ({ ...entry, devotionalId: id })),
      ]).map((entry) => {
        const next = { ...entry, updatedAt: now };
        enqueueJournalEntry(state.journalEntries.find((row) => row.id === next.id), next);
        return next;
      }),
    ];
    changes.push(...pages.map((entry) => buildPersonalDataSyncChange(
      'journal_entries', entry.id, {}, entry.updatedAt && entry.updatedAt > now ? entry.updatedAt : now, true,
    )));

    const notes = state.notes.map((note) => {
      if (note.devotionalId !== readingId) return note;
      const next = { ...note, devotionalId: id, updatedAt: now };
      enqueueNote(note, next);
      return next;
    });

    const current = state.devotionals.find((row) => row.id === state.currentDevotionalId);
    const others = state.devotionals.filter((row) => (
      row.id !== id && !(row.id === readingId && isFirstReadingRow(row))));
    return {
      devotionals: [series, ...others],
      currentDevotionalId: holdsNoChosenSeries(current) ? id : state.currentDevotionalId,
      hasEverCreatedDevotional: true,
      highlights: highlights.rows,
      bookmarks: bookmarks.rows,
      checkIns: checkIns.rows,
      journalEntries,
      notes,
    };
  });
  enqueueSyncChanges(changes);

  if (dayOne.scriptureReference) {
    useUnfoldStore.getState().addUsedScriptures([{
      reference: dayOne.scriptureReference,
      book: extractBookFromReference(dayOne.scriptureReference),
      usedAt: now,
      devotionalId: id,
    }]);
  }
  flushUnfoldStorePersist();
  return id;
}
