import type { Note } from '../store';
import { keepNoteOrder, noteDate, orderNotes, readNoteOrder } from '../note-order';

const note = (id: string, title: string, created: number, edited: number) => ({
  id, title, content: '<p>Words.</p>', createdAt: new Date(2026, 0, created).toISOString(), updatedAt: new Date(2026, 1, edited).toISOString(),
}) as Note;
const NOTES = [note('b', 'day 10', 1, 3), note('a', 'Day 2', 2, 2), note('c', '', 3, 1)];
const ids = (notes: Note[]) => notes.map(({ id }) => id);

it('orders notes by their last edit, their first day or their name', () => {
  expect(ids(orderNotes(NOTES, 'edited'))).toEqual(['b', 'a', 'c']);
  expect(ids(orderNotes(NOTES, 'created'))).toEqual(['c', 'a', 'b']);
  // A note without a title goes by its first line, and numbers count.
  expect(ids(orderNotes(NOTES, 'title'))).toEqual(['a', 'b', 'c']);
  expect(ids(NOTES)).toEqual(['b', 'a', 'c']);
  expect(noteDate(NOTES[0], 'created')).toBe(NOTES[0].createdAt);
  expect(noteDate(NOTES[0], 'title')).toBe(NOTES[0].updatedAt);
});

it('remembers the order, and starts with the last edit', () => {
  expect(readNoteOrder()).toBe('edited');
  keepNoteOrder('title');
  expect(readNoteOrder()).toBe('title');
});
