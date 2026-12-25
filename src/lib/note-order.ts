/** The order of the notebook's list. */
import { mmkvStorage } from '@/lib/mmkv-storage';
import { sortJournalItemsByDateDescending } from '@/lib/journal-month-groups';
import { noteHeading } from '@/lib/note-html';
import type { Note } from '@/lib/store';

export const NOTE_ORDERS = [
  { id: 'edited', label: 'Last edited' },
  { id: 'created', label: 'Date created' },
  { id: 'title', label: 'Title' },
] as const;

export type NoteOrder = (typeof NOTE_ORDERS)[number]['id'];

export const NOTE_ORDER_KEY = 'unfold-note-order';

export function readNoteOrder(): NoteOrder {
  const kept = mmkvStorage.getItem(NOTE_ORDER_KEY);
  return NOTE_ORDERS.find(({ id }) => id === kept)?.id ?? 'edited';
}

export const keepNoteOrder = (order: NoteOrder) => mmkvStorage.setItem(NOTE_ORDER_KEY, order);

/** The date a note goes by in this order. */
export const noteDate = (note: Note, order: NoteOrder) => (order === 'created' ? note.createdAt : note.updatedAt);

/** Numbers count, and case and accents do not. */
const byName = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
/** A note is replaced when it changes, so its name is read once. */
const names = new WeakMap<Note, string>();
function noteName(note: Note): string {
  const known = names.get(note);
  if (known !== undefined) return known;
  const { title } = noteHeading(note);
  names.set(note, title);
  return title;
}

export function orderNotes(notes: Note[], order: NoteOrder): Note[] {
  if (order !== 'title') return sortJournalItemsByDateDescending(notes, (note) => noteDate(note, order));
  return [...notes].sort((a, b) => byName.compare(noteName(a), noteName(b)));
}
