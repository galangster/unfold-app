/**
 * A request that runs out of time settles nothing. The queue used to send the
 * same large batch again on every drain, so on a slow connection finished days
 * never reached the server, and the server wrote no next day.
 */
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
  };
});
jest.mock('@/lib/api-config', () => ({
  PRIMARY_BACKEND_URL: 'https://api.example.test',
  getAuthHeaders: jest.fn(async () => ({ 'Content-Type': 'application/json' })),
}));

import {
  drainSyncOutbox,
  enqueueSyncChanges,
  peekSyncOutbox,
  replaceSyncOutbox,
  resetDrainStateForTesting,
  type SyncPushChange,
} from '../sync-outbox';

const sizes: number[] = [];

/**
 * A connection that needs `msPerChange` for each change, to a server that
 * answers 429 after 20 requests in a minute, as the real one does.
 */
function connection(msPerChange: () => number) {
  const sentAt: number[] = [];
  global.fetch = jest.fn((_url: string, init: RequestInit) => {
    const { changes } = JSON.parse(init.body as string) as { changes: SyncPushChange[] };
    sizes.push(changes.length);
    sentAt.push(Date.now());
    const limited = sentAt.filter((at) => at > Date.now() - 60_000).length > 20;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => resolve({
        ok: !limited,
        status: limited ? 429 : 200,
        json: async () => ({
          results: changes.map(({ table, id }) => ({
            table, id, status: 'accepted', serverUpdatedAt: '2026-12-23T12:00:00.000Z',
          })),
        }),
      }), limited ? 0 : changes.length * msPerChange());
      init.signal?.addEventListener('abort', () => {
        clearTimeout(timer);
        reject(new Error('aborted'));
      });
    });
  }) as unknown as typeof fetch;
}

const DEAD = 1_000_000;

function queueChanges(count: number) {
  enqueueSyncChanges(Array.from({ length: count }, (_, index) => ({
    table: 'devotional_days' as const,
    id: `day-${index}`,
    clientUpdatedAt: '2026-12-23T10:00:00.000Z',
    data: { isRead: true },
    deleted: false,
  })));
}

async function drain(waitMs = 120_000) {
  const drained = drainSyncOutbox();
  await jest.advanceTimersByTimeAsync(waitMs);
  await drained;
}

beforeEach(() => {
  jest.useFakeTimers();
  sizes.length = 0;
  replaceSyncOutbox([]);
  resetDrainStateForTesting();
});
afterEach(() => { jest.useRealTimers(); });

describe('uploading on a slow connection', () => {
  it('sends smaller requests after a timeout until the queue is empty', async () => {
    connection(() => 150);
    queueChanges(300);
    await drain();

    expect(sizes[0]).toBe(300);
    expect(Math.max(...sizes.slice(1))).toBe(38);
    expect(peekSyncOutbox()).toEqual([]);
  });

  it('makes progress on the next drain when the second try also timed out', async () => {
    connection(() => 1_000);
    queueChanges(300);
    await drain();
    expect(sizes).toEqual([300, 38]);
    expect(peekSyncOutbox()).toHaveLength(300);

    await drain(600_000);
    expect(sizes[2]).toBe(5);
    expect(peekSyncOutbox().length).toBeLessThan(300);
  });

  it('is back to large requests soon after a dead spot', async () => {
    let msPerChange = DEAD;
    connection(() => msPerChange);
    queueChanges(40);
    await drain();
    expect(sizes).toEqual([40, 5]);

    msPerChange = 5;
    sizes.length = 0;
    await drain();
    expect(sizes).toEqual([1, 4, 16, 19]);
    expect(peekSyncOutbox()).toEqual([]);

    sizes.length = 0;
    queueChanges(300);
    await drain();
    expect(sizes).toEqual([300]);
  });

  it('does not try again when a single change times out', async () => {
    connection(() => DEAD);
    queueChanges(1);
    await drain();

    expect(sizes).toEqual([1]);
    expect(peekSyncOutbox()).toHaveLength(1);
  });

  it('does not try again when the connection is refused', async () => {
    global.fetch = jest.fn(async () => { throw new Error('Network request failed'); }) as unknown as typeof fetch;
    queueChanges(300);
    await drain();

    expect(global.fetch).toHaveBeenCalledTimes(1);
    expect(peekSyncOutbox()).toHaveLength(300);
  });
});
