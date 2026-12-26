/**
 * A finished day stays finished in the full sync, whichever side holds the
 * newer row, and Today never goes back to a reading that is already done.
 */
jest.mock('../api-config', () => ({
  PRIMARY_BACKEND_URL: 'https://example.test',
  getAuthHeaders: jest.fn(async () => ({ 'Content-Type': 'application/json' })),
}));

jest.mock('@react-native-community/netinfo', () => ({
  addEventListener: jest.fn(() => jest.fn()),
}));

jest.mock('../bug-logger', () => ({
  logBugError: jest.fn(),
}));

jest.mock('../mmkv-storage', () => {
  const store = new Map<string, string>();
  return {
    mmkvStorage: {
      getItem: jest.fn((key: string) => store.get(key) ?? null),
      setItem: jest.fn((key: string, value: string) => store.set(key, value)),
      removeItem: jest.fn((key: string) => store.delete(key)),
    },
    getDeviceId: jest.fn(() => 'test-device-id'),
    getSharedEncryptionKey: jest.fn(() => 'test-key'),
    isRecoverySession: jest.fn(() => false),
  };
});

import { getTodayReaderDayNumber } from '../devotional-day-access';
import { applyPulledUserData } from '../full-sync-pull';
import { mmkvStorage } from '../mmkv-storage';
import { useUnfoldStore, type Devotional, type DevotionalDay } from '../store';
import { drainSyncOutbox, enqueueSyncChanges, OUTBOX_KEY, peekSyncOutbox, resetDrainStateForTesting } from '../sync-outbox';
import type { SyncPulledRecord } from '../sync-types';

const SERIES_ID = 'series-1';
const DAY_3_ID = `day-${SERIES_ID}-3`;
const STARTED_AT = '2026-06-29T08:00:00.000Z';
const READ_AT = '2026-07-01T08:00:00.000Z';
const SERVER_AT = '2026-07-01T08:05:00.000Z';
const NOW = '2026-07-01T08:10:00.000Z';

function localDay(dayNumber: number, overrides: Partial<DevotionalDay> = {}): DevotionalDay {
  return {
    id: `day-${SERIES_ID}-${dayNumber}`,
    devotionalId: SERIES_ID,
    dayNumber,
    title: `Day ${dayNumber}`,
    scriptureReference: 'Psalm 23:1',
    scriptureText: 'Synthetic scripture',
    bodyText: `Body ${dayNumber}`,
    quotableLine: 'Synthetic line',
    isRead: false,
    updatedAt: STARTED_AT,
    ...overrides,
  } as DevotionalDay;
}

function seedSeries(day3: Partial<DevotionalDay>, series: Partial<Devotional>): void {
  useUnfoldStore.setState({
    currentDevotionalId: SERIES_ID,
    devotionals: [{
      id: SERIES_ID,
      title: 'Stillness',
      totalDays: 7,
      currentDay: 3,
      generationMode: 'progressive',
      createdAt: STARTED_AT,
      seriesStartDate: STARTED_AT,
      updatedAt: STARTED_AT,
      userContext: { name: '', aboutMe: '', currentSituation: '', emotionalState: '' },
      days: [
        localDay(1, { isRead: true, readAt: '2026-06-29T09:00:00.000Z' }),
        localDay(2, { isRead: true, readAt: '2026-06-30T09:00:00.000Z' }),
        localDay(3, day3),
      ],
      ...series,
    } as Devotional],
  });
}

function seriesRow(currentDay: number, clientUpdatedAt: string) {
  return {
    id: SERIES_ID,
    title: 'Stillness',
    totalDays: 7,
    currentDay,
    generationMode: 'progressive',
    createdAt: STARTED_AT,
    seriesStartDate: STARTED_AT,
    updatedAt: SERVER_AT,
    clientUpdatedAt,
    deletedAt: null,
  };
}

function dayRow(overrides: Record<string, unknown>) {
  return { ...localDay(3), id: DAY_3_ID, readAt: null, updatedAt: SERVER_AT, clientUpdatedAt: SERVER_AT, deletedAt: null, ...overrides };
}

function pulled(data: { id: string }): SyncPulledRecord {
  return { id: data.id, data: data as Record<string, unknown>, updatedAt: SERVER_AT, deleted: false };
}

function storedSeries(): Devotional {
  return useUnfoldStore.getState().devotionals.find((item) => item.id === SERIES_ID)!;
}

function storedDay3(): DevotionalDay {
  return storedSeries().days.find((day) => day.dayNumber === 3)!;
}

beforeEach(() => {
  useUnfoldStore.getState().reset();
  mmkvStorage.removeItem(OUTBOX_KEY);
  resetDrainStateForTesting();
  jest.useFakeTimers();
  jest.setSystemTime(new Date(NOW));
});

afterEach(() => {
  jest.useRealTimers();
});

describe('finished days in the full sync', () => {
  it('stays on the next day when the server answers a finished day with its older series row', async () => {
    seedSeries({ isRead: true, readAt: READ_AT, updatedAt: READ_AT }, { currentDay: 4, updatedAt: READ_AT });
    enqueueSyncChanges([
      { table: 'devotional_days', id: DAY_3_ID, data: { devotionalId: SERIES_ID, dayNumber: 3, isRead: true, readAt: READ_AT }, clientUpdatedAt: READ_AT, deleted: false },
      { table: 'devotionals', id: SERIES_ID, data: { currentDay: 4 }, clientUpdatedAt: READ_AT, deleted: false },
    ]);
    globalThis.fetch = jest.fn(async () => ({
      ok: true,
      json: async () => ({
        results: [
          { table: 'devotional_days', id: DAY_3_ID, status: 'conflict', serverUpdatedAt: SERVER_AT, serverData: dayRow({ isRead: true, readAt: READ_AT }) },
          { table: 'devotionals', id: SERIES_ID, status: 'conflict', serverUpdatedAt: SERVER_AT, serverData: seriesRow(3, SERVER_AT) },
        ],
      }),
    })) as unknown as typeof fetch;

    await drainSyncOutbox();

    expect(peekSyncOutbox()).toEqual([]);
    expect(storedDay3()).toMatchObject({ isRead: true, readAt: READ_AT });
    expect(storedSeries().currentDay).toBe(4);
    expect(getTodayReaderDayNumber(storedSeries(), new Date('2026-07-02T20:00:00.000Z'))).toBe(4);
  });

  it('takes the new content of a rewritten day while its read still waits to be sent', () => {
    seedSeries({ isRead: true, readAt: READ_AT, updatedAt: READ_AT }, { currentDay: 4, updatedAt: READ_AT });
    enqueueSyncChanges([
      { table: 'devotional_days', id: DAY_3_ID, data: { devotionalId: SERIES_ID, dayNumber: 3, isRead: true, readAt: READ_AT }, clientUpdatedAt: READ_AT, deleted: false },
    ]);

    applyPulledUserData({
      timestamp: NOW,
      changes: { devotional_days: [pulled(dayRow({ isRead: false, bodyText: 'Rewritten' }))] },
    });

    expect(storedDay3()).toMatchObject({ bodyText: 'Rewritten', isRead: true, readAt: READ_AT });
    expect(peekSyncOutbox()).toHaveLength(1);
  });

  it('takes a read another device made before this device last saved the day', () => {
    seedSeries({ updatedAt: SERVER_AT }, { currentDay: 3, updatedAt: SERVER_AT });

    applyPulledUserData({
      timestamp: NOW,
      changes: {
        devotionals: [pulled(seriesRow(4, READ_AT))],
        devotional_days: [pulled(dayRow({ isRead: true, readAt: READ_AT, bodyText: 'Older copy', clientUpdatedAt: READ_AT }))],
      },
    });

    expect(storedSeries().currentDay).toBe(4);
    expect(storedDay3()).toMatchObject({ isRead: true, readAt: READ_AT, bodyText: 'Body 3' });
    expect(peekSyncOutbox()).toEqual([]);
  });

  it('keeps a day revealed when a newer row arrives before it is read', () => {
    seedSeries({ isRevealed: true }, { currentDay: 3 });

    applyPulledUserData({
      timestamp: NOW,
      changes: { devotional_days: [pulled(dayRow({ isRead: false, bodyText: 'Rewritten' }))] },
    });

    expect(storedDay3()).toMatchObject({ bodyText: 'Rewritten', isRead: false, isRevealed: true });
  });

  it('leaves an unread day unread', () => {
    seedSeries({}, { currentDay: 3 });

    applyPulledUserData({
      timestamp: NOW,
      changes: {
        devotionals: [pulled(seriesRow(3, SERVER_AT))],
        devotional_days: [pulled(dayRow({ isRead: false }))],
      },
    });

    expect(storedSeries().currentDay).toBe(3);
    expect(storedDay3()).toMatchObject({ isRead: false, bodyText: 'Body 3' });
    expect(peekSyncOutbox()).toEqual([]);
  });
});
