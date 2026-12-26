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

it('knows a reading by its new name', () => {
  const search = (series: Devotional) => searchJournal({ pages: writtenLatestFirst([entry], []), saved: [], devotionals: [series] }, 'spring').length;
  expect(search(devotionals[0])).toBe(0);
  expect(search({ ...devotionals[0], title: 'Spring' })).toBe(1);
  expect(search({ ...devotionals[0], days: [{ ...devotionals[0].days[0], title: 'A spring' }] })).toBe(1);
  expect(search(devotionals[0])).toBe(0);
});

it('looks up a reading once for all the keys of a word', () => {
  const find = jest.fn(Array.prototype.find);
  const days = Object.assign([...devotionals[0].days], { find });
  const series = { ...devotionals[0], days };
  const pages = writtenLatestFirst([entry], []);
  for (const query of ['d', 'de', 'des', 'zz']) searchJournal({ pages, saved: [], devotionals: [series] }, query);
  expect(find).toHaveBeenCalledTimes(1);
});
