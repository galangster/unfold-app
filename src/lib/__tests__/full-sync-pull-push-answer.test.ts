/**
 * The server answers a push that lost with its own copy of that one row. When
 * that copy says the series was paused on another device, the series started
 * there may not be on this phone yet. Taking the answer for a full sync moved
 * Today to an older live series, and an unfinished series keeps Today, so it
 * stayed there while the server wrote the new one.
 */
jest.mock('../api-config', () => ({
  PRIMARY_BACKEND_URL: 'https://example.test',
  getAuthHeaders: jest.fn(async () => ({ 'Content-Type': 'application/json' })),
}));
jest.mock('@react-native-community/netinfo', () => ({ addEventListener: jest.fn(() => jest.fn()) }));
jest.mock('../bug-logger', () => ({ logBugError: jest.fn(), logBugEvent: jest.fn() }));
jest.mock('../logger', () => ({ logger: { log: jest.fn(), warn: jest.fn(), error: jest.fn() } }));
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

import { applyServerConflictRecords, resetUserDataPullForTesting } from '../full-sync-pull';
import { useUnfoldStore, type Devotional } from '../store';

const STARTED = { older: '2026-07-01T18:00:00.000Z', reading: '2026-07-02T18:00:00.000Z', newest: '2026-07-04T18:00:00.000Z' };
const current = () => useUnfoldStore.getState().currentDevotionalId;

function row(id: keyof typeof STARTED, endedAt: string | null = null) {
  return {
    id, title: id, totalDays: 7, currentDay: 1, generationMode: 'progressive',
    createdAt: STARTED[id], seriesStartDate: STARTED[id], archivedAt: endedAt, archivedStateAt: endedAt,
  };
}

function held(id: keyof typeof STARTED): Devotional {
  return {
    ...row(id), archivedAt: undefined, archivedStateAt: undefined, days: [], updatedAt: STARTED[id],
    userContext: { name: '', aboutMe: '', currentSituation: '', emotionalState: '' },
  } as unknown as Devotional;
}

function answerPush(data: ReturnType<typeof row>): void {
  applyServerConflictRecords([{
    table: 'devotionals', id: data.id, status: 'conflict',
    serverUpdatedAt: data.archivedStateAt ?? STARTED.newest, serverData: data,
  }]);
}

const settle = () => new Promise((resolve) => setImmediate(resolve));

beforeEach(() => {
  resetUserDataPullForTesting();
  useUnfoldStore.setState({ devotionals: [held('reading'), held('older')], currentDevotionalId: 'reading' });
  const server = [row('older'), row('reading', STARTED.newest), row('newest')];
  global.fetch = jest.fn(async () => ({
    ok: true, status: 200, text: async () => '',
    json: async () => ({
      timestamp: STARTED.newest,
      changes: { devotionals: server.map((data) => ({ id: data.id, deleted: false, updatedAt: STARTED.newest, data })) },
    }),
  })) as unknown as typeof fetch;
});

describe('the answer to one push', () => {
  it('does not move Today to an older series, and asks for the full sync that names the new one', async () => {
    answerPush(row('reading', STARTED.newest));
    expect(current()).not.toBe('older');
    for (let i = 0; i < 5; i++) await settle();
    expect(global.fetch).toHaveBeenCalledTimes(1);
    expect(current()).toBe('newest');
  });

  it('leaves Today and the network alone when the series goes on', async () => {
    answerPush(row('reading'));
    await settle();
    expect(current()).toBe('reading');
    expect(global.fetch).not.toHaveBeenCalled();
  });
});
