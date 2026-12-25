/**
 * Two phones and one server, with real stores, outboxes and pulls. The server
 * keeps whichever row is dated last, as the real one does, so everything that
 * keeps words from being lost happens on the phones.
 */
import type { SyncPushChange, SyncTable } from '../sync-types';

type Row = { data: Record<string, unknown>; clientUpdatedAt: string; updatedAt: string; deleted: boolean };

const mockDisks: Record<string, Map<string, string>> = {};
let mockDevice = 'a';
const mockServer = { rows: new Map<string, Row & { table: SyncTable; id: string }>(), tick: 0 };
/** What the network does to the next request: works, never arrives, or loses only the answer. */
let mockNetwork: (url: string) => 'ok' | 'down' | 'answer-lost' = () => 'ok';

/** What the reader does while a request is out. */
let mockWhileWaiting = () => {};

jest.mock('../mmkv-storage', () => ({
  mmkvStorage: {
    getItem: (key: string) => mockDisks[mockDevice].get(key) ?? null,
    setItem: (key: string, value: string) => { mockDisks[mockDevice].set(key, value); },
    removeItem: (key: string) => { mockDisks[mockDevice].delete(key); },
  },
  getDeviceId: () => 'synthetic-device',
  getSharedEncryptionKey: () => 'synthetic-key',
  isRecoverySession: () => false,
}));
jest.mock('../api-config', () => ({
  PRIMARY_BACKEND_URL: 'https://synthetic.invalid',
  getAuthHeaders: async () => ({ 'Content-Type': 'application/json' }),
}));
jest.mock('../device-credential', () => ({
  authenticatedFetch: async (url: string, options: { body: string }) => {
    // No two requests share a moment, and neither do two phones' writes.
    jest.setSystemTime(Date.now() + 40);
    const state = mockNetwork(url);
    mockWhileWaiting();
    if (state === 'down') throw new Error('Synthetic network failure');
    const body = JSON.parse(options.body) as { changes?: SyncPushChange[]; lastPulledAt?: string | null };
    const answer = url.endsWith('/push') ? mockPush(body.changes ?? []) : mockPull(body.lastPulledAt ?? null);
    if (state === 'answer-lost') throw new Error('Synthetic lost answer');
    return { ok: true, json: async () => JSON.parse(JSON.stringify(answer)) };
  },
}));
jest.mock('@react-native-community/netinfo', () => ({ addEventListener: jest.fn(() => jest.fn()) }));
jest.mock('../bug-logger', () => ({ logBugError: jest.fn(), logBugEvent: jest.fn() }));
jest.mock('../logger', () => ({ logger: { log: jest.fn(), warn: jest.fn(), error: jest.fn() } }));

/**
 * Each phone boots its own copy of the app's modules. The outbox requires
 * these three later, outside that boot, so then they stand for the phone in use.
 */
let mockBooting = false;
const mockRunning: Record<string, Record<string, unknown>> = {};
function mockOwnModule(name: string, actual: () => object) {
  if (mockBooting) return actual();
  return new Proxy({}, { get: (_target, key) => (mockRunning[mockDevice][name] as Record<PropertyKey, unknown>)[key] });
}
jest.mock('../store', () => mockOwnModule('store', () => jest.requireActual('../store')));
jest.mock('../full-sync-pull', () => mockOwnModule('pull', () => jest.requireActual('../full-sync-pull')));
jest.mock('../deleted-series', () => mockOwnModule('deleted', () => jest.requireActual('../deleted-series')));

const serverNow = () => new Date(Date.parse('2030-01-01T00:00:00.000Z') + (mockServer.tick += 1)).toISOString();

function mockPush(changes: SyncPushChange[]) {
  return {
    results: changes.map((change) => {
      const key = `${change.table}:${change.id}`;
      const current = mockServer.rows.get(key);
      const answer = { table: change.table, id: change.id, requestedId: change.id };
      if (current && current.clientUpdatedAt > change.clientUpdatedAt) {
        return {
          ...answer,
          status: 'conflict',
          serverUpdatedAt: current.updatedAt,
          serverData: {
            ...current.data,
            id: change.id,
            clientUpdatedAt: current.clientUpdatedAt,
            updatedAt: current.updatedAt,
            deletedAt: current.deleted ? current.updatedAt : null,
          },
        };
      }
      const { createdAt: _own, ...data } = change.data;
      const updatedAt = serverNow();
      mockServer.rows.set(key, {
        table: change.table,
        id: change.id,
        data: { createdAt: current?.data.createdAt ?? change.clientUpdatedAt, ...current?.data, ...data },
        clientUpdatedAt: change.clientUpdatedAt,
        updatedAt,
        deleted: change.deleted,
      });
      return { ...answer, status: 'accepted', serverUpdatedAt: updatedAt };
    }),
  };
}

function mockPull(since: string | null) {
  const changes: Record<string, unknown[]> = {};
  for (const row of mockServer.rows.values()) {
    if (since && row.updatedAt <= since) continue;
    (changes[row.table] ??= []).push({
      id: row.id,
      data: { ...row.data, id: row.id, clientUpdatedAt: row.clientUpdatedAt, updatedAt: row.updatedAt },
      updatedAt: row.updatedAt,
      deleted: row.deleted,
    });
  }
  return { changes, timestamp: serverNow() };
}

const FOLDER = { id: 'synthetic-folder', name: 'Folder', sortOrder: 0, createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' };
const SERIES = 'synthetic-series';
const DAY = 3;

function boot() {
  let modules!: {
    store: typeof import('../store');
    outbox: typeof import('../sync-outbox');
    pull: typeof import('../full-sync-pull');
    deleted: typeof import('../deleted-series');
    undo: typeof import('../journal-undo');
    drafts: typeof import('../writing-drafts');
  };
  mockBooting = true;
  jest.isolateModules(() => {
    modules = {
      store: jest.requireActual('../store'),
      outbox: jest.requireActual('../sync-outbox'),
      pull: jest.requireActual('../full-sync-pull'),
      deleted: jest.requireActual('../deleted-series'),
      undo: jest.requireActual('../journal-undo'),
      drafts: jest.requireActual('../writing-drafts'),
    };
  });
  mockBooting = false;
  mockRunning[mockDevice] = modules;
  return modules;
}

/** One phone. Every use of it switches the shared mocks to its own disk first. */
class Phone {
  private modules!: ReturnType<typeof boot>;

  constructor(readonly name: string) {
    mockDisks[name] = new Map();
    this.launch();
    this.use(({ store }) => {
      store.useUnfoldStore.setState({
        devotionals: [{
          id: SERIES, title: 'Synthetic series', totalDays: 7, currentDay: DAY, days: [],
          createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z',
        }],
      } as never);
      store.flushUnfoldStorePersist();
    });
  }

  use<T>(work: (modules: ReturnType<typeof boot>) => T): T {
    mockDevice = this.name;
    return work(this.modules);
  }

  launch() {
    mockDevice = this.name;
    this.modules = boot();
  }

  /** The process dies: whatever was not yet written to disk is gone. */
  crash() {
    this.launch();
  }

  get actions() { return this.use(({ store }) => store.useUnfoldStore.getState()); }

  get entry() { return this.actions.getJournalEntry(SERIES, DAY); }

  write(change: (text: string) => string) {
    const { entry, actions } = this;
    if (entry) actions.updateJournalEntry(entry.id, change(entry.content));
    else actions.addJournalEntry({ devotionalId: SERIES, dayNumber: DAY, content: change('') });
  }

  async sync() {
    await this.use(({ outbox }) => { outbox.resetDrainStateForTesting(); return outbox.drainSyncOutbox(); });
    await this.use(({ pull }) => pull.triggerUserDataPull('test'));
  }
}

async function settle(...phones: Phone[]) {
  mockNetwork = () => 'ok';
  mockWhileWaiting = () => {};
  for (let round = 0; round < 3; round += 1) for (const phone of phones) await phone.sync();
}

const pass = (ms: number) => jest.setSystemTime(Date.now() + ms);

beforeEach(() => {
  mockServer.rows.clear();
  mockNetwork = () => 'ok';
  mockWhileWaiting = () => {};
  jest.useFakeTimers({ now: Date.parse('2026-02-01T08:00:00.000Z'), doNotFake: ['nextTick', 'queueMicrotask', 'setImmediate'] });
});

afterEach(() => {
  jest.restoreAllMocks();
  jest.clearAllTimers();
  jest.useRealTimers();
});

describe('one day written on two phones', () => {
  it.each(['a first', 'b first'])('keeps both when each began it offline, %s online', async (order) => {
    const a = new Phone('a');
    const b = new Phone('b');
    a.write(() => 'Morning words from the kitchen.');
    pass(60_000);
    b.write(() => 'Evening words from the porch.');
    await settle(...(order === 'a first' ? [a, b] : [b, a]));
    expect(a.entry?.content).toBe('Morning words from the kitchen.\n\nEvening words from the porch.');
    expect(b.entry?.content).toBe(a.entry?.content);
  });

  it('keeps an edit, a deletion and an addition made apart on the same page', async () => {
    const a = new Phone('a');
    const b = new Phone('b');
    a.write(() => 'First line.\nSecond line.\nThird line.');
    await settle(a, b);
    a.write((text) => text.replace('First line.', 'First line, said better.'));
    pass(5_000);
    b.write((text) => `${text.replace('Second line.\n', '')}\nFourth line.`);
    await settle(b, a);
    expect(a.entry?.content).toBe('First line, said better.\nThird line.\nFourth line.');
    expect(b.entry?.content).toBe(a.entry?.content);
  });

  it('keeps answers, prayers and SOAP fields from both', async () => {
    const a = new Phone('a');
    const b = new Phone('b');
    a.write(() => 'Shared page.');
    await settle(a, b);
    const { id } = a.entry!;
    a.actions.updateQuestionResponse(id, 'What stayed with you?', 'The quiet.');
    a.actions.addPrayerRequest(id, 'For my sister');
    a.actions.updateSoapResponse(id, 'prayer', 'Stay near.');
    pass(5_000);
    b.actions.updateQuestionResponse(id, 'What will you do?', 'Call home.');
    b.actions.addPrayerRequest(id, 'For patience');
    b.actions.updateSoapResponse(id, 'scripture', 'Psalm 23:1');
    await settle(b, a);
    for (const { entry } of [a, b]) {
      expect(entry?.questionResponses?.map((qr) => qr.response).sort()).toEqual(['Call home.', 'The quiet.']);
      expect(entry?.prayerRequests?.map((prayer) => prayer.text).sort()).toEqual(['For my sister', 'For patience']);
      expect(entry?.soapResponses).toMatchObject({ scripture: 'Psalm 23:1', prayer: 'Stay near.' });
    }
  });

  it('keeps both edits of a page dated ahead, which get the same clock', async () => {
    const a = new Phone('a');
    const b = new Phone('b');
    pass(10 * 60_000);
    a.write(() => 'Shared.');
    pass(-10 * 60_000);
    await settle(a, b);
    const step = jest.spyOn(Math, 'random').mockReturnValue(0);
    a.write((text) => `${text}\nFrom A.`);
    b.write((text) => `${text}\nFrom B.`);
    step.mockRestore();
    expect(a.entry?.updatedAt).toBe(b.entry?.updatedAt);
    await settle(a, b);
    for (const phone of [a, b]) expect(phone.entry?.content.split('\n').sort()).toEqual(['From A.', 'From B.', 'Shared.']);
  });

  it('does not bring back words deleted after a push whose answer was lost', async () => {
    const a = new Phone('a');
    a.write(() => 'A sentence to keep.\nA sentence to regret.');
    mockNetwork = (url) => (url.endsWith('/push') ? 'answer-lost' : 'ok');
    await a.sync();
    a.write(() => 'A sentence to keep.');
    await settle(a);
    expect(a.entry?.content).toBe('A sentence to keep.');
    expect([...mockServer.rows.values()].find((row) => row.table === 'journal_entries')?.data.content).toBe('A sentence to keep.');
  });

  it('keeps both texts of a note written on two phones', async () => {
    const a = new Phone('a');
    const b = new Phone('b');
    const id = a.actions.addNote({
      title: 'Synthetic note', content: '<p>Shared.</p>', category: 'general', tags: [], isFavorite: false, scriptureRefs: [],
    });
    await settle(a, b);
    a.actions.updateNote(id, { content: '<p>Rewritten at home.</p>' });
    pass(5_000);
    b.actions.updateNote(id, { content: '<p>Rewritten on the train.</p>' });
    await settle(b, a);
    for (const phone of [a, b]) {
      expect(phone.actions.notes.map((note) => note.content).sort())
        .toEqual(['<p>Rewritten at home.</p>', '<p>Rewritten on the train.</p>']);
    }
  });

  it('keeps both texts of a note for a reader without any series', async () => {
    const phones = [new Phone('a'), new Phone('b')];
    for (const phone of phones) phone.use(({ store }) => store.useUnfoldStore.setState({ devotionals: [] }));
    const [a, b] = phones;
    const id = a.actions.addNote({
      title: 'Synthetic note', content: '<p>Shared.</p>', category: 'general', tags: [], isFavorite: false, scriptureRefs: [],
    });
    await settle(a, b);
    a.actions.updateNote(id, { content: '<p>Rewritten at home.</p>' });
    pass(5_000);
    b.actions.updateNote(id, { content: '<p>Rewritten on the train.</p>' });
    await settle(b, a);
    for (const phone of phones) expect(phone.actions.notes).toHaveLength(2);
  });

  it('keeps both pages when one was offline for days and its first look fails', async () => {
    const a = new Phone('a');
    const b = new Phone('b');
    a.write(() => 'Shared.');
    await settle(a, b);
    mockNetwork = () => 'down';
    a.write((text) => `${text}\nFrom A.`);
    await a.sync();
    mockNetwork = () => 'ok';
    b.write((text) => `${text}\nFrom B.`);
    await b.sync();
    pass(3 * 24 * 60 * 60 * 1000);
    a.write((text) => `${text}\nMore.`);
    mockNetwork = (url) => (url.endsWith('/pull') ? 'down' : 'ok');
    await a.sync();
    await settle(a, b);
    for (const phone of [a, b]) {
      expect(phone.entry?.content.split('\n').sort()).toEqual(['From A.', 'From B.', 'More.', 'Shared.']);
    }
  });

  it('keeps a deleted note\'s words where the phone deleting it never saw them, and restores a note dated ahead', async () => {
    const a = new Phone('a');
    const b = new Phone('b');
    const id = a.actions.addNote({
      title: 'Synthetic note', content: '<p>Shared.</p>', category: 'general', tags: [], isFavorite: false, scriptureRefs: [],
    });
    await settle(a, b);
    // A's clock runs ahead, so its row is dated past B's.
    pass(60_000);
    a.actions.updateNote(id, { content: '<p>Shared, and more.</p>' });
    await a.sync();
    pass(-50_000);
    b.actions.deleteNote(id);
    pass(120_000);
    b.actions.deleteNote(id);
    await settle(b, a);
    const everywhere = [a, b].flatMap((phone) => [...phone.actions.notes, ...phone.actions.deletedNotes.map(({ note }) => note)]);
    expect(everywhere.map((note) => note.content)).toContain('<p>Shared, and more.</p>');
  });

  it('keeps a restored note that was dated ahead of this phone', async () => {
    const a = new Phone('a');
    pass(3_600_000);
    const id = a.actions.addNote({
      title: 'Synthetic note', content: '<p>Kept.</p>', category: 'general', tags: [], isFavorite: false, scriptureRefs: [],
    });
    await settle(a);
    pass(-3_600_000);
    a.actions.deleteNote(id);
    await settle(a);
    a.actions.restoreNote(id);
    await settle(a);
    expect(a.actions.notes).toHaveLength(1);
  });

  const sharedNote = async () => {
    const a = new Phone('a');
    const b = new Phone('b');
    const id = a.actions.addNote({
      title: 'Synthetic note', content: '<p>Shared.</p>', category: 'general', tags: [], isFavorite: false, scriptureRefs: [],
    });
    await settle(a, b);
    pass(5_000);
    b.actions.updateNote(id, { content: '<p>Shared, and more.</p>' });
    await b.sync();
    pass(5_000);
    return { a, b, id };
  };

  it('merges what another phone wrote when a deletion here is taken back', async () => {
    const { a, b, id } = await sharedNote();
    a.actions.deleteNote(id);
    pass(1_000);
    a.actions.restoreNote(id);
    await settle(a, b);
    for (const phone of [a, b]) expect(phone.actions.notes.map((note) => note.content)).toEqual(['<p>Shared, and more.</p>']);
  });

  it('gives back words parked by a deletion that was then taken back elsewhere', async () => {
    const { a, b, id } = await sharedNote();
    a.actions.deleteNote(id);
    await a.sync();
    await b.sync();
    pass(1_000);
    a.actions.restoreNote(id);
    await settle(a, b);
    const parked = b.actions.deletedNotes.map(({ note }) => note);
    for (const note of parked) b.actions.restoreNote(note.id);
    expect(b.actions.notes.map((note) => note.content)).toContain('<p>Shared, and more.</p>');
    await settle(a, b);
    expect(a.actions.notes.map((note) => note.content)).toContain('<p>Shared, and more.</p>');
  });

  it('keeps unsent words when a note is deleted before they were sent, then restored', async () => {
    const { a, b, id } = await sharedNote();
    a.actions.updateNote(id, { content: '<p>Shared.</p><p>Apples from A.</p>' });
    pass(1_000);
    a.actions.deleteNote(id);
    await a.sync();
    await b.sync();
    b.actions.restoreNote(b.actions.deletedNotes[0].note.id);
    pass(1_000);
    b.actions.updateNote(b.actions.notes[0].id, { content: '<p>Shared, and more.</p><p>Bread from B.</p>' });
    await b.sync();
    pass(1_000);
    a.actions.restoreNote(id);
    await settle(a, b);
    for (const phone of [a, b]) {
      const words = phone.actions.notes.map((note) => note.content).join();
      expect(words).toContain('Apples from A.');
      expect(words).toContain('Bread from B.');
    }
  });

  it('keeps parked words that were never sent when the note is restored on both phones', async () => {
    const { a, b, id } = await sharedNote();
    await settle(a, b);
    pass(1_000);
    b.actions.updateNote(id, { content: '<p>Shared, and more, unsent.</p>' });
    pass(1_000);
    a.actions.deleteNote(id);
    await a.sync();
    await b.sync();
    pass(1_000);
    a.actions.restoreNote(id);
    await a.sync();
    for (const { note } of b.actions.deletedNotes) b.actions.restoreNote(note.id);
    await settle(a, b);
    for (const phone of [a, b]) {
      const words = [...phone.actions.notes, ...phone.actions.deletedNotes.map(({ note }) => note)].map((note) => note.content).join();
      expect(words).toContain('Shared, and more, unsent.');
    }
  });

  it.each(['restored', 'undone', 'deleted twice'])('knows its own late push after a note is %s', async (way) => {
    const a = new Phone('a');
    const id = a.actions.addNote({
      title: 'Synthetic note', content: '<p>Keep this.</p><p>Regret this.</p>', category: 'general', tags: [], isFavorite: false, scriptureRefs: [],
    });
    mockNetwork = (url) => (url.endsWith('/push') ? 'answer-lost' : 'down');
    await a.sync();
    pass(1_000);
    a.actions.updateNote(id, { content: '<p>Keep this.</p>' });
    pass(1_000);
    const [note] = a.actions.notes;
    a.actions.deleteNote(id);
    if (way === 'undone') {
      a.use(({ store, undo }) => store.useUnfoldStore.setState((state) => undo.undoJournalDeletions(state, [{ type: 'note', note }])));
    } else a.actions.restoreNote(id);
    if (way === 'deleted twice') {
      a.actions.deleteNote(id);
      a.actions.restoreNote(id);
    }
    await settle(a);
    expect(a.actions.notes.map(({ content }) => content)).toEqual(['<p>Keep this.</p>']);
  });

  it('keeps unsent words when the app dies right after a note is deleted', async () => {
    const { a, b, id } = await sharedNote();
    a.actions.updateNote(id, { content: '<p>Shared.</p><p>Apples from A.</p>' });
    a.use(({ store }) => store.flushUnfoldStorePersist());
    pass(1_000);
    a.actions.deleteNote(id);
    a.crash();
    expect(a.actions.notes).toEqual([]);
    await a.sync();
    await b.sync();
    b.actions.restoreNote(id);
    b.actions.updateNote(b.actions.notes[0].id, { content: '<p>Shared, and more.</p><p>Bread from B.</p>' });
    await b.sync();
    pass(1_000);
    a.actions.restoreNote(id);
    await settle(a, b);
    for (const phone of [a, b]) {
      const words = phone.actions.notes.map((note) => note.content).join();
      expect(words).toContain('Apples from A.');
      expect(words).toContain('Bread from B.');
    }
  });

  it.each(['a crash', 'an undo'])('restores a deleted note once, also with %s after it', async (event) => {
    const { a, id } = await sharedNote();
    const [note] = a.actions.notes;
    a.actions.deleteNote(id);
    await a.sync();
    a.actions.restoreNote(id);
    if (event === 'a crash') {
      a.crash();
      if (a.actions.deletedNotes.some(({ note: deleted }) => deleted.id === id)) a.actions.restoreNote(id);
    } else {
      a.use(({ store, undo }) => store.useUnfoldStore.setState((state) => undo.undoJournalDeletions(state, [{ type: 'note', note }])));
    }
    await settle(a);
    expect(a.actions.notes).toHaveLength(1);
  });

  it('finishes a deletion the app died on, but not over a newer version from another phone', async () => {
    const { a, b, id } = await sharedNote();
    await settle(a, b);
    pass(1_000);
    const disk = new Map(mockDisks.a);
    a.actions.deleteNote(id);
    disk.set('unfold-sync-outbox-v1', mockDisks.a.get('unfold-sync-outbox-v1') ?? '');
    mockDisks.a = new Map(disk);
    a.crash();
    expect(a.actions.notes).toEqual([]);
    expect(a.actions.deletedNotes).toHaveLength(1);

    mockDisks.a = disk;
    a.crash();
    a.use(({ store }) => store.useUnfoldStore.setState((state) => ({
      notes: state.deletedNotes.map(({ note }) => ({ ...note, content: '<p>Newer from B.</p>', updatedAt: '2027-01-01T00:00:00.000Z' })),
      deletedNotes: [],
    })));
    a.use(({ store }) => store.flushUnfoldStorePersist());
    a.crash();
    expect(a.actions.notes).toMatchObject([{ content: '<p>Newer from B.</p>' }]);
  });

  it('keeps a change queued by a version that remembered no starting point', async () => {
    const { a, b, id } = await sharedNote();
    await settle(a, b);
    pass(1_000);
    a.actions.updateNote(id, { content: '<p>Shared, and more.</p><p>Apples from A.</p>' });
    mockDisks.a.delete('writing-sync-bases-v1');
    pass(1_000);
    b.actions.updateNote(id, { content: '<p>Shared, and more.</p><p>Bread from B.</p>' });
    await b.sync();
    pass(1_000);
    a.actions.deleteNote(id);
    a.actions.restoreNote(id);
    await settle(a, b);
    const words = a.actions.notes.map((note) => note.content).join();
    expect(words).toContain('Apples from A.');
    expect(words).toContain('Bread from B.');
  });

  it('brings a blank note back, and leaves a note deleted after its folder recoverable', () => {
    const a = new Phone('a');
    const blank = { title: '', content: '', category: 'general' as const, tags: [], isFavorite: false, scriptureRefs: [] };
    const undo = (action: import('../journal-undo').JournalUndoAction) => a.use(({ store, undo: journalUndo }) => (
      store.useUnfoldStore.setState((state) => journalUndo.undoJournalDeletions(state, [action]))
    ));
    a.actions.addNote(blank);
    const [note] = a.actions.notes;
    a.actions.deleteNote(note.id);
    undo({ type: 'note', note });
    expect(a.actions.notes).toHaveLength(1);

    const id = a.actions.addNote({ ...blank, content: '<p>In a folder.</p>' });
    a.actions.deleteNote(id);
    undo({ type: 'folder', folder: FOLDER, folders: [FOLDER], affectedNoteIds: [id], noteFolderIds: { [id]: FOLDER.id } } as never);
    expect(a.actions.deletedNotes.map((entry) => entry.note.id)).toEqual([id]);
  });

  it('sends writing as soon as the connection is back', async () => {
    const a = new Phone('a');
    a.write(() => 'Written offline.');
    mockNetwork = () => 'down';
    await a.use(({ outbox }) => outbox.drainSyncOutbox());
    mockNetwork = () => 'ok';
    pass(2_000);
    await a.use(({ outbox }) => outbox.drainSyncOutbox());
    expect([...mockServer.rows.values()].map((row) => row.data.content)).toContain('Written offline.');
  });

  it('parks a note with unsent words in Recently Deleted when another phone deleted it', async () => {
    const a = new Phone('a');
    const b = new Phone('b');
    const id = a.actions.addNote({
      title: 'Synthetic note', content: '<p>Shared.</p>', category: 'general', tags: [], isFavorite: false, scriptureRefs: [],
    });
    await settle(a, b);
    a.actions.updateNote(id, { content: '<p>Shared, and more.</p>' });
    pass(5_000);
    b.actions.deleteNote(id);
    await settle(b, a);
    expect(a.actions.notes).toEqual([]);
    expect(a.actions.deletedNotes.map(({ note }) => note.content)).toEqual(['<p>Shared, and more.</p>']);
  });
});

describe('writing through a bad week', () => {
  /**
   * Random writing on two phones, also while a request is out, with dropped
   * requests, lost answers and crashes. Lines are only ever added, so in the end each one written must be
   * on both phones and on the server, once.
   */
  it.each(Array.from({ length: 12 }, (_, seed) => seed + 1))('loses and repeats no line, seed %i', async (seed) => {
    let state = seed * 7919;
    const random = (limit: number) => {
      state = (state * 1103515245 + 12345) % 2147483648;
      return Math.floor((state / 2147483648) * limit);
    };
    const phones = [new Phone('a'), new Phone('b')];
    const written: string[] = [];
    const writeLine = (phone: Phone) => {
      const line = `Line ${written.length} on ${phone.name}.`;
      written.push(line);
      phone.write((text) => {
        const lines = text ? text.split('\n') : [];
        lines.splice(random(lines.length + 1), 0, line);
        return lines.join('\n');
      });
    };
    for (let step = 0; step < 60; step += 1) {
      const phone = phones[random(2)];
      pass(1 + random(90_000));
      const action = random(10);
      if (action < 5) writeLine(phone);
      else if (action < 7) phone.crash();
      else {
        mockWhileWaiting = () => { if (random(3) === 0) writeLine(phone); };
        mockNetwork = () => (['ok', 'ok', 'down', 'answer-lost'] as const)[random(4)];
        await phone.sync();
      }
    }
    await settle(...phones);
    for (const phone of phones) {
      expect(phone.entry?.content.split('\n').filter(Boolean).sort()).toEqual([...written].sort());
    }
  });

  /** The same for one note, also deleted and restored. Restore can leave more than one copy, but no line may be gone. */
  it.each(Array.from({ length: 12 }, (_, seed) => seed + 1))('loses no line of a note deleted and restored, seed %i', async (seed) => {
    let state = seed * 104729;
    const random = (limit: number) => {
      state = (state * 1103515245 + 12345) % 2147483648;
      return Math.floor((state / 2147483648) * limit);
    };
    const phones = [new Phone('a'), new Phone('b')];
    phones[0].actions.addNote({
      title: 'Synthetic note', content: '<p>Line first.</p>', category: 'general', tags: [], isFavorite: false, scriptureRefs: [],
    });
    await settle(...phones);
    const written = ['Line first.'];
    for (let step = 0; step < 60; step += 1) {
      const phone = phones[random(2)];
      pass(1 + random(90_000));
      const { notes, deletedNotes } = phone.actions;
      const action = random(12);
      if (action < 4 && notes.length > 0) {
        const note = notes[random(notes.length)];
        const line = `Line ${written.length} on ${phone.name}.`;
        written.push(line);
        phone.actions.updateNote(note.id, { content: `${note.content}<p>${line}</p>` });
      } else if (action === 4 && notes.length > 0) phone.actions.deleteNote(notes[random(notes.length)].id);
      else if (action < 7 && deletedNotes.length > 0) phone.actions.restoreNote(deletedNotes[random(deletedNotes.length)].note.id);
      else if (action === 7) {
        if (random(2)) phone.use(({ store }) => store.flushUnfoldStorePersist());
        phone.crash();
      } else {
        mockNetwork = () => (['ok', 'ok', 'down', 'answer-lost'] as const)[random(4)];
        await phone.sync();
      }
    }
    await settle(...phones);
    const kept = phones.flatMap(({ actions }) => [...actions.notes, ...actions.deletedNotes.map(({ note }) => note)])
      .map((note) => note.content).join();
    expect(written.filter((line) => !kept.includes(line))).toEqual([]);
  });
});

describe('writing on three phones whose clocks disagree', () => {
  /** Does something on a phone whose clock is `ms` off. */
  const at = async (ms: number, work: () => unknown) => {
    pass(ms);
    try { await work(); } finally { pass(-ms); }
  };
  const threePhones = () => ['a', 'b', 'c'].map((name) => new Phone(name));
  const addSharedNote = (phone: Phone) => phone.actions.addNote({
    title: 'Synthetic note', content: '<p>Line first.</p>', category: 'general', tags: [], isFavorite: false, scriptureRefs: [],
  });
  const wordsIn = (phone: Phone) => [...phone.actions.notes, ...phone.actions.deletedNotes.map(({ note }) => note)]
    .map((note) => note.content).join();

  it('does not take another phone\'s page for its own when both answered the same row dated ahead', async () => {
    const [a, b, ahead] = threePhones();
    await at(10 * 60_000, () => ahead.write(() => 'Shared.'));
    await settle(ahead, a, b);
    a.write((text) => `${text}\nFrom A.`);
    b.write((text) => `${text}\nFrom B.`);
    // B's push leaves and never arrives, so B counts its clock as one it sent.
    mockNetwork = (url) => (url.endsWith('/push') ? 'down' : 'ok');
    await b.sync();
    mockNetwork = () => 'ok';
    await a.sync();
    await settle(b, a, ahead);
    for (const phone of [a, b, ahead]) {
      expect(phone.entry?.content.split('\n').sort()).toEqual(['From A.', 'From B.', 'Shared.']);
    }
  });

  it('keeps words a deleting phone never saw when a third phone brings the note back', async () => {
    const [a, b, c] = threePhones();
    const id = addSharedNote(a);
    await settle(a, b, c);
    a.actions.updateNote(id, { content: '<p>Line first.</p><p>From A.</p>' });
    await a.sync();
    pass(1_000);
    b.actions.deleteNote(id);
    pass(1_000);
    c.actions.updateNote(id, { content: '<p>Line first.</p><p>From C.</p>' });
    await b.sync();
    expect(b.actions.notes).toEqual([]);
    expect(wordsIn(b)).toContain('From A.');
    await b.sync();
    expect(b.actions.deletedNotes).toHaveLength(2);
    await settle(c, a, b);
    expect(a.actions.notes.map((note) => note.content)).toEqual(['<p>Line first.</p><p>From C.</p>']);
  });

  it('puts nothing new in Recently Deleted when a note is deleted as the server holds it', async () => {
    const [a, b] = threePhones();
    const id = addSharedNote(a);
    await settle(a, b);
    b.actions.updateNote(id, { content: '<p>Line.</p>' });
    mockNetwork = (url) => (url.endsWith('/push') ? 'answer-lost' : 'ok');
    await b.sync();
    b.actions.deleteNote(id);
    await settle(b, a);
    for (const phone of [a, b]) expect(phone.actions.deletedNotes).toHaveLength(1);
  });

  it.each(['restored', 'undone'])('leaves another phone\'s words live when a delete that met them is %s', async (way) => {
    const [a, b] = threePhones();
    const id = addSharedNote(a);
    await settle(a, b);
    const [note] = b.actions.notes;
    a.actions.updateNote(id, { content: '<p>Line first.</p><p>From A.</p>' });
    await a.sync();
    pass(1_000);
    b.actions.deleteNote(id);
    // A pull alone, as at launch: the delete is still queued.
    await b.use(({ pull }) => pull.triggerUserDataPull('test'));
    if (way === 'restored') b.actions.restoreNote(id);
    else b.use(({ store, undo }) => store.useUnfoldStore.setState((state) => undo.undoJournalDeletions(state, [{ type: 'note', note }])));
    await settle(b, a);
    for (const phone of [a, b]) {
      expect(phone.actions.notes.map(({ content }) => content)).toEqual(['<p>Line first.</p>']);
      expect(wordsIn(phone)).toContain('From A.');
    }
  });

  it.each([
    ['only marks it a favorite', { isFavorite: true }],
    ['clears it', { title: '', content: '<p></p>' }],
  ])('adds nothing to Recently Deleted when another phone %s before the delete', async (_, change) => {
    const [a, b] = threePhones();
    const id = addSharedNote(a);
    await settle(a, b);
    a.actions.updateNote(id, change);
    await a.sync();
    pass(1_000);
    b.actions.deleteNote(id);
    await settle(b);
    expect(b.actions.deletedNotes.map(({ note }) => note.content)).toEqual(['<p>Line first.</p>']);
  });

  it('adds no blank note to Recently Deleted when it was cleared on both phones', async () => {
    const [a, b] = threePhones();
    const id = addSharedNote(a);
    await settle(a, b);
    a.actions.updateNote(id, { title: '', content: '' });
    await a.sync();
    pass(1_000);
    b.actions.updateNote(id, { title: '', content: '<p></p>' });
    b.actions.deleteNote(id);
    await settle(b);
    expect(b.actions.deletedNotes).toEqual([]);
  });

  it('does not keep an unseen copy again once it was restored', async () => {
    const [a, b] = threePhones();
    const id = addSharedNote(a);
    await settle(a, b);
    a.actions.updateNote(id, { content: '<p>Line first.</p><p>From A.</p>' });
    await a.sync();
    pass(1_000);
    b.actions.deleteNote(id);
    await b.use(({ pull }) => pull.triggerUserDataPull('test'));
    b.actions.restoreNote(b.actions.deletedNotes.find(({ note }) => note.id !== id)!.note.id);
    await b.use(({ pull }) => pull.pullAllUserData({ full: true }));
    expect(b.actions.notes).toHaveLength(1);
    expect(b.actions.deletedNotes.map(({ note }) => note.content)).toEqual(['<p>Line first.</p>']);
  });

  it('keeps only the latest unseen copy while a delete cannot go out', async () => {
    const [a, b] = threePhones();
    const id = addSharedNote(a);
    await settle(a, b);
    await at(5 * 60_000, () => b.actions.deleteNote(id));
    mockNetwork = (url) => (mockDevice === 'b' && url.endsWith('/push') ? 'down' : 'ok');
    for (const line of ['One.', 'Two.', 'Three.']) {
      a.actions.updateNote(id, { content: `${a.actions.notes[0].content}<p>${line}</p>` });
      await a.sync();
      await b.sync();
    }
    expect(b.actions.deletedNotes.map(({ note }) => note.content))
      .toEqual(['<p>Line first.</p>', '<p>Line first.</p><p>One.</p><p>Two.</p><p>Three.</p>']);
  });

  /**
   * Pages, notes, drafts, folders, deletes, crashes and a bad network, with
   * clocks up to six minutes off. The first six lost words before a
   * clock past another differed on each phone and a delete looked first.
   */
  it.each([1021, 101014, 101030, 101039, 201040, 201055, 1, 2, 3, 4, 5, 6])('loses no line, seed %i', async (seed) => {
    let state = (seed * 7919) % 2147483648;
    const random = (limit: number) => {
      state = (state * 1103515245 + 12345) % 2147483648;
      return Math.floor((state / 2147483648) * limit);
    };
    // The steps past a clock repeat with the seed too.
    let draw = seed;
    jest.spyOn(Math, 'random').mockImplementation(() => {
      draw = (draw * 48271) % 2147483647;
      return draw / 2147483647;
    });
    const phones = threePhones();
    const offsets = phones.map(() => (random(7) - 3) * 120_000);
    const onPage: string[] = [];
    const inNotes = ['Line first.'];
    const newLine = (lines: string[], kind: string, phone: Phone) => {
      const line = `${kind} ${lines.length} on ${phone.name}.`;
      lines.push(line);
      return line;
    };
    addSharedNote(phones[0]);
    await settle(...phones);
    for (let step = 0; step < 70; step += 1) {
      const index = random(3);
      const phone = phones[index];
      pass(1 + random(90_000));
      const action = random(16);
      await at(offsets[index], async () => {
        const { notes, deletedNotes, folders } = phone.actions;
        if (action < 3) {
          const line = newLine(onPage, 'Page', phone);
          phone.write((text) => {
            const lines = text ? text.split('\n') : [];
            lines.splice(random(lines.length + 1), 0, line);
            return lines.join('\n');
          });
        } else if (action === 3) {
          const line = newLine(onPage, 'Page draft', phone);
          const base = phone.entry?.content ?? '';
          phone.use(({ drafts }) => drafts.keepJournalDraft({
            devotionalId: SERIES, dayNumber: DAY, field: 'content', base, text: base ? `${base}\n${line}` : line,
          }));
          phone.crash();
        } else if (action < 6 && notes.length > 0) {
          const note = notes[random(notes.length)];
          phone.actions.updateNote(note.id, { content: `${note.content}<p>${newLine(inNotes, 'Note', phone)}</p>` });
        } else if (action === 6 && notes.length > 0) {
          const { id, title, content } = notes[random(notes.length)];
          const typed = `${content}<p>${newLine(inNotes, 'Note draft', phone)}</p>`;
          phone.use(({ drafts }) => drafts.keepNoteDraft({
            id, title, content: typed, baseTitle: title, base: content, typedAt: new Date().toISOString(),
          }));
          phone.crash();
        } else if (action === 7 && notes.length > 0) phone.actions.deleteNote(notes[random(notes.length)].id);
        else if (action === 8 && deletedNotes.length > 0) phone.actions.restoreNote(deletedNotes[random(deletedNotes.length)].note.id);
        else if (action === 9) {
          if (folders.length === 0 || random(2)) {
            const folder = phone.actions.addFolder(`Folder ${step}`);
            if (notes.length > 0) phone.actions.moveNoteToFolder(notes[0].id, folder);
          } else phone.actions.deleteFolder(folders[random(folders.length)].id, false);
        } else if (action === 10) {
          if (random(2)) phone.use(({ store }) => store.flushUnfoldStorePersist());
          phone.crash();
        } else {
          mockNetwork = () => (['ok', 'ok', 'down', 'answer-lost'] as const)[random(4)];
          await phone.sync();
        }
      });
    }
    mockNetwork = () => 'ok';
    for (let round = 0; round < 4; round += 1) {
      for (const [index, phone] of phones.entries()) await at(offsets[index], () => phone.sync());
    }
    for (const phone of phones) {
      expect(phone.entry?.content.split('\n').filter(Boolean).sort()).toEqual([...onPage].sort());
    }
    const kept = phones.map(wordsIn).join();
    expect(inNotes.filter((line) => !kept.includes(line))).toEqual([]);
  });
});

describe('the pages of a series that is deleted', () => {
  const kept = (phone: Phone) => phone.actions.deletedNotes.map(({ note }) => note.content).join('\n');

  it('waits in Recently Deleted on both phones, with everything written in it, and comes back as a note on both', async () => {
    const a = new Phone('a');
    const b = new Phone('b');
    a.write(() => 'Line one.\n\nLine <3 & four.');
    const { id } = a.entry!;
    a.actions.updateQuestionResponse(id, 'What stayed with you?', 'The quiet.');
    a.actions.updateSoapResponse(id, 'prayer', 'Stay near.');
    a.actions.addPrayerRequest(id, 'For my sister');
    await settle(a, b);
    a.actions.removeDevotional(SERIES);
    await settle(a, b);
    for (const phone of [a, b]) {
      expect(phone.actions.journalEntries).toEqual([]);
      expect(phone.actions.deletedNotes).toHaveLength(1);
      expect(kept(phone)).toBe([
        '<p><em>Day 3 · Synthetic series</em></p>',
        '<p>Line one.</p><p><br></p><p>Line &lt;3 &amp; four.</p>',
        '<p><strong>What stayed with you?</strong></p><p>The quiet.</p>',
        '<p><strong>Prayer</strong></p><p>Stay near.</p>',
        '<p><strong>Prayers</strong></p><p>For my sister</p>',
      ].join(''));
    }
    a.actions.restoreNote(a.actions.deletedNotes[0].note.id);
    await settle(a, b);
    for (const phone of [a, b]) expect(phone.actions.notes.map((note) => note.title)).toEqual(['Day 3']);
    expect(a.actions.deletedNotes).toEqual([]);
    expect(a.actions.devotionals).toEqual([]);
  });

  it('keeps words the deleting phone never saw', async () => {
    const a = new Phone('a');
    const b = new Phone('b');
    a.write(() => 'Shared.');
    await settle(a, b);
    mockNetwork = () => 'down';
    b.write((text) => `${text}\nFrom B.`);
    await b.sync();
    mockNetwork = () => 'ok';
    pass(5_000);
    a.actions.removeDevotional(SERIES);
    await settle(a, b);
    expect(kept(a)).toContain('Shared.');
    expect(kept(b)).toContain('From B.');
  });

  it('keeps a sentence that was being typed when the other phone\'s delete arrived', async () => {
    const a = new Phone('a');
    const b = new Phone('b');
    a.write(() => 'Shared.');
    await settle(a, b);
    b.use(({ drafts }) => {
      drafts.keepJournalDraft({ devotionalId: SERIES, dayNumber: DAY, field: 'content', base: 'Shared.', text: 'Shared. Typing on B' });
      drafts.keepJournalDraft({ devotionalId: SERIES, dayNumber: 5, field: 'content', base: '', text: 'A new day' });
    });
    a.actions.removeDevotional(SERIES);
    await settle(a, b);
    // The open page still has its words. When the app stops instead, the next launch keeps them.
    expect(b.actions.deletedNotes).toHaveLength(1);
    b.use(({ store }) => store.flushUnfoldStorePersist());
    b.crash();
    expect(kept(b)).toContain('Shared. Typing on B');
    expect(kept(b)).toContain('A new day');
    const parked = b.actions.deletedNotes.length;
    b.crash();
    await settle(a, b);
    expect(b.actions.deletedNotes).toHaveLength(parked);
    expect(b.actions.journalEntries).toEqual([]);
  });

  it('parks a page although an old copy of its day is still on the server', async () => {
    const a = new Phone('a');
    const b = new Phone('b');
    a.write(() => 'Newer words.');
    await settle(a, b);
    mockServer.rows.set('journal_entries:legacy', {
      table: 'journal_entries', id: 'legacy', deleted: false, clientUpdatedAt: '2026-01-02T00:00:00.000Z',
      data: { devotionalId: SERIES, dayNumber: DAY, content: 'Old words.' }, updatedAt: serverNow(),
    });
    a.actions.removeDevotional(SERIES);
    await settle(a, b);
    expect(kept(b)).toContain('Newer words.');
  });

  it.each(['before', 'after'])('keeps a day the deleting phone never saw where it was written, synced %s the delete, and leaves no page without a series', async (when) => {
    const a = new Phone('a');
    const b = new Phone('b');
    a.write(() => 'Day three.');
    await settle(a, b);
    b.actions.addJournalEntry({ devotionalId: SERIES, dayNumber: 5, content: 'Offline day five.' });
    if (when === 'before') await b.sync();
    a.actions.removeDevotional(SERIES);
    await settle(a, b);
    await settle(a, b);
    for (const phone of [a, b]) {
      expect(phone.actions.journalEntries).toEqual([]);
      expect(kept(phone)).toContain('Day three.');
    }
    expect(b.actions.deletedNotes).toHaveLength(2);
    expect(kept(b)).toContain('Offline day five.');
    // A phone that never held the page has nothing to park.
    expect(kept(a).includes('Offline day five.')).toBe(when === 'before');
  });

  it('leaves a page typed after the delete alone, and keeps the words it replaces', async () => {
    const a = new Phone('a');
    const b = new Phone('b');
    a.write(() => 'From before.');
    await settle(a, b);
    a.actions.removeDevotional(SERIES);
    pass(60_000);
    a.write(() => 'Typed after.');
    await settle(a, b);
    for (const phone of [a, b]) {
      expect(phone.actions.journalEntries.map((entry) => entry.content)).toEqual(['Typed after.']);
      expect(phone.actions.deletedNotes).toHaveLength(1);
      expect(kept(phone)).toContain('From before.');
    }
  });

  it('leaves such a page alone on a third phone that hears of both at once', async () => {
    const [a, b, c] = [new Phone('a'), new Phone('b'), new Phone('c')];
    a.write(() => 'From before.');
    await settle(a, b, c);
    a.actions.removeDevotional(SERIES);
    await settle(a, b);
    pass(60_000);
    b.write(() => 'Typed on.');
    await settle(b, a, c);
    for (const phone of [a, b, c]) expect(phone.actions.journalEntries.map((entry) => entry.content)).toEqual(['Typed on.']);
    expect(kept(c)).toContain('From before.');
  });

  it('keeps a page that was only queued when the answer to a push brings the delete and the app stops', async () => {
    const a = new Phone('a');
    const b = new Phone('b');
    await settle(a, b);
    b.use(({ store }) => store.flushUnfoldStorePersist());
    b.write(() => 'Only queued.');
    pass(5_000);
    a.actions.removeDevotional(SERIES);
    await a.sync();
    const row = mockServer.rows.get(`devotionals:${SERIES}`)!;
    b.use(({ pull }) => pull.applyServerConflictRecords([{
      table: 'devotionals', id: SERIES, requestedId: SERIES, status: 'conflict', serverUpdatedAt: row.updatedAt,
      serverData: { ...row.data, id: SERIES, clientUpdatedAt: row.clientUpdatedAt, updatedAt: row.updatedAt, deletedAt: row.updatedAt },
    }] as never));
    b.crash();
    await settle(b, a);
    expect(b.actions.journalEntries).toEqual([]);
    expect(kept(b)).toContain('Only queued.');
  });

  it('keeps every word when one phone types after its delete and the other adds to the old page', async () => {
    const a = new Phone('a');
    const b = new Phone('b');
    b.write(() => 'Long page.');
    await b.sync();
    a.actions.removeDevotional(SERIES);
    pass(60_000);
    a.write(() => 'Typed after.');
    await a.sync();
    pass(5_000);
    b.write((text) => `${text}\nOne more line.`);
    await settle(b, a, b);
    // The last words were B's, on the old page, so the day waits in Recently Deleted.
    for (const phone of [a, b]) expect(phone.actions.journalEntries).toEqual([]);
    const all = kept(b);
    for (const line of ['Long page.', 'Typed after.', 'One more line.']) expect(all).toContain(line);
  });

  it.each(['pushed first', 'still queued when the pull answers'])('keeps words typed after its own delete, %s, when the other phone wrote on the old page meanwhile', async (order) => {
    const a = new Phone('a');
    const b = new Phone('b');
    a.write(() => 'Shared.');
    await settle(a, b);
    b.actions.removeDevotional(SERIES);
    pass(60_000);
    b.write(() => 'Typed after on B.');
    pass(5_000);
    a.write((text) => `${text}\nFrom A.`);
    await a.sync();
    // Coming back online starts a pull and a push together.
    if (order !== 'pushed first') await b.use(({ pull }) => pull.triggerUserDataPull('reconnect'));
    await settle(b, a, b);
    expect(a.actions.journalEntries.map((entry) => entry.content)).toEqual(b.actions.journalEntries.map((entry) => entry.content));
    for (const phone of [a, b]) {
      const all = [...phone.actions.journalEntries.map((entry) => entry.content), kept(phone)].join('\n');
      for (const line of ['Shared.', 'From A.', 'Typed after on B.']) expect(all).toContain(line);
    }
  });

  it.each(['pull first', 'push first'])('parks a page the other phone wrote on when the delete comes back online with a pull and a push together, %s', async (order) => {
    const a = new Phone('a');
    const b = new Phone('b');
    a.write(() => 'Shared.');
    await settle(a, b);
    b.actions.removeDevotional(SERIES);
    pass(5_000);
    a.write((text) => `${text}\nFrom A.`);
    await a.sync();
    await b.use(({ outbox, pull }) => {
      outbox.resetDrainStateForTesting();
      const starts = [() => pull.triggerUserDataPull('reconnect'), () => outbox.drainSyncOutbox()];
      return Promise.all((order === 'pull first' ? starts : starts.reverse()).map((start) => start()));
    });
    await settle(b, a, b);
    for (const phone of [a, b]) expect(phone.actions.journalEntries).toEqual([]);
    expect(kept(a)).toContain('From A.');
    expect(kept(b)).toContain('Shared.');
  });

  it('leaves no queued copy of a day behind', async () => {
    const a = new Phone('a');
    const b = new Phone('b');
    a.write(() => 'The day.');
    await settle(a, b);
    b.use(({ outbox }) => outbox.enqueueSyncChanges([{
      table: 'journal_entries', id: 'legacy', deleted: false, clientUpdatedAt: '2026-01-02T00:00:00.000Z',
      data: { devotionalId: SERIES, dayNumber: DAY, content: 'An old copy.', createdAt: '2026-01-02T00:00:00.000Z' },
    }] as never));
    a.actions.removeDevotional(SERIES);
    await a.sync();
    await b.use(({ pull }) => pull.triggerUserDataPull('test'));
    await settle(b, a);
    for (const phone of [a, b]) expect(phone.actions.journalEntries).toEqual([]);
    expect(kept(b)).toContain('An old copy.');
    expect(kept(b)).toContain('The day.');
    expect(b.actions.deletedNotes).toHaveLength(1);
  });

  it('is on disk before the app can stop, also when the last words were not', () => {
    const a = new Phone('a');
    a.write(() => 'Written just now.');
    a.use(({ store }) => store.flushUnfoldStorePersist());
    a.write((text) => `${text}\nAnd a line more.`);
    a.actions.removeDevotional(SERIES);
    a.crash();
    expect(a.actions.devotionals).toEqual([]);
    expect(kept(a)).toContain('<p>And a line more.</p>');
  });

  it('keeps words that were only a draft or only queued', () => {
    const a = new Phone('a');
    a.write(() => 'Queued only.');
    a.use(({ store }) => store.useUnfoldStore.setState({ journalEntries: [] }));
    a.use(({ drafts }) => drafts.keepJournalDraft({ devotionalId: SERIES, dayNumber: 5, field: 'content', base: '', text: 'Half a sent' }));
    a.actions.removeDevotional(SERIES);
    expect(kept(a)).toContain('Queued only.');
    expect(kept(a)).toContain('Half a sent');
  });

  it('adds nothing for blank pages or another series', () => {
    const a = new Phone('a');
    a.actions.addJournalEntry({ devotionalId: SERIES, dayNumber: DAY, content: ' \n' });
    a.actions.addJournalEntry({ devotionalId: 'other-series', dayNumber: 1, content: 'Stays.' });
    a.actions.removeDevotional(SERIES);
    expect(a.actions.deletedNotes).toEqual([]);
    expect(a.actions.journalEntries.map((entry) => entry.content)).toEqual(['Stays.']);
  });
});
