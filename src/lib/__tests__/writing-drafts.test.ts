/**
 * An editor saves a moment after the reader pauses. A crash in the middle of
 * a sentence lost that sentence, so each keystroke is kept on its own and the
 * next launch puts back whatever no save picked up.
 */
jest.mock('../api-config', () => ({
  PRIMARY_BACKEND_URL: 'https://example.test',
  getAuthHeaders: jest.fn(async () => ({ 'Content-Type': 'application/json' })),
}));
jest.mock('@react-native-community/netinfo', () => ({ addEventListener: jest.fn(() => jest.fn()) }));
jest.mock('../bug-logger', () => ({ logBugError: jest.fn(), logBugEvent: jest.fn() }));
jest.mock('../mmkv-storage', () => {
  const store = new Map<string, string>();
  return {
    mmkvStorage: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => { store.set(key, value); },
      removeItem: (key: string) => { store.delete(key); },
    },
    getDeviceId: () => 'test-device-id',
    getSharedEncryptionKey: () => 'test-key',
    isRecoverySession: () => false,
  };
});

import { canonicalJournalEntryId } from '../journal-entry-merge';
import { flushUnfoldStorePersist, recoverHeldDrafts, useUnfoldStore, type JournalEntry, type Note } from '../store';
import { peekSyncOutbox, replaceSyncOutbox } from '../sync-outbox';
import { dropJournalDraft, keepJournalDraft, keepNoteDraft, readWritingDrafts, WRITING_DRAFTS_KEY } from '../writing-drafts';
import { mayPushWriting } from '../writing-sync-base';
import { mmkvStorage } from '../mmkv-storage';

const SERIES = 'synthetic-series';
const AT = '2026-09-01T08:00:00.000Z';
const DAY = { devotionalId: SERIES, dayNumber: 2 };
const ENTRY: JournalEntry = {
  id: canonicalJournalEntryId(SERIES, 2), ...DAY, content: 'Saved words.', createdAt: AT, updatedAt: AT,
};
const NOTE: Note = {
  id: 'synthetic-note', title: 'Title', content: '<p>One</p>', createdAt: AT, updatedAt: AT,
  category: 'general', tags: [], isFavorite: false, scriptureRefs: [],
};

function onDisk({ journalEntries = [ENTRY], notes = [NOTE], series = true } = {}) {
  useUnfoldStore.setState({
    devotionals: series
      ? [{ id: SERIES, title: 'Synthetic', totalDays: 7, currentDay: 2, days: [], createdAt: AT, updatedAt: AT }]
      : [],
    journalEntries,
    notes,
  } as never);
  flushUnfoldStorePersist();
}

const relaunch = () => useUnfoldStore.persist.rehydrate();
const entry = () => useUnfoldStore.getState().journalEntries.find((item) => item.dayNumber === 2);
const queued = (table: string) => peekSyncOutbox().filter((change) => change.table === table);
const nothingKept = () => expect(readWritingDrafts()).toEqual({ journal: {}, notes: {} });

beforeEach(() => {
  useUnfoldStore.getState().reset();
  replaceSyncOutbox([]);
  mmkvStorage.removeItem(WRITING_DRAFTS_KEY);
});

describe('words typed when the app died', () => {
  it('come back on the page, once, and go out to the other devices', async () => {
    onDisk();
    keepJournalDraft({ ...DAY, field: 'content', base: 'Saved words.', text: 'Saved words. And the last sen' });
    await relaunch();
    expect(entry()?.content).toBe('Saved words. And the last sen');
    expect(queued('journal_entries')).toMatchObject([{ data: { content: 'Saved words. And the last sen' } }]);
    nothingKept();
    await relaunch();
    expect(entry()?.content).toBe('Saved words. And the last sen');
  });

  it('begin the entry when the day had none', async () => {
    onDisk({ journalEntries: [] });
    keepJournalDraft({ ...DAY, field: 'content', base: '', text: 'First wor' });
    await relaunch();
    expect(entry()).toMatchObject({ id: ENTRY.id, content: 'First wor' });
  });

  it('join what a later save or another device wrote', async () => {
    onDisk({ journalEntries: [{ ...ENTRY, content: 'Saved words.\nFrom the tablet.' }] });
    keepJournalDraft({ ...DAY, field: 'content', base: 'Saved words.', text: 'Saved words.\nFrom the phone.' });
    await relaunch();
    expect(entry()?.content).toContain('From the tablet.');
    expect(entry()?.content).toContain('From the phone.');
    expect(entry()?.content.match(/Saved words\./g)).toHaveLength(1);
  });

  it('come back in a SOAP field, an answer and a prayer without touching the rest', async () => {
    onDisk();
    keepJournalDraft({ ...DAY, field: 'soap:observation', base: '', text: 'What I noti' });
    keepJournalDraft({ ...DAY, field: 'answer:A question?', base: '', text: 'My answ' });
    keepJournalDraft({ ...DAY, field: 'prayer', base: '', text: 'For my moth' });
    await relaunch();
    expect(entry()).toMatchObject({
      content: 'Saved words.',
      soapResponses: { scripture: '', observation: 'What I noti', application: '', prayer: '' },
      questionResponses: [{ question: 'A question?', response: 'My answ' }],
      prayerRequests: [{ text: 'For my moth' }],
    });
    await relaunch();
    expect(entry()?.prayerRequests).toHaveLength(1);
    nothingKept();
  });

  it('stay taken back when the reader erased them', async () => {
    onDisk();
    keepJournalDraft({ ...DAY, field: 'content', base: 'Saved words.', text: '' });
    await relaunch();
    expect(entry()?.content).toBe('');
  });

  it('wait for a series that is not on this phone yet', async () => {
    onDisk({ journalEntries: [], series: false });
    keepJournalDraft({ ...DAY, field: 'content', base: '', text: 'Kept' });
    await relaunch();
    expect(entry()).toBeUndefined();
    onDisk({ journalEntries: [] });
    await relaunch();
    expect(entry()?.content).toBe('Kept');
  });

  it('go into the series or note a pull brings back, before anything new is typed', async () => {
    onDisk({ journalEntries: [], notes: [], series: false });
    keepJournalDraft({ ...DAY, field: 'content', base: 'Saved words.', text: 'Saved words. Crashed tail' });
    keepNoteDraft({ id: NOTE.id, title: 'Title', content: '<p>One two</p>', baseTitle: 'Title', base: NOTE.content, typedAt: AT });
    await relaunch();
    expect(Object.keys(readWritingDrafts().notes)).toHaveLength(1);
    onDisk();
    recoverHeldDrafts();
    expect(entry()?.content).toBe('Saved words. Crashed tail');
    expect(useUnfoldStore.getState().notes[0].content).toBe('<p>One two</p>');
    nothingKept();
  });

  it('become a note of their own when another device deleted the one being written', async () => {
    onDisk({ notes: [] });
    useUnfoldStore.setState({ deletedNotes: [{ note: NOTE, deletedAt: new Date().toISOString() }] });
    flushUnfoldStorePersist();
    keepNoteDraft({ id: NOTE.id, title: 'Title', content: '<p>One two</p>', baseTitle: 'Title', base: NOTE.content, typedAt: AT });
    await relaunch();
    const { notes, deletedNotes } = useUnfoldStore.getState();
    expect(notes).toMatchObject([{ content: '<p>One two</p>' }]);
    expect(notes[0].id).not.toBe(NOTE.id);
    expect(deletedNotes).toHaveLength(1);
  });

  it('do not outlive a full reset', async () => {
    onDisk({ notes: [] });
    keepNoteDraft({ id: NOTE.id, title: 'Title', content: '<p>Private</p>', baseTitle: 'Title', base: NOTE.content, typedAt: AT });
    await relaunch();
    useUnfoldStore.getState().reset();
    mmkvStorage.removeItem(WRITING_DRAFTS_KEY);
    onDisk();
    recoverHeldDrafts();
    expect(useUnfoldStore.getState().notes[0].content).toBe(NOTE.content);
  });

  it('go with a series the reader deletes', () => {
    onDisk();
    keepJournalDraft({ ...DAY, field: 'content', base: '', text: 'Private' });
    useUnfoldStore.getState().removeDevotional(SERIES);
    nothingKept();
  });

  it('do nothing once a save has taken them', async () => {
    onDisk();
    keepJournalDraft({ ...DAY, field: 'content', base: 'Saved words.', text: 'Saved words. More' });
    dropJournalDraft({ ...DAY, field: 'content' });
    await relaunch();
    expect(entry()?.content).toBe('Saved words.');
    expect(peekSyncOutbox()).toEqual([]);
  });

  it('come back in a note', async () => {
    onDisk();
    keepNoteDraft({ id: NOTE.id, title: 'Title', content: '<p>One</p><p>Tw</p>', baseTitle: NOTE.title, base: NOTE.content, typedAt: AT });
    await relaunch();
    expect(useUnfoldStore.getState().notes).toMatchObject([{ id: NOTE.id, content: '<p>One</p><p>Tw</p>' }]);
    expect(queued('notes')).toHaveLength(1);
    nothingKept();
  });

  it('leave a name given on another device alone', async () => {
    onDisk({ notes: [{ ...NOTE, title: 'Renamed elsewhere' }] });
    keepNoteDraft({ id: NOTE.id, title: 'Title', content: '<p>One two</p>', baseTitle: 'Title', base: NOTE.content, typedAt: AT });
    await relaunch();
    expect(useUnfoldStore.getState().notes).toMatchObject([{ title: 'Renamed elsewhere', content: '<p>One two</p>' }]);
  });

  it('keep both notes when another device rewrote the same one', async () => {
    onDisk({ notes: [{ ...NOTE, content: '<p>Rewritten elsewhere</p>', updatedAt: '2099-01-01T00:00:00.000Z' }] });
    keepNoteDraft({ id: NOTE.id, title: 'Title', content: '<p>Typed here</p>', baseTitle: NOTE.title, base: NOTE.content, typedAt: AT });
    await relaunch();
    const { notes } = useUnfoldStore.getState();
    expect(notes.find((note) => note.id === NOTE.id)?.content).toBe('<p>Typed here</p>');
    expect(notes.find((note) => note.id !== NOTE.id)?.content).toBe('<p>Rewritten elsewhere</p>');
    expect(queued('notes')).toHaveLength(2);
  });

  it('survive a damaged vault without stopping the launch', async () => {
    onDisk();
    mmkvStorage.setItem(WRITING_DRAFTS_KEY, '{not json');
    await relaunch();
    expect(entry()?.content).toBe('Saved words.');
  });
});

describe('writing that waits to see what other devices wrote', () => {
  const HOUR = 60 * 60 * 1000;

  it('waits while a look keeps failing, for a day at most', () => {
    expect(mayPushWriting('refused', HOUR)).toBe(false);
    expect(mayPushWriting('refused', 24 * HOUR)).toBe(false);
    expect(mayPushWriting('refused', 25 * HOUR)).toBe(true);
  });

  it('counts no time without a connection', () => {
    mayPushWriting('seen', 0);
    expect(mayPushWriting('unreached', HOUR)).toBe(false);
    expect(mayPushWriting('unreached', 100 * HOUR)).toBe(false);
    expect(mayPushWriting('refused', 101 * HOUR)).toBe(false);
    mayPushWriting('seen', 102 * HOUR);
  });

  it('starts a new day after a look succeeds, or when the clock moves back', () => {
    expect(mayPushWriting('seen', 25 * HOUR)).toBe(true);
    expect(mayPushWriting('refused', 26 * HOUR)).toBe(false);
    expect(mayPushWriting('refused', 2 * HOUR)).toBe(false);
    expect(mayPushWriting('refused', 25 * HOUR)).toBe(false);
    expect(mayPushWriting('refused', 26 * HOUR)).toBe(true);
  });
});

it('leaves nothing in Recently Deleted for a note that never held anything', () => {
  onDisk({ notes: [NOTE, { ...NOTE, id: 'blank', title: '', content: '<p></p>' }] });
  useUnfoldStore.getState().deleteNote('blank');
  useUnfoldStore.getState().deleteNote(NOTE.id);
  expect(useUnfoldStore.getState().deletedNotes.map(({ note }) => note.id)).toEqual([NOTE.id]);
});

it('puts back a prayer begun on the wall, beside one begun on the page, and the rest of a line on how one was answered', async () => {
  const about = { id: 'p1', text: 'Healing', isAnswered: true, answeredAt: AT, createdAt: AT, how: 'She slept.' };
  onDisk({ journalEntries: [{ ...ENTRY, prayerRequests: [about] }] });
  keepJournalDraft({ ...DAY, field: 'prayer', base: '', text: 'Rain' });
  keepJournalDraft({ ...DAY, field: 'prayer:wall', base: '', text: 'Anna' });
  keepJournalDraft({ ...DAY, field: 'how:p1', base: 'She slept.', text: 'She slept. And then she sa' });
  await relaunch();
  expect(entry()?.prayerRequests).toEqual([
    expect.objectContaining({ id: 'p1', isAnswered: true, how: 'She slept. And then she sa' }),
    expect.objectContaining({ text: 'Rain' }),
    expect.objectContaining({ text: 'Anna' }),
  ]);
  nothingKept();
});

it('keeps a line on how on the page when its prayer is gone', async () => {
  onDisk();
  keepJournalDraft({ ...DAY, field: 'how:gone', base: '', text: 'She slept.' });
  await relaunch();
  expect(entry()?.content).toBe('Saved words.\n\nShe slept.');
  nothingKept();
});
