/**
 * A library that cannot be read used to leave the app unloaded, and the sync
 * position behind it. The first save then replaced it with an empty one, and
 * the next syncs asked only for changes, so the reader's series never came back.
 */
jest.mock('../bug-logger', () => ({ logBugError: jest.fn(), logBugEvent: jest.fn() }));
jest.mock('../logger', () => ({ logger: { log: jest.fn(), warn: jest.fn(), error: jest.fn() } }));

const mockDisk = new Map<string, string>();
let mockFailWritesTo: string | null = null;
let mockFailedReads = 0;
jest.mock('../mmkv-storage', () => ({
  mmkvStorage: {
    getItem: (key: string) => {
      if (key === 'unfold-storage' && mockFailedReads > 0) {
        mockFailedReads -= 1;
        throw new Error('read failed');
      }
      return mockDisk.get(key) ?? null;
    },
    setItem: (key: string, value: string) => {
      if (key === mockFailWritesTo) throw new Error('disk full');
      mockDisk.set(key, value);
    },
    removeItem: (key: string) => { mockDisk.delete(key); },
  },
  getDeviceId: () => 'device',
  getSharedEncryptionKey: () => 'key',
  isRecoverySession: () => false,
}));

const LIBRARY = 'unfold-storage';
const POSITION = 'unfold-last-pulled-at';
const TODAY_POSITION = 'unfold-devotional-pull-cursor';

async function launchWith(library: string | null) {
  mockDisk.clear();
  if (library !== null) mockDisk.set(LIBRARY, library);
  mockDisk.set(POSITION, '2026-12-01T00:00:00.000Z');
  mockDisk.set(TODAY_POSITION, '{"v":1}');
  jest.resetModules();
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { useUnfoldStore } = require('../store') as typeof import('../store');
  await new Promise((resolve) => setImmediate(resolve));
  return useUnfoldStore;
}

const savedLibrary = (state: object) => JSON.stringify({ state, version: 44 });

describe('a saved library that cannot be read', () => {
  beforeEach(() => {
    mockFailWritesTo = null;
    mockFailedReads = 0;
  });

  it('loads empty, asks the server for everything, and keeps the damaged copy', async () => {
    const damaged = '{"state":{"devotionals":[{"id":"A"';
    const store = await launchWith(damaged);

    expect(store.persist.hasHydrated()).toBe(true);
    expect(store.getState().devotionals).toEqual([]);
    expect(mockDisk.has(POSITION)).toBe(false);
    expect(mockDisk.has(TODAY_POSITION)).toBe(false);
    expect(mockDisk.get('unfold-storage-damaged')).toBe(damaged);
  });

  it('keeps the changes saved since beside the damaged copy', async () => {
    await launchWith(null);
    mockDisk.set(LIBRARY, '{"state":');
    mockDisk.set('unfold-storage-changes', '{"for":"x"}');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { setDamagedLibraryAside } = require('../damaged-library') as typeof import('../damaged-library');
    setDamagedLibraryAside(LIBRARY);

    expect(mockDisk.get('unfold-storage-damaged')).toBe('{"state":\n{"for":"x"}');
  });

  it('still recovers when the disk is too full for the copy', async () => {
    mockFailWritesTo = 'unfold-storage-damaged';
    const store = await launchWith('{"state":');

    expect(store.persist.hasHydrated()).toBe(true);
    expect(mockDisk.has(POSITION)).toBe(false);
  });

  it('asks for everything when only the series list was lost', async () => {
    const store = await launchWith(savedLibrary({ devotionals: 'damaged', currentDevotionalId: 'A' }));

    expect(store.persist.hasHydrated()).toBe(true);
    expect(store.getState().devotionals).toEqual([]);
    expect(mockDisk.has(POSITION)).toBe(false);
    expect(mockDisk.has('unfold-storage-damaged')).toBe(false);
  });

  it('keeps its place when the library is fine', async () => {
    const series = { id: 'A', title: 'A', totalDays: 7, currentDay: 1, days: [], createdAt: '2026-12-01T00:00:00.000Z' };
    const store = await launchWith(savedLibrary({ devotionals: [series], currentDevotionalId: 'A' }));

    expect(store.getState().currentDevotionalId).toBe('A');
    expect(mockDisk.get(POSITION)).toBe('2026-12-01T00:00:00.000Z');
    expect(mockDisk.has(TODAY_POSITION)).toBe(true);
  });

  it('keeps a library that was read when a later repair step fails', async () => {
    const library = savedLibrary({ devotionals: [], notes: [{ id: 'note' }], deletedNotes: [null] });
    await launchWith(library);

    expect(mockDisk.get(LIBRARY)).toBe(library);
    expect(mockDisk.has('unfold-storage-damaged')).toBe(false);
    expect(mockDisk.has(POSITION)).toBe(true);
  });

  it('asks for everything when the saved library is gone', async () => {
    const store = await launchWith(null);

    expect(store.persist.hasHydrated()).toBe(true);
    expect(mockDisk.has(POSITION)).toBe(false);
    expect(mockDisk.has(TODAY_POSITION)).toBe(false);
  });

  it('keeps an empty library in step: nothing was lost', async () => {
    await launchWith(savedLibrary({ devotionals: [] }));

    expect(mockDisk.get(POSITION)).toBe('2026-12-01T00:00:00.000Z');
  });

  it('uses a good library whose first read failed', async () => {
    mockFailedReads = 1;
    const library = savedLibrary({ devotionals: [], currentDevotionalId: null });
    const store = await launchWith(library);

    expect(store.persist.hasHydrated()).toBe(true);
    expect(mockDisk.get(LIBRARY)).toBe(library);
    expect(mockDisk.has('unfold-storage-damaged')).toBe(false);
  });

  it('clears the sync position before a sync can start, on the first failure', () => {
    void launchWith('{"state":');

    expect(mockDisk.has(POSITION)).toBe(false);
  });

  it('leaves the library in place when it cannot be read at all', async () => {
    mockFailedReads = 10;
    const library = savedLibrary({ devotionals: [], currentDevotionalId: null });
    await launchWith(library);

    expect(mockDisk.get(LIBRARY)).toBe(library);
    expect(mockDisk.has(POSITION)).toBe(false);
  });

  it('tells a screen about a load that finished before it subscribed', async () => {
    const store = await launchWith(savedLibrary({ devotionals: [] }));
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { useHasHydrated } = require('../store') as typeof import('../store');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const React = require('react') as typeof import('react');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { act, create } = require('react-test-renderer') as typeof import('react-test-renderer');
    const seen: boolean[] = [];
    // The first render reads false; the load ends before the effect runs.
    const hasHydrated = jest.spyOn(store.persist, 'hasHydrated').mockReturnValueOnce(false);
    const Screen = () => {
      seen.push(useHasHydrated());
      return null;
    };
    await act(async () => { create(React.createElement(Screen)); });
    hasHydrated.mockRestore();

    expect(seen[0]).toBe(false);
    expect(seen.at(-1)).toBe(true);
  });
});
