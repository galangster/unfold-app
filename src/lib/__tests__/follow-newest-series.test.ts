/**
 * Today follows the newest series the reader picked on any device. The server
 * writes only that one, so a phone that stays on its own series waits for a
 * day that never comes.
 */
jest.mock('../api-config', () => ({ PRIMARY_BACKEND_URL: 'https://example.test', getAuthHeaders: jest.fn(async () => ({})) }));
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

import { Alert } from 'react-native';
import { confirmSeriesSwitch } from '../confirm-series-switch';
import { forgetConfirmedResume, rememberConfirmedResume } from '../confirmed-series-resume';
import { holdToday, pullShowsNewerSeries } from '../follow-newest-series';
import { applyServerConflictRecords, pullAllUserData } from '../full-sync-pull';
import { mmkvStorage } from '../mmkv-storage';
import { clearReplacedSeries, recordReplacedSeries } from '../series-replacement';
import { useUnfoldStore, type Devotional, type DevotionalDay } from '../store';
import { peekSyncOutbox, replaceSyncOutbox } from '../sync-outbox';

const NOW = '2026-07-05T18:00:00.000Z';
const HERE = { id: 'here', createdAt: '2026-07-03T18:00:00.000Z' };
const PICKED_ELSEWHERE = { id: 'elsewhere', createdAt: '2026-07-01T18:00:00.000Z', archivedAt: null, archivedStateAt: '2026-07-05T17:00:00.000Z' };
type Row = { id: string; createdAt: string; archivedAt?: string | null; archivedStateAt?: string; generationMode?: string; totalDays?: number };

const current = () => useUnfoldStore.getState().currentDevotionalId;

function held(row: Row, days: DevotionalDay[] = []): Devotional {
  return {
    title: row.id, totalDays: 7, currentDay: 1, seriesStartDate: row.createdAt, generationMode: 'progressive',
    userContext: { name: '', aboutMe: '', currentSituation: '', emotionalState: '' }, days, ...row,
  } as Devotional;
}

function record(row: Row) {
  return {
    id: row.id, deleted: false, updatedAt: NOW,
    data: { title: row.id, totalDays: 7, currentDay: 1, generationMode: 'progressive', seriesStartDate: row.createdAt, ...row },
  };
}

async function fullSync(rows: Row[]): Promise<void> {
  global.fetch = jest.fn(async () => ({
    ok: true, status: 200, text: async () => '',
    json: async () => ({ timestamp: NOW, changes: { devotionals: rows.map(record) } }),
  })) as unknown as typeof fetch;
  await pullAllUserData();
}

beforeEach(() => {
  jest.useFakeTimers({ now: new Date(NOW) });
  mmkvStorage.removeItem('unfold-last-pulled-at');
  clearReplacedSeries();
  forgetConfirmedResume();
  replaceSyncOutbox([]);
  useUnfoldStore.setState({ devotionals: [held(HERE)], currentDevotionalId: 'here' });
});
afterEach(() => { jest.useRealTimers(); });

it('follows a series continued on another device', async () => {
  useUnfoldStore.setState({
    devotionals: [held(HERE), held({ ...PICKED_ELSEWHERE, archivedAt: HERE.createdAt, archivedStateAt: HERE.createdAt })],
  });
  await fullSync([PICKED_ELSEWHERE]);
  expect(current()).toBe('elsewhere');
});

it('follows a series started on another device, and does not pause the one it leaves', async () => {
  await fullSync([{ id: 'new', createdAt: '2026-07-05T17:00:00.000Z' }]);
  expect(current()).toBe('new');
  expect(useUnfoldStore.getState().devotionals.find((series) => series.id === 'here')!.archivedAt ?? null).toBeNull();
  expect(peekSyncOutbox()).toEqual([]);
});

it('settles after the first move', async () => {
  await fullSync([PICKED_ELSEWHERE]);
  await fullSync([]);
  await fullSync([HERE, PICKED_ELSEWHERE]);
  expect(current()).toBe('elsewhere');
});

it.each([
  ['an older series', { id: 'old', createdAt: '2026-07-02T18:00:00.000Z' }],
  ['a paused series', { ...PICKED_ELSEWHERE, archivedAt: PICKED_ELSEWHERE.archivedStateAt }],
  ['a series the server does not write daily', { ...PICKED_ELSEWHERE, generationMode: 'batch' }],
])('stays beside %s', async (_label, row) => {
  await fullSync([row]);
  expect(current()).toBe('here');
});

it('stays when the newest series is already finished', async () => {
  const day = { id: 'd1', dayNumber: 1, title: 'D', isRead: true, readAt: NOW } as unknown as DevotionalDay;
  useUnfoldStore.setState({ devotionals: [held(HERE), held({ ...PICKED_ELSEWHERE, totalDays: 1 }, [day])] });
  await fullSync([]);
  expect(current()).toBe('here');
});

it('waits while the reader is starting a new series here, then follows', async () => {
  recordReplacedSeries('here');
  await fullSync([PICKED_ELSEWHERE]);
  expect(current()).toBe('here');
  clearReplacedSeries();
  await fullSync([]);
  expect(current()).toBe('elsewhere');
});

it('waits while a switch made here is still out, then follows', async () => {
  rememberConfirmedResume('here', { devotionalId: 'third', clock: NOW });
  await fullSync([PICKED_ELSEWHERE]);
  expect(current()).toBe('here');
  expect(pullShowsNewerSeries([])).toBe(false);
  jest.advanceTimersByTime(21_000);
  expect(pullShowsNewerSeries([])).toBe(true);
  await fullSync([]);
  expect(current()).toBe('elsewhere');
});

it('waits while the reader is asked about a switch, then follows', async () => {
  const release = holdToday();
  const other = holdToday();
  await fullSync([PICKED_ELSEWHERE]);
  release();
  release();
  await fullSync([]);
  expect(current()).toBe('here');
  other();
  await fullSync([]);
  expect(current()).toBe('elsewhere');
});

it('waits while "Start a new series?" is open, and follows after Cancel', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  confirmSeriesSwitch('here', jest.fn());
  await fullSync([PICKED_ELSEWHERE]);
  expect(current()).toBe('here');
  alert.mock.calls[0][2]!.find((button) => button.text === 'Cancel')!.onPress!();
  await fullSync([]);
  expect(current()).toBe('elsewhere');
  alert.mockRestore();
});

it('stays when a series held here as progressive turns out not to be one', async () => {
  useUnfoldStore.setState({ devotionals: [held(HERE), held(PICKED_ELSEWHERE)] });
  await fullSync([{ ...PICKED_ELSEWHERE, generationMode: 'batch' }]);
  expect(current()).toBe('here');
  await fullSync([]);
  expect(current()).toBe('here');
});

it('keeps the date the server gives a series that landed here first', async () => {
  // This phone dated the evening's new series from noon. The other was continued at 3 PM.
  useUnfoldStore.setState({
    devotionals: [held({ id: 'here', createdAt: '2026-07-05T12:00:00.000Z' }), held({ ...PICKED_ELSEWHERE, archivedStateAt: '2026-07-05T15:00:00.000Z' })],
  });
  await fullSync([{ id: 'here', createdAt: '2026-07-05T17:30:00.000Z' }]);
  await fullSync([]);
  expect(current()).toBe('here');
});

it('does not move on a push answer, which holds only the rows it answers', () => {
  applyServerConflictRecords([{
    table: 'devotionals', id: 'elsewhere', status: 'conflict', serverUpdatedAt: NOW, serverData: record(PICKED_ELSEWHERE).data,
  }]);
  expect(current()).toBe('here');
});

it('asks for a full sync only when Today\'s refresh shows a newer series', () => {
  const progressive = (row: Row) => ({ generationMode: 'progressive', ...row });
  expect(pullShowsNewerSeries([progressive(HERE), progressive(PICKED_ELSEWHERE)])).toBe(true);
  expect(pullShowsNewerSeries([progressive(HERE)])).toBe(false);
  expect(pullShowsNewerSeries([progressive({ id: 'old', createdAt: '2026-07-02T18:00:00.000Z' })])).toBe(false);
  expect(pullShowsNewerSeries(undefined)).toBe(false);
});
