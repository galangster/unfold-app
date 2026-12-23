/**
 * "Continue this series" is one request. When the server saves it and the
 * reply is lost, the server writes the resumed series from then on. The phone
 * must follow at its next sync, or Today waits for a day that never comes.
 */
jest.mock('expo-application', () => ({ nativeApplicationVersion: '1', nativeBuildVersion: '1' }));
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

import { CONFIRMED_SERIES_RESUME_KEY } from '../confirmed-series-resume';
import { applyPulledDevotionalContent } from '../devotional-pulled-content';
import { pullDevotionalContent } from '../devotional-sync-pull';
import { applyServerConflictRecords, pullAllUserData } from '../full-sync-pull';
import { applyInitialArcResult } from '../initial-arc-result';
import { ensureInitialGenerationRequestId } from '../initial-generation-request';
import { mmkvStorage } from '../mmkv-storage';
import { createPausedSeriesResume } from '../paused-series-resume';
import { clearReplacedSeries } from '../series-replacement';
import { updateSyncedDevotionals, useUnfoldStore, type Devotional, type DevotionalDay } from '../store';
import { OUTBOX_KEY, peekSyncOutbox, resetDrainStateForTesting } from '../sync-outbox';
import { captureSyncSession } from '../sync-session-fence';

const NOW = '2026-07-05T18:00:00.000Z';
type Row = { id: string; title: string; createdAt: string; archivedAt: string | null; archivedStateAt: string | null; updatedAt: string };
type PushedChange = { table: string; id: string; data: { archivedAt?: string | null; archivedStateAt?: string } };

let server: Map<string, Row>;
let pushMode: 'answered' | 'reply lost' | 'never arrives';

function row(id: string, createdAt: string, archivedAt: string | null = null): Row {
  return { id, title: id, createdAt, archivedAt, archivedStateAt: archivedAt, updatedAt: archivedAt ?? createdAt };
}

function held(source: Row): Devotional {
  return {
    ...source,
    archivedStateAt: source.archivedStateAt ?? undefined,
    totalDays: 7, currentDay: 1, days: [], seriesStartDate: source.createdAt, generationMode: 'progressive',
    userContext: { name: '', aboutMe: '', currentSituation: '', emotionalState: '' },
  } as Devotional;
}

function reply(body: unknown): Response {
  return { ok: true, status: 200, json: async () => body, text: async () => '' } as unknown as Response;
}

const current = () => useUnfoldStore.getState().currentDevotionalId;
const local = (id: string) => useUnfoldStore.getState().devotionals.find((series) => series.id === id);

function confirmSwitch(devotionalId = 'earlier'): Promise<string> {
  return createPausedSeriesResume({
    devotionalId, expectedActiveId: current(), session: captureSyncSession(), isViewCurrent: () => true,
  }).run().then(() => 'finished', () => 'failed');
}

async function syncToday(): Promise<void> {
  const id = current()!;
  const pulled = await pullDevotionalContent(id, { forceFull: true });
  applyPulledDevotionalContent({
    devotionalId: id, pulled,
    updateDevotionalDays: useUnfoldStore.getState().updateDevotionalDays,
    updateDevotionals: updateSyncedDevotionals,
  });
}

beforeEach(() => {
  jest.useFakeTimers({ now: new Date(NOW) });
  [OUTBOX_KEY, CONFIRMED_SERIES_RESUME_KEY, 'unfold-last-pulled-at'].forEach((key) => mmkvStorage.removeItem(key));
  clearReplacedSeries();
  resetDrainStateForTesting();
  const earlier = row('earlier', '2026-07-01T18:00:00.000Z', '2026-07-03T18:00:00.000Z');
  const later = row('later', '2026-07-03T18:00:00.000Z');
  server = new Map([[earlier.id, earlier], [later.id, later]]);
  pushMode = 'reply lost';
  useUnfoldStore.setState({ devotionals: [held(later), held(earlier)], currentDevotionalId: 'later' });
  global.fetch = jest.fn(async (url: string, init: { body: string }) => {
    if (!String(url).includes('/sync/push')) {
      return reply({
        timestamp: new Date().toISOString(),
        changes: { devotionals: [...server.values()].map((data) => ({
          id: data.id, deleted: false, updatedAt: data.updatedAt,
          data: { ...data, totalDays: 7, currentDay: 1, generationMode: 'progressive', seriesStartDate: data.createdAt },
        })) },
      });
    }
    if (pushMode === 'never arrives') throw new Error('Network request failed');
    const { changes } = JSON.parse(init.body) as { changes: PushedChange[] };
    const results = changes.map((change) => {
      const saved = server.get(change.id);
      if (saved && change.data.archivedStateAt && change.data.archivedStateAt > (saved.archivedStateAt ?? '')) {
        saved.archivedAt = change.data.archivedAt ?? null;
        saved.archivedStateAt = change.data.archivedStateAt;
        saved.updatedAt = new Date().toISOString();
      }
      return { table: change.table, id: change.id, status: 'accepted', serverUpdatedAt: new Date().toISOString() };
    });
    if (pushMode === 'reply lost') throw new Error('Network request failed');
    return reply({ results });
  }) as unknown as typeof fetch;
});

afterEach(() => { jest.useRealTimers(); });

describe('a confirmed switch whose reply was lost', () => {
  it.each([['the full sync', () => pullAllUserData({ full: true })], ['the Today sync', syncToday]] as const)(
    'finishes at %s and pauses the series it replaces', async (_name, sync) => {
      expect(await confirmSwitch()).toBe('failed');
      expect(current()).toBe('later');
      expect(server.get('earlier')!.archivedAt).toBeNull();

      pushMode = 'answered';
      await sync();
      await jest.advanceTimersByTimeAsync(0);

      expect(current()).toBe('earlier');
      expect(local('later')!.archivedAt).toEqual(expect.any(String));
      expect(server.get('later')!.archivedAt).toEqual(expect.any(String));
      expect(peekSyncOutbox()).toEqual([]);
      expect(mmkvStorage.getItem(CONFIRMED_SERIES_RESUME_KEY)).toBeNull();
    },
  );

  it('finishes when the first request landed and a repeat never arrived', async () => {
    await confirmSwitch();
    pushMode = 'never arrives';
    await confirmSwitch();
    await pullAllUserData({ full: true });
    expect(current()).toBe('earlier');
  });
});

describe('Today stays where the reader left it', () => {
  it('when the request never arrived, and nothing is sent again', async () => {
    pushMode = 'never arrives';
    await confirmSwitch();
    pushMode = 'answered';
    await pullAllUserData({ full: true });
    await syncToday();
    expect(current()).toBe('later');
    expect(server.get('earlier')!.archivedAt).toEqual(expect.any(String));
  });

  it('when the reader moved to another series after the switch, even if they came back', async () => {
    const other = row('other', '2026-07-02T18:00:00.000Z');
    server.set(other.id, other);
    useUnfoldStore.setState((state) => ({ devotionals: [...state.devotionals, held(other)] }));
    await confirmSwitch();
    useUnfoldStore.getState().setCurrentDevotional('other');
    useUnfoldStore.getState().setCurrentDevotional('later');
    await pullAllUserData({ full: true });
    expect(current()).toBe('later');
  });

  it('when a push answer shows the resume, since it holds only the rows it answers', async () => {
    await confirmSwitch();
    applyServerConflictRecords([{
      table: 'devotionals', id: 'earlier', status: 'conflict', serverUpdatedAt: server.get('earlier')!.updatedAt,
      serverData: { ...server.get('earlier')!, totalDays: 7, currentDay: 1, generationMode: 'progressive' },
    }]);
    expect(current()).toBe('later');
  });

  it('when the request never arrived and another device resumed the series instead', async () => {
    pushMode = 'never arrives';
    await confirmSwitch();
    const resumedAt = '2026-07-05T18:30:00.000Z';
    Object.assign(server.get('earlier')!, { archivedAt: null, archivedStateAt: resumedAt, updatedAt: resumedAt });
    await pullAllUserData({ full: true });
    expect(local('earlier')!.archivedStateAt).toBe(resumedAt);
    expect(current()).toBe('later');
  });

  it('when another device resumed the series, which this phone never confirmed', async () => {
    Object.assign(server.get('earlier')!, { archivedAt: null, archivedStateAt: NOW, updatedAt: NOW });
    await pullAllUserData({ full: true });
    expect(current()).toBe('later');
  });

  it('when a newer series started on another device since', async () => {
    await confirmSwitch();
    server.set('newest', row('newest', '2026-07-05T19:00:00.000Z'));
    await syncToday();
    expect(current()).toBe('later');
    await pullAllUserData({ full: true });
    expect(current()).toBe('later');
  });
});

describe('the reader\'s next steps after a lost reply', () => {
  it('opening the current series again still lets the switch finish', async () => {
    await confirmSwitch();
    useUnfoldStore.getState().setCurrentDevotional('later');
    await pullAllUserData({ full: true });
    expect(current()).toBe('earlier');
  });

  it('opening the resumed series still pauses the one it replaces', async () => {
    await confirmSwitch();
    // "Open active reading" saves the server's row, then selects it.
    useUnfoldStore.setState((state) => ({ devotionals: state.devotionals.map((series) => (series.id === 'earlier'
      ? { ...series, archivedAt: null, archivedStateAt: server.get('earlier')!.archivedStateAt! } : series)) }));
    useUnfoldStore.getState().setCurrentDevotional('earlier');
    pushMode = 'answered';
    await pullAllUserData({ full: true });
    expect(current()).toBe('earlier');
    expect(local('later')!.archivedAt).toEqual(expect.any(String));
  });

  it('a new series on its way comes first, and takes Today when it lands', async () => {
    await confirmSwitch();
    jest.setSystemTime(new Date('2026-07-05T18:10:00.000Z'));
    useUnfoldStore.getState().archiveCurrentDevotional();
    ensureInitialGenerationRequestId();
    await pullAllUserData({ full: true });
    expect(current()).toBe('later');

    // The sync brings the new series before its own result does.
    const started = '2026-07-05T18:11:00.000Z';
    const newId = '7b1c2f7e-5a43-4c5e-9d0e-1f2a3b4c5d6e';
    server.set(newId, row(newId, started));
    await pullAllUserData({ full: true });
    expect(current()).toBe('later');
    expect(local('later')!.archivedAt ?? null).toBeNull();

    applyInitialArcResult({
      devotionalId: newId, seriesStartDate: started,
      devotionalDay: {
        dayNumber: 1, title: 'Day 1', scriptureReference: 'Psalm 1:1', scriptureText: 'Text', bodyText: 'Body',
        quotableLine: 'Line', isRead: false, generatedAt: started,
      } as DevotionalDay,
    }, { user: null, devotionalLength: 7, session: captureSyncSession(), answersCurrentRequest: true });
    await pullAllUserData({ full: true });
    expect(current()).toBe(newId);
  });

  it('leaving "Start a new series" without one lets the switch finish', async () => {
    await confirmSwitch();
    useUnfoldStore.getState().archiveCurrentDevotional();
    await pullAllUserData({ full: true });
    expect(current()).toBe('later');
    clearReplacedSeries();
    await pullAllUserData({ full: true });
    expect(current()).toBe('earlier');
  });

  it('closing the app in the "Start a new series" questions lets the switch finish', async () => {
    await confirmSwitch();
    useUnfoldStore.getState().archiveCurrentDevotional();
    await pullAllUserData({ full: true });
    expect(current()).toBe('later');

    // Nothing was asked for, and nothing says so but the time that passed.
    jest.setSystemTime(new Date(Date.now() + 60 * 60_000));
    await pullAllUserData({ full: true });
    expect(current()).toBe('earlier');
    expect(local('later')!.archivedAt).toBeTruthy();
  });

  describe('when another switch follows', () => {
    beforeEach(() => {
      const other = row('other', '2026-07-02T18:00:00.000Z', '2026-07-03T17:00:00.000Z');
      server.set(other.id, other);
      useUnfoldStore.setState((state) => ({ devotionals: [...state.devotionals, held(other)] }));
    });

    it('that never arrived, Today moves to the one the server took', async () => {
      await confirmSwitch();
      pushMode = 'never arrives';
      jest.setSystemTime(new Date(Date.now() + 60_000));
      await confirmSwitch('other');
      pushMode = 'answered';
      jest.setSystemTime(new Date(Date.now() + 60_000));
      await pullAllUserData({ full: true });
      expect(current()).toBe('earlier');
      expect(local('later')!.archivedAt).toBeTruthy();
      expect(local('other')!.archivedAt).toBeTruthy();
    });

    it('whose reply is lost too, Today moves to the later one', async () => {
      await confirmSwitch();
      jest.setSystemTime(new Date(Date.now() + 60_000));
      await confirmSwitch('other');
      await pullAllUserData({ full: true });
      expect(current()).toBe('other');
    });

    it('and reaches the server only after the first one finished here, Today follows it', async () => {
      await confirmSwitch();
      pushMode = 'never arrives';
      jest.setSystemTime(new Date(Date.now() + 60_000));
      await confirmSwitch('other');
      const { attempts } = JSON.parse(String(mmkvStorage.getItem(CONFIRMED_SERIES_RESUME_KEY))) as { attempts: { clock: string }[] };
      jest.setSystemTime(new Date(Date.now() + 60_000));
      await pullAllUserData({ full: true });
      expect(current()).toBe('earlier');

      Object.assign(server.get('other')!, { archivedAt: null, archivedStateAt: attempts[1].clock, updatedAt: attempts[1].clock });
      await pullAllUserData({ full: true });
      expect(current()).toBe('other');
      expect(local('earlier')!.archivedAt).toBeTruthy();
    });

    it('and is still out, a sync leaves Today alone until it settles', async () => {
      await confirmSwitch();
      jest.setSystemTime(new Date(Date.now() + 60_000));
      const answer = global.fetch;
      global.fetch = jest.fn(async (url: string, init: { body: string }) => {
        if (String(url).includes('/sync/push') && init.body.includes('"other"')) {
          const behind = structuredClone([...server.values()]);
          const push = answer(url, init as unknown as RequestInit);
          const late = new Map(server);
          server = new Map(behind.map((saved) => [saved.id, saved]));
          await pullAllUserData({ full: true });
          expect(current()).toBe('later');
          server = late;
          return push;
        }
        return answer(url, init as unknown as RequestInit);
      }) as unknown as typeof fetch;
      pushMode = 'answered';
      expect(await confirmSwitch('other')).toBe('finished');
      expect(current()).toBe('other');
    });

    const readDays = Array.from({ length: 7 }, (_, index) => ({
      dayNumber: index + 1, title: `Day ${index + 1}`, isRead: true, readAt: NOW,
    })) as DevotionalDay[];

    it.each([
      ['a finished series', () => useUnfoldStore.setState((state) => ({
        devotionals: state.devotionals.map((series) => (series.id === 'later' ? { ...series, days: readDays } : series)),
      }))],
      ['nothing', () => {
        server.delete('later');
        useUnfoldStore.setState((state) => ({
          devotionals: state.devotionals.filter((series) => series.id !== 'later'), currentDevotionalId: null,
        }));
      }],
    ])('and a sync in between moved Today off %s to the first one, Today still follows the later one', async (_name, start) => {
      start();
      await confirmSwitch();
      jest.setSystemTime(new Date(Date.now() + 60_000));
      const answer = global.fetch;
      let movedTo: string | null = null;
      global.fetch = jest.fn(async (url: string, init: { body: string }) => {
        if (String(url).includes('/sync/push') && init.body.includes('"other"') && !movedTo) {
          await pullAllUserData({ full: true });
          movedTo = current();
        }
        return answer(url, init as unknown as RequestInit);
      }) as unknown as typeof fetch;
      pushMode = 'answered';
      await confirmSwitch('other');
      expect(movedTo).toBe('earlier');

      jest.setSystemTime(new Date(Date.now() + 60_000));
      await pullAllUserData({ full: true });
      expect(current()).toBe('other');
      expect(local('earlier')!.archivedAt).toBeTruthy();
    });
  });
});
