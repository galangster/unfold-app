/** The journal, prayers, notes and what was saved. */
import { appendJournalContent } from '@/lib/companion-journal';
import { hasPages } from '@/lib/exported-pages';
import { isLockedNow, openJournal } from '@/lib/journal-lock';
import { todayInJournal } from '@/lib/journal-today';
import { DAYS_KEPT } from '@/lib/note-merge';
import { savedHref } from '@/lib/saved-link';
import { useUnfoldStore } from '@/lib/store';
import type { ActionHref, ActionOutcome, CompanionActionDefinition } from './types';
import { tidy } from './values';

/** As long as the notebook lets one be typed. */
const LONGEST_FOLDER_NAME = 40;

const state = () => useUnfoldStore.getState();
const journalTab = (segment: string): ActionHref => ({ pathname: '/(tabs)/(journal)', params: { segment, at: String(Date.now()) } });
const noteHref = (noteId: string): ActionHref => ({ pathname: '/(tabs)/(journal)/note-detail', params: { noteId } });

/** The day a journal entry written now belongs to. */
const today = (now: Date) => todayInJournal(state().devotionals, state().currentDevotionalId, now);

const journalHref = (day: { devotionalId: string; dayNumber: number }): ActionHref => ({
  pathname: '/(tabs)/(today)/journal',
  params: { devotionalId: day.devotionalId, dayNumber: String(day.dayNumber) },
});

const notYet = (title: string): ActionOutcome => ({ state: 'dismissed', text: 'Writing here is part of Premium.', title });

function entryFor(day: { devotionalId: string; dayNumber: number }) {
  const id = state().addJournalEntry({ ...day, content: '' });
  return state().journalEntries.find((entry) => entry.id === id);
}

function saveNote(text: string, category: 'general' | 'prayer'): string {
  return state().addNote({
    title: '', content: text, category, tags: [], isFavorite: false, scriptureRefs: [],
  });
}

/** For what shows or removes words that are already written: a locked journal is opened by its reader first. */
function behindLock(title: string, run: CompanionActionDefinition['run']): CompanionActionDefinition['run'] {
  return async (args, context) => {
    if (isLockedNow()) await openJournal();
    if (isLockedNow()) return { state: 'dismissed', text: 'Your journal is locked, so I left it alone.', title };
    return run(args, context);
  };
}

export const WRITING_ACTIONS: CompanionActionDefinition[] = [
  {
    id: 'journal.write',
    member: true,
    group: 'journal',
    icon: 'pencil',
    title: 'Start a journal entry',
    example: 'Start a journal entry',
    run: (_args, { now, gate }) => {
      if (!gate()) return notYet('Journal');
      const day = today(now);
      const href = day ? journalHref(day) : { pathname: '/(tabs)/(journal)/note-detail', params: { startEditing: 'true' } };
      return {
        state: 'opened', go: true, text: 'A quiet page, just for you.', title: day ? 'Today’s journal' : 'New note',
        detail: day ? `Day ${day.dayNumber}` : undefined, open: { label: 'Open', href }, form: 'book',
      };
    },
  },
  {
    id: 'journal.add',
    member: true,
    group: 'journal',
    icon: 'pencil',
    title: 'Write something in my journal',
    example: 'Add to my journal: today I felt at peace',
    run: ({ text }, { now, gate }) => {
      if (!gate()) return notYet('Journal');
      const written = tidy(String(text ?? ''));
      if (!written) {
        return {
          state: 'asking', ask: 'text', text: 'I’m listening. What would you like to write?', title: 'Today’s journal',
          detail: 'Your next message goes in', keep: 'Never mind', mood: 'listening',
        };
      }
      const day = today(now);
      if (!day) {
        const noteId = saveNote(written, 'general');
        return {
          state: 'done', text: 'It’s in your notebook.', title: 'Saved to your notebook', detail: written,
          undo: { id: 'note.delete', args: { note: noteId, confirmed: true, only: written } }, open: { label: 'Open', href: noteHref(noteId) }, form: 'book',
        };
      }
      const entry = entryFor(day);
      if (!entry) return { state: 'failed', text: 'That didn’t save. Try again.', title: 'Today’s journal' };
      const before = entry.content ?? '';
      const after = appendJournalContent(before, written);
      state().updateJournalEntry(entry.id, after);
      return {
        state: 'done', text: 'It’s in today’s journal.', title: 'Today’s journal', detail: written,
        undo: { id: 'journal.restore', args: { entry: entry.id, added: after.slice(before.trimEnd().length) } },
        open: { label: 'Open', href: journalHref(day) }, form: 'book', reaction: 'nod',
      };
    },
  },
  {
    id: 'journal.restore',
    group: 'journal',
    icon: 'pencil',
    title: 'Take the last words back out',
    example: '',
    internal: true,
    run: ({ entry: entryId, added }) => {
      const entry = state().journalEntries.find((candidate) => candidate.id === entryId);
      const own = String(added ?? '');
      if (!own || !entry?.content.endsWith(own)) {
        return { state: 'failed', text: 'You’ve written more since, so I left it alone.', title: 'Today’s journal' };
      }
      state().updateJournalEntry(entry.id, entry.content.slice(0, -own.length));
      return { state: 'done', text: 'I took it back out.', title: 'Today’s journal' };
    },
  },
  {
    id: 'journal.open',
    group: 'journal',
    icon: 'book',
    title: 'Open my journal',
    example: 'Open my journal',
    run: () => ({
      state: 'opened', go: true, text: 'Here’s everything you’ve written.', title: 'Your journal',
      open: { label: 'Open', href: journalTab('reflections') }, form: 'book',
    }),
  },
  {
    id: 'journal.calendar',
    group: 'journal',
    icon: 'book',
    title: 'See my journal by day',
    example: 'Open my journal calendar',
    run: () => ({
      state: 'opened', go: true, text: 'Pick a day to see what you wrote on it.', title: 'Calendar',
      open: { label: 'Open', href: { pathname: '/(tabs)/(journal)/calendar' } }, form: 'book',
    }),
  },
  {
    id: 'journal.export',
    group: 'journal',
    icon: 'book',
    title: 'Save a copy of my journal',
    example: 'Export my journal',
    run: () => (!hasPages(state().journalEntries, state().notes) ? {
      state: 'dismissed', text: 'Nothing is written yet. Once something is, you can keep a copy of all of it.', title: 'Save a copy',
    } : {
      state: 'opened', go: true, text: 'Choose a PDF or a text file, and it’s yours to keep.', title: 'Save a copy',
      open: { label: 'Open', href: { pathname: '/(tabs)/(journal)/calendar', params: { save: 'true' } } }, form: 'book',
    }),
  },
  {
    id: 'prayer.add',
    member: true,
    group: 'journal',
    icon: 'pray',
    title: 'Write a prayer request',
    example: 'Add a prayer request for my sister',
    run: ({ text }, { now, gate }) => {
      if (!gate()) return notYet('Prayer request');
      const prayer = tidy(String(text ?? ''));
      if (!prayer) {
        return {
          state: 'asking', ask: 'text', text: 'Who or what is this prayer for?', title: 'Prayer request',
          detail: 'Your next message becomes the prayer', keep: 'Never mind', form: 'flame', mood: 'praying',
        };
      }
      const day = today(now);
      if (!day) {
        const noteId = saveNote(prayer, 'prayer');
        return {
          state: 'done', text: 'It’s written down, with your notes.', title: 'Prayer request', detail: prayer,
          undo: { id: 'note.delete', args: { note: noteId, confirmed: true, only: prayer } }, open: { label: 'Open', href: noteHref(noteId) },
          form: 'flame', mood: 'praying',
        };
      }
      const entry = entryFor(day);
      if (!entry) return { state: 'failed', text: 'That didn’t save. Try again.', title: 'Prayer request' };
      state().addPrayerRequest(entry.id, prayer);
      return {
        state: 'done', text: 'It’s written down. It will be here when you come back to pray.', title: 'Prayer request', detail: prayer,
        open: { label: 'Open', href: journalHref(day) }, form: 'flame', mood: 'praying',
      };
    },
  },
  {
    id: 'prayer.open',
    group: 'journal',
    icon: 'pray',
    title: 'See all my prayers',
    example: 'Show my prayers',
    run: () => ({
      state: 'opened', go: true, text: 'Every prayer you’ve written, and the ones that were answered.', title: 'Prayers',
      open: { label: 'Open', href: { pathname: '/(tabs)/(journal)/prayers' } }, form: 'flame', mood: 'praying',
    }),
  },
  {
    id: 'prayer.answered',
    group: 'journal',
    icon: 'spark',
    title: 'Mark a prayer answered',
    example: 'My prayer was answered',
    run: behindLock('Prayer request', ({ entry: entryId, prayer: prayerId, undo }) => {
      const open = state().journalEntries
        .flatMap((entry) => (entry.prayerRequests ?? []).map((prayer) => ({ entry, prayer })))
        .filter(({ prayer }) => prayer.text.trim());
      const chosen = open.find(({ entry, prayer }) => entry.id === entryId && prayer.id === prayerId);
      if (chosen) {
        if (chosen.prayer.isAnswered === Boolean(undo)) state().togglePrayerAnswered(chosen.entry.id, chosen.prayer.id);
        return undo
          ? { state: 'done', text: 'It’s back on your list.', title: 'Prayer request' }
          : {
            state: 'done', text: 'Thanks be to God.', title: 'Answered', detail: chosen.prayer.text,
            undo: { id: 'prayer.answered', args: { entry: chosen.entry.id, prayer: chosen.prayer.id, undo: true } }, form: 'star', reaction: 'cheer',
          };
      }
      const waiting = open.filter(({ prayer }) => !prayer.isAnswered)
        .sort((a, b) => b.prayer.createdAt.localeCompare(a.prayer.createdAt));
      if (waiting.length === 0) {
        return { state: 'dismissed', text: 'That’s good news. No prayer is waiting here, but tell me what happened.', title: 'Answered prayer', mood: 'joyful', reaction: 'cheer' };
      }
      return {
        state: 'offered', text: 'Tell me which one.', title: 'Answered prayer',
        options: waiting.slice(0, 4).map(({ entry, prayer }) => ({
          label: prayer.text, call: { id: 'prayer.answered', args: { entry: entry.id, prayer: prayer.id } },
        })),
        keep: 'Not now', mood: 'joyful',
      };
    }),
  },
  {
    id: 'note.add',
    member: true,
    group: 'journal',
    icon: 'note',
    title: 'Write a note',
    example: 'Make a note: ask Pastor Dan about grace',
    run: ({ text }, { gate }) => {
      const written = tidy(String(text ?? ''));
      if (!gate()) return notYet('Note');
      if (!written) {
        return {
          state: 'opened', go: true, text: 'A new page is open.', title: 'New note',
          open: { label: 'Open', href: { pathname: '/(tabs)/(journal)/note-detail', params: { startEditing: 'true' } } }, form: 'book',
        };
      }
      const noteId = saveNote(written, 'general');
      return {
        state: 'done', text: 'Noted.', title: 'Note', detail: written,
        undo: { id: 'note.delete', args: { note: noteId, confirmed: true, only: written } }, open: { label: 'Open', href: noteHref(noteId) }, reaction: 'nod',
      };
    },
  },
  {
    id: 'note.delete',
    group: 'journal',
    icon: 'trash',
    title: 'Delete a note',
    example: 'Delete my last note',
    run: behindLock('Note', ({ note: noteId, confirmed, only }) => {
      const { notes, deleteNote } = state();
      const chosen = noteId ? notes.find((note) => note.id === noteId)
        : [...notes].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
      if (!chosen) return { state: 'failed', text: noteId ? 'That note is already gone.' : 'You have no notes yet.', title: 'Note' };
      if (only && chosen.content !== only) return { state: 'failed', text: 'You’ve written more since, so I left it alone.', title: 'Note' };
      const name = chosen.title.trim() || chosen.content.trim() || 'Untitled note';
      if (!confirmed) {
        return {
          state: 'offered', text: 'This one?', title: name, detail: `You can restore it for ${DAYS_KEPT} days`,
          options: [{ label: 'Delete it', call: { id: 'note.delete', args: { note: chosen.id, confirmed: true } }, destructive: true }],
          keep: 'Keep it',
        };
      }
      deleteNote(chosen.id);
      return { state: 'done', text: 'It’s gone.', title: name, detail: 'Deleted', undo: { id: 'note.restore', args: { note: chosen.id } }, reaction: 'letGo' };
    }),
  },
  {
    id: 'note.restore',
    group: 'journal',
    icon: 'note',
    title: 'Put a note back',
    example: '',
    internal: true,
    run: ({ note }) => {
      state().restoreNote(String(note));
      return { state: 'done', text: 'It’s back.', title: 'Note' };
    },
  },
  {
    id: 'notes.open',
    group: 'journal',
    icon: 'note',
    title: 'Open my notebook',
    example: 'Show my notes',
    run: () => ({ state: 'opened', go: true, text: 'Your notebook.', title: 'Notebook', open: { label: 'Open', href: journalTab('notebook') }, form: 'book' }),
  },
  {
    id: 'notes.deleted',
    group: 'journal',
    icon: 'trash',
    title: 'Find deleted notes',
    example: 'Show recently deleted notes',
    run: () => ({
      state: 'opened', go: true, text: `Deleted notes stay here for ${DAYS_KEPT} days.`, title: 'Recently deleted',
      open: { label: 'Open', href: { pathname: '/(tabs)/(journal)/recently-deleted' } },
    }),
  },
  {
    id: 'folder.add',
    member: true,
    group: 'journal',
    icon: 'plus',
    title: 'Make a notebook folder',
    example: 'Make a folder called Sermons',
    run: ({ name }, { gate }) => {
      const called = tidy(String(name ?? '')).slice(0, LONGEST_FOLDER_NAME);
      if (!called) {
        return { state: 'asking', ask: 'name', text: 'What shall we call it?', title: 'New folder', keep: 'Never mind', mood: 'listening' };
      }
      if (!gate()) return notYet('Folder');
      const folder = state().addFolder(called);
      return {
        state: 'done', text: 'It’s in your notebook.', title: called, detail: 'New folder',
        undo: { id: 'folder.remove', args: { folder } }, open: { label: 'Open', href: journalTab('notebook') },
      };
    },
  },
  {
    id: 'folder.remove',
    group: 'journal',
    icon: 'trash',
    title: 'Remove a folder',
    example: '',
    internal: true,
    run: ({ folder }) => {
      state().deleteFolder(String(folder));
      return { state: 'done', text: 'The folder is gone. Any notes in it stay.', title: 'Folder' };
    },
  },
  {
    id: 'saved.open',
    group: 'journal',
    icon: 'bookmark',
    title: 'See what I saved',
    example: 'Show my highlights',
    run: () => ({
      state: 'opened', go: true, text: 'The lines you kept.', title: 'Saved',
      open: { label: 'Open', href: savedHref() }, form: 'heart',
    }),
  },
];
