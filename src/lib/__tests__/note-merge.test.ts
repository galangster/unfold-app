import { mergeNoteThreeWay } from '../note-merge';
import type { Note } from '../store';

const AT = '2026-09-01T08:00:00.000Z';
const BASE: Note = {
  id: 'synthetic-note', title: 'Name', content: '<p>One</p>', createdAt: AT, updatedAt: AT,
  category: 'general', tags: [], isFavorite: false, scriptureRefs: [],
};
const local = (change: Partial<Note>): Note => ({ ...BASE, updatedAt: '2026-09-01T09:00:00.000Z', ...change });
const remote = (change: Partial<Note>): Note => ({ ...BASE, updatedAt: '2026-09-01T10:00:00.000Z', ...change });

describe('two devices with one note', () => {
  it('takes a name from one and the text from the other', () => {
    const { note, otherCopy } = mergeNoteThreeWay(BASE, local({ content: '<p>One two</p>' }), remote({ title: 'New name' }));
    expect(note).toMatchObject({ title: 'New name', content: '<p>One two</p>' });
    expect(otherCopy).toBeNull();
  });

  it('keeps both names when both renamed it, and settles there', () => {
    const { note } = mergeNoteThreeWay(BASE, local({ title: 'Morning' }), remote({ title: 'Psalms' }));
    expect(note.title).toBe('Morning / Psalms');
    expect(mergeNoteThreeWay(BASE, local({ title: 'Psalms' }), remote({ title: note.title })).note.title).toBe('Morning / Psalms');
  });

  it('keeps a picture only one of them added', () => {
    const picture = '<p>One two</p><img src="synthetic.png">';
    const { note } = mergeNoteThreeWay(BASE, local({ content: '<p>One <b>two</b></p>' }), remote({ content: picture }));
    expect(note.content).toBe(picture);
  });
});
