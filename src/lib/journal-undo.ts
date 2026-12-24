import {
  buildPersonalDataSyncChange,
  isNoteDeletionUnsent,
  noteFolderSyncData,
  noteSyncBase,
  noteSyncData,
} from '@/lib/personal-data-sync-records';
import { enqueueSyncChanges, removeSyncChangesForRecords } from '@/lib/sync-outbox';
import { hasMeaningfulNoteContent } from '@/lib/note-html';
import { newNoteId, unparkNotes, type DeletedNote } from '@/lib/note-merge';
import { readWritingSyncBase, restoreWritingSyncBase, setWritingSyncBase } from '@/lib/writing-sync-base';
import type { Note, NoteFolder } from '@/lib/store';
import type { JournalFolderUndoAction } from '@/lib/journal-folder-delete';
import type { SyncTable } from '@/lib/sync-types';

export type JournalUndoAction = { type: 'note'; note: Note } | JournalFolderUndoAction;

type UndoRestoredRecord = {
  table: SyncTable;
  id: string;
  data: Record<string, unknown>;
};

/**
 * Pure reducer: applies a queue of undo actions to a journal state snapshot.
 *
 * Actions are applied newest-first (reverse queue order) so that later
 * deletions are rebuilt before earlier ones — preserving correct parent/child
 * folder relationships when a folder tree was deleted in pieces.
 *
 * This encodes the same restore logic previously inlined at
 * (journal)/index.tsx:954-973, centralised here for queue support.
 */
export function applyUndoActions(
  state: { notes: Note[]; folders: NoteFolder[] },
  actions: JournalUndoAction[],
): { notes: Note[]; folders: NoteFolder[] } {
  let notes = [...state.notes];
  let folders = [...state.folders];

  // Newest-first: later deletions rebuild first
  const reversed = [...actions].reverse();

  for (const action of reversed) {
    if (action.type === 'note') {
      // Never insert an id that is already live (Undo, then "Restore" from
      // Recently Deleted for the same note): the live copy is the newer one.
      if (!notes.some((note) => note.id === action.note.id)) {
        notes = [action.note, ...notes];
      }
    } else if (action.type === 'folder') {
      // Restore deleted folder tree, deduplicating by id
      folders = [
        ...folders.filter(
          (folder) => !action.folders.some((restoredFolder) => restoredFolder.id === folder.id),
        ),
        ...action.folders,
      ];
      // Restore each affected note's original folderId
      notes = notes.map((n) =>
        action.affectedNoteIds.includes(n.id)
          ? { ...n, folderId: action.noteFolderIds[n.id] }
          : n,
      );
    }
  }

  return { notes, folders };
}

function restoredUndoIds(actions: JournalUndoAction[]): {
  noteIds: Set<string>;
  folderIds: Set<string>;
} {
  const noteIds = new Set<string>();
  const folderIds = new Set<string>();

  for (const action of actions) {
    if (action.type === 'note') {
      noteIds.add(action.note.id);
    } else if (action.type === 'folder') {
      for (const folder of action.folders) folderIds.add(folder.id);
      for (const noteId of action.affectedNoteIds) noteIds.add(noteId);
    }
  }

  return { noteIds, folderIds };
}

function stampRestoredUndoEntities(
  state: { notes: Note[]; folders: NoteFolder[] },
  actions: JournalUndoAction[],
  updatedAt: string,
): { notes: Note[]; folders: NoteFolder[] } {
  const { noteIds, folderIds } = restoredUndoIds(actions);

  return {
    notes: state.notes.map((note) =>
      noteIds.has(note.id) ? { ...note, updatedAt } : note,
    ),
    folders: state.folders.map((folder) =>
      folderIds.has(folder.id) ? { ...folder, updatedAt } : folder,
    ),
  };
}

function restoredUndoSyncRecords(
  state: { notes: Note[]; folders: NoteFolder[] },
  actions: JournalUndoAction[],
): UndoRestoredRecord[] {
  const { noteIds, folderIds } = restoredUndoIds(actions);
  const records = new Map<string, UndoRestoredRecord>();

  for (const note of state.notes) {
    if (!noteIds.has(note.id)) continue;
    records.set(`notes:${note.id}`, {
      table: 'notes',
      id: note.id,
      data: noteSyncData(note),
    });
  }

  for (const folder of state.folders) {
    if (!folderIds.has(folder.id)) continue;
    records.set(`note_folders:${folder.id}`, {
      table: 'note_folders',
      id: folder.id,
      data: noteFolderSyncData(folder),
    });
  }

  return Array.from(records.values());
}

export function applyUndoActionsWithSync(
  state: { notes: Note[]; folders: NoteFolder[] },
  actions: JournalUndoAction[],
  now = new Date().toISOString(),
): { notes: Note[]; folders: NoteFolder[] } {
  // A note dated ahead of this phone's clock was deleted just past its own
  // clock. The restore goes past that delete, or a sync would take it back.
  const clientUpdatedAt = actions.reduce((latest, action) => {
    const pastDelete = action.type === 'note' ? Date.parse(action.note.updatedAt) + 2 : Number.NaN;
    return pastDelete > Date.parse(latest) ? new Date(pastDelete).toISOString() : latest;
  }, now);
  const inPlace = stampRestoredUndoEntities(
    applyUndoActions(state, actions),
    actions,
    clientUpdatedAt,
  );
  // A deletion that was sent can have met words from another device that this
  // one never saw. Writing over that row would lose them, so the note comes
  // back under a new id.
  const newIds = new Map(actions.flatMap((action) => (
    action.type === 'note' && !state.notes.some((note) => note.id === action.note.id)
    && !isNoteDeletionUnsent(action.note.id)
      ? [[action.note.id, newNoteId()] as const]
      : []
  )));
  const restored = {
    ...inPlace,
    notes: inPlace.notes.map((note) => ({ ...note, id: newIds.get(note.id) ?? note.id })),
  };
  const records = restoredUndoSyncRecords(inPlace, actions).map((record) => (
    record.table === 'notes' ? { ...record, id: newIds.get(record.id) ?? record.id } : record
  ));
  if (records.length > 0) {
    // Another device may have written in a note meanwhile. The restore merges
    // with that from what the server was known to hold.
    const bases = records.filter(({ table }) => table === 'notes').map(({ id }) => {
      const live = state.notes.find((note) => note.id === id);
      return { id, base: live ? noteSyncBase(live) : readWritingSyncBase('notes', id) };
    });
    removeSyncChangesForRecords(records.map(({ table, id }) => ({ table, id })));
    for (const { id, base } of bases) {
      if (base) restoreWritingSyncBase('notes', id, base);
      else setWritingSyncBase('notes', id, null);
    }
    enqueueSyncChanges(
      records.map((record) =>
        buildPersonalDataSyncChange(record.table, record.id, record.data, clientUpdatedAt, false),
      ),
    );
  }
  return restored;
}

/**
 * The hub's Undo: restores the deleted notes/folders and clears the restored
 * notes from Recently Deleted — deleteNote parks a copy there (WR-15), and a
 * copy left behind let "Restore" insert the same id a second time.
 */
export function undoJournalDeletions(
  state: { notes: Note[]; folders: NoteFolder[]; deletedNotes: DeletedNote[] },
  actions: JournalUndoAction[],
  clientUpdatedAt = new Date().toISOString(),
): { notes: Note[]; folders: NoteFolder[]; deletedNotes: DeletedNote[] } {
  // Recently Deleted holds every deleted note but a blank one. A note that is
  // no longer there was restored already.
  const open = actions.filter((action) => (
    action.type !== 'note'
    || state.deletedNotes.some(({ note }) => note.id === action.note.id)
    || !hasMeaningfulNoteContent({ title: action.note.title, html: action.note.content })
  ));
  const restored = applyUndoActionsWithSync(
    { notes: state.notes, folders: state.folders },
    open,
    clientUpdatedAt,
  );
  // A folder's Undo only puts notes back in their folder. One deleted since stays recoverable.
  const noteIds = new Set(actions.flatMap((action) => (action.type === 'note' ? [action.note.id] : [])));
  return {
    ...restored,
    deletedNotes: unparkNotes(state.deletedNotes, noteIds, restored.notes),
  };
}
