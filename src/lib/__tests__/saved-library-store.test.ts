/** The store on a disk that can say what it has: small saves in front, the whole library in the background. */
import type { AppStateStatus } from 'react-native';

const mockDisk = new Map<string, string>();
let mockDiskIsFull = false;
let mockRefusedKey = '';
jest.mock('../mmkv-storage', () => ({
  mmkvStorage: {
    getItem: (key: string) => mockDisk.get(key) ?? null,
    setItem: (key: string, value: string) => {
      if (mockDiskIsFull || key === mockRefusedKey) throw new Error('No space left');
      mockDisk.set(key, value);
    },
    removeItem: (key: string) => { mockDisk.delete(key); },
    contains: (key: string) => mockDisk.has(key),
  },
  getDeviceId: () => 'device',
  getSharedEncryptionKey: () => 'key',
  isRecoverySession: () => false,
}));
jest.mock('../api-config', () => ({ PRIMARY_BACKEND_URL: 'https://synthetic.invalid', getAuthHeaders: async () => ({}) }));
const mockPull = jest.fn();
jest.mock('../device-credential', () => ({
  authenticatedFetch: async () => ({ ok: true, json: async () => mockPull() as unknown }),
}));
jest.mock('../bug-logger', () => ({ logBugError: jest.fn(), logBugEvent: jest.fn() }));
jest.mock('../logger', () => ({ logger: { log: jest.fn(), warn: jest.fn(), error: jest.fn() } }));

const WHOLE = 'unfold-storage';
const CHANGES = 'unfold-storage-changes';
const POSITION = 'unfold-last-pulled-at';

function boot() {
  jest.resetModules();
  const listeners: ((status: AppStateStatus) => void)[] = [];
  const { AppState } = jest.requireActual('react-native') as typeof import('react-native');
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_event, listener) => {
    listeners.push(listener);
    return { remove: () => {} } as ReturnType<typeof AppState.addEventListener>;
  });
  const store = jest.requireActual('../store') as typeof import('../store');
  const sync = jest.requireActual('../full-sync-pull') as typeof import('../full-sync-pull');
  const { replaceSyncOutbox } = jest.requireActual('../sync-outbox') as typeof import('../sync-outbox');
  return { ...store, ...sync, replaceSyncOutbox, goTo: (status: AppStateStatus) => listeners.forEach((listener) => listener(status)) };
}
const titles = (text: string | undefined) => (
  (JSON.parse(text!) as { state: { notes: { title: string }[] } }).state.notes.map((note) => note.title)
);
const addNote = (app: ReturnType<typeof boot>, title: string) => app.useUnfoldStore.getState().addNote({
  title, content: '<p>Words</p>', category: 'general', tags: [], isFavorite: false, scriptureRefs: [],
});

/** A library large enough that one note is a small part of it. */
function begun() {
  const app = boot();
  for (let index = 0; index < 60; index += 1) addNote(app, `Note ${index} ${'x'.repeat(200)}`);
  app.goTo('background');
  return app;
}

describe('the library on disk', () => {
  beforeEach(() => {
    mockDisk.clear();
    mockPull.mockReset();
    mockDiskIsFull = false;
    mockRefusedKey = '';
  });

  it('keeps a note through a crash without writing the library again', () => {
    const app = begun();
    const whole = mockDisk.get(WHOLE);
    addNote(app, 'New');
    app.flushUnfoldStorePersist();
    expect(mockDisk.get(WHOLE) === whole).toBe(true);
    expect(mockDisk.get(CHANGES)!.length).toBeLessThan(whole!.length / 16);

    const again = boot();
    expect(again.useUnfoldStore.getState().notes).toHaveLength(61);
    expect(again.useUnfoldStore.getState().notes[0].title).toBe('New');
  });

  it('leaves the whole library for an older version once the app is in the background', () => {
    const app = begun();
    addNote(app, 'New');
    app.goTo('inactive');
    expect(mockDisk.has(CHANGES)).toBe(true);
    app.goTo('background');
    expect(titles(mockDisk.get(WHOLE))[0]).toBe('New');
    expect(mockDisk.has(CHANGES)).toBe(false);
  });

  it('has pulled rows in the whole library before the position moves past them', async () => {
    const app = begun();
    const at = '2099-01-01T00:00:00.000Z';
    mockPull.mockReturnValue({ timestamp: at, changes: { notes: [{
      id: 'pulled', updatedAt: at, deleted: false,
      data: { title: 'From another phone', content: '<p>Words</p>', category: 'general', createdAt: at, clientUpdatedAt: at },
    }] } });
    await app.pullAllUserData();
    expect(mockDisk.get(POSITION)).toBe(at);
    expect(titles(mockDisk.get(WHOLE))).toContain('From another phone');
  });

  it('does not move the position past pulled rows that a full disk refused, when they come again', async () => {
    const app = begun();
    const at = '2099-01-01T00:00:00.000Z';
    mockPull.mockReturnValue({ timestamp: at, changes: { notes: [{
      id: 'pulled', updatedAt: at, deleted: false,
      data: { title: 'From another phone', content: '<p>Words</p>', category: 'general', createdAt: at, clientUpdatedAt: at },
    }] } });
    mockDiskIsFull = true;
    await expect(app.pullAllUserData()).rejects.toThrow('No space left');
    mockDiskIsFull = false;
    expect(mockDisk.has(POSITION)).toBe(false);
    // The rows are in memory now, so this pull changes nothing.
    await app.pullAllUserData();
    expect(mockDisk.get(POSITION)).toBe(at);
    expect(boot().useUnfoldStore.getState().notes.map(({ title }) => title)).toContain('From another phone');
  });

  it('lets the rest of the app hear that it was left while the disk is full, and saves the words later', () => {
    const app = begun();
    addNote(app, 'Written on a full disk');
    mockDiskIsFull = true;
    expect(() => app.goTo('inactive')).not.toThrow();
    expect(() => app.goTo('background')).not.toThrow();
    mockDiskIsFull = false;
    app.goTo('inactive');
    expect(boot().useUnfoldStore.getState().notes.map(({ title }) => title)).toContain('Written on a full disk');
  });

  it('still saves a sentence when the disk has no room for the whole library', () => {
    const app = begun();
    addNote(app, 'One');
    app.goTo('inactive');
    mockRefusedKey = WHOLE;
    app.goTo('background');
    addNote(app, 'Two');
    app.goTo('inactive');
    expect(titles(mockDisk.get(WHOLE))).not.toContain('One');
    expect(mockDisk.get(CHANGES)).toContain('Two');
  });

  it('lets a screen save as the app is left on a full disk without a throw', () => {
    const app = begun();
    addNote(app, 'Kept');
    mockDiskIsFull = true;
    expect(app.flushUnfoldStoreOnLeaving).not.toThrow();
    expect(() => app.flushUnfoldStorePersist()).toThrow('No space left');
  });

  it('changes and writes nothing for a pull that brought nothing new', async () => {
    const app = begun();
    const created = '2026-12-01T00:00:00.000Z';
    app.useUnfoldStore.setState({ devotionals: [{
      id: 'series', title: 'Rest', totalDays: 7, currentDay: 1, days: [], createdAt: created, updatedAt: created,
      userContext: { name: '', aboutMe: '', currentSituation: '', emotionalState: '' },
    }] as never });
    app.goTo('background');
    app.replaceSyncOutbox([]);
    const note = app.useUnfoldStore.getState().notes[0];
    const rows = [
      {},
      // What this phone sent itself comes back with the next pull.
      { notes: [{ id: note.id, updatedAt: '2099-01-01T00:00:00.000Z', deleted: false, data: { title: note.title, content: note.content, clientUpdatedAt: note.updatedAt } }] },
    ];
    for (const changes of rows) {
      const before = app.useUnfoldStore.getState();
      const whole = mockDisk.get(WHOLE);
      mockPull.mockReturnValue({ timestamp: '2099-01-01T00:00:00.000Z', changes });
      await app.pullAllUserData();
      app.flushUnfoldStorePersist();
      const after = app.useUnfoldStore.getState();
      const replaced = Object.keys(after).filter((key) => !Object.is(after[key as 'notes'], before[key as 'notes']));
      expect(replaced).toEqual([]);
      expect(mockDisk.get(WHOLE) === whole).toBe(true);
      expect(mockDisk.has(CHANGES)).toBe(false);
    }
  });

  it('asks the server for everything when the changes cannot be read', () => {
    const app = begun();
    addNote(app, 'New');
    app.flushUnfoldStorePersist();
    mockDisk.set(POSITION, '2026-12-01T00:00:00.000Z');
    mockDisk.set(CHANGES, mockDisk.get(CHANGES)!.slice(0, 80));
    const again = boot();
    expect(again.useUnfoldStore.persist.hasHydrated()).toBe(true);
    // The queue has the note, so it comes back without the server too.
    expect(again.useUnfoldStore.getState().notes).toHaveLength(61);
    expect(mockDisk.has(POSITION)).toBe(false);
  });
});
