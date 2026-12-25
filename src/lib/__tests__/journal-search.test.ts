import type { Devotional, JournalEntry, Note } from '../store';
import { searchJournal, writtenLatestFirst } from '../journal-search';

const at = (day: number) => new Date(2026, 11, day).toISOString();
const entry = { id: 'e', devotionalId: 's', dayNumber: 2, content: 'First light.', questionResponses: [{ question: 'Where is the well?', response: 'By the gate.' }], createdAt: at(4), updatedAt: at(4) } as unknown as JournalEntry;
const note = { id: 'n', title: 'Harvest', content: '<p>Wheat by the gate</p>', tags: ['ruth'], scriptureRefs: [], createdAt: at(1), updatedAt: at(5) } as unknown as Note;
const blank = { ...note, id: 'blank', title: '', content: '<p></p>' } as Note;
const devotionals = [{ id: 's', title: 'Water in the desert', days: [{ dayNumber: 2, title: 'A deep well' }] }] as unknown as Devotional[];
const search = (query: string, notes = [note, blank]) => searchJournal({ pages: writtenLatestFirst([entry], notes), saved: [], devotionals }, query)
  .map((match) => (match.kind === 'entry' ? match.entry.id : match.kind === 'note' ? match.note.id : ''));

it('lists all that was written until something is typed, the latest first', () => {
  expect(search('')).toEqual(['n', 'blank', 'e']);
});

it('finds a note that is only a tag', () => {
  expect(search('ruth', [blank])).toEqual(['blank']);
});

it('finds answers, questions, tags and the reading an entry belongs to', () => {
  expect(search('gate')).toEqual(['n', 'e']);
  expect(search('well gate')).toEqual(['e']);
  expect(search('desert light')).toEqual(['e']);
  expect(search('ruth harvest')).toEqual(['n']);
  expect(search('div')).toEqual([]);
});

it('sees a note as it is now', () => {
  expect(search('barley')).toEqual([]);
  expect(search('barley', [{ ...note, content: '<p>Barley</p>' }])).toEqual(['n']);
});
