/**
 * A ready push can reach a device before the series it names. The reveal
 * pulls that series once before it sends the reader to Today.
 */
import React from 'react';

// react-test-renderer types are not installed in this app; keep this aligned
// with the existing component-test pattern.
const renderer = require('react-test-renderer');
const { act } = renderer;

const mockRouterReplace = jest.fn();
let mockRevealParams: Record<string, string> = {};

jest.mock('expo-router', () => ({
  useRouter: () => ({ replace: mockRouterReplace, push: jest.fn() }),
  useLocalSearchParams: () => mockRevealParams,
}));

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(),
  notificationAsync: jest.fn(),
  selectionAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success' },
}));

// The scenes have tests of their own (components/reveal). Here a button opens the day.
jest.mock('@/components/reveal/RevealOpening', () => {
  // Bracket access keeps the NativeWind transform off this factory.
  const mockReact = require('react');
  return {
    PlainWords: () => null,
    RevealOpening: ({ onOpen, onOpened }: { onOpen: () => void; onOpened: (picture: unknown) => void }) => (
      mockReact['createElement']('reveal-opening', { accessibilityLabel: "Reveal today's reading", onPress: () => { onOpen(); onOpened(mockPicture); } })
    ),
  };
});
let mockPicture: string | null = null;
const mockBeginHandoff = jest.fn((_picture: unknown, show: () => void) => { mockShow = show; return 'reveal-1'; });
let mockShow = () => {};
jest.mock('@/lib/reveal-handoff', () => ({ beginRevealHandoff: (picture: unknown, show: () => void) => mockBeginHandoff(picture, show) }));
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ reducedMotion: true }) }));
jest.mock('@/lib/theme', () => ({
  useTheme: () => ({
    colors: new Proxy({}, { get: (_target, prop) => (typeof prop === 'string' ? '#888888' : undefined) }),
    isDark: true,
  }),
}));
jest.mock('@/lib/day-unlock-telemetry', () => ({ reportReadyPushForLockedDay: jest.fn() }));
// The reveal pulls a series it does not hold; the sync module reads the app version.
jest.mock('expo-application', () => ({ nativeApplicationVersion: '1.0.0', nativeBuildVersion: '1' }));
jest.mock('@/lib/logger', () => ({ logger: { log: jest.fn(), warn: jest.fn(), error: jest.fn() } }));
jest.mock('@/lib/bug-logger', () => ({ logBugError: jest.fn(), logBugEvent: jest.fn() }));
jest.mock('@/lib/mmkv-storage', () => {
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

const mockPullDevotionalContent = jest.fn();
const mockCommitDevotionalPullCursor = jest.fn();
const mockFlushStore = jest.fn(async () => true);
jest.mock('@/lib/store', () => ({
  ...jest.requireActual('@/lib/store'),
  flushUnfoldStorePersistAsync: () => mockFlushStore(),
}));
jest.mock('@/lib/devotional-sync-pull', () => ({
  ...jest.requireActual('@/lib/devotional-sync-pull'),
  pullDevotionalContent: (...args: unknown[]) => mockPullDevotionalContent(...args),
  commitDevotionalPullCursor: (...args: unknown[]) => mockCommitDevotionalPullCursor(...args),
}));

/* eslint-disable import/first -- imports must run after the module mocks are registered. */
import RevealScreen from '../../app/reveal';
import { useUnfoldStore, type Devotional } from '@/lib/store';
import { REVEAL_SERIES_PULL_TIMEOUT_MS } from '@/lib/reveal-params';
import { mmkvStorage } from '@/lib/mmkv-storage';
import { OUTBOX_KEY } from '@/lib/sync-outbox';
/* eslint-enable import/first */

const LOCAL_ID = 'local-series';
const PULLED_ID = 'other-device-series';
const NOW = '2026-10-09T08:00:00.000Z';

const localSeries = {
  id: LOCAL_ID,
  title: 'Series here',
  totalDays: 7,
  currentDay: 1,
  createdAt: NOW,
  seriesStartDate: NOW,
  updatedAt: NOW,
  generationMode: 'progressive',
  userContext: { name: '', aboutMe: '', currentSituation: '', emotionalState: '' },
  days: [],
} as unknown as Devotional;

// What the server holds: the series another device started, with Day 1.
function pulledSeries() {
  return {
    devotional: {
      id: PULLED_ID,
      title: 'Series from the other device',
      totalDays: 7,
      currentDay: 1,
      createdAt: NOW,
      seriesStartDate: NOW,
      updatedAt: NOW,
      generationMode: 'progressive' as const,
    },
    days: [{
      id: `${PULLED_ID}-day-1`,
      devotionalId: PULLED_ID,
      dayNumber: 1,
      title: 'Day 1',
      scriptureReference: 'Psalm 23',
      scriptureText: 'x',
      bodyText: 'x',
      quotableLine: 'x',
      isRead: false,
    }],
    timestamp: NOW,
  };
}

// A pull that also carries the account's series rows.
function pulledWithSeries(rows: {
  id: string;
  createdAt: string;
  archivedAt?: string | null;
  archivedStateAt?: string;
  generationMode?: 'progressive' | 'batch';
}[]) {
  // The pulled series started after the one here (a pulled shell dates
  // itself by its start).
  const pulled = pulledSeries();
  pulled.devotional.createdAt = '2026-10-09T09:00:00.000Z';
  pulled.devotional.seriesStartDate = '2026-10-09T09:00:00.000Z';
  return {
    ...pulled,
    canonicalSeries: rows.map((row) => ({ generationMode: 'progressive' as const, ...row, updatedAt: row.createdAt })),
  };
}

function nothingPulled() {
  return { days: [], timestamp: NOW };
}

async function settle() {
  await act(async () => {
    for (let i = 0; i < 6; i++) await Promise.resolve();
  });
}

let tree: any = null;

async function openReadyPush(devotionalId: string, dayNumber = '1') {
  mockRevealParams = {
    devotionalId,
    dayNumber,
    seriesTitle: 'Series from the other device',
    dayTitle: 'Day 1',
    totalDays: '7',
  };
  await act(async () => { tree = renderer.create(<RevealScreen />); });
  await settle();
}

function canOpen(): boolean {
  return tree.root.findAllByType('reveal-opening').length > 0;
}

function pressReveal() {
  act(() => tree.root.findByProps({ accessibilityLabel: "Reveal today's reading" }).props.onPress());
}

describe('reveal for a series this device does not hold yet', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockFlushStore.mockImplementation(async () => true);
    useUnfoldStore.getState().reset();
    useUnfoldStore.setState({ devotionals: [localSeries], currentDevotionalId: LOCAL_ID, resumeContext: null });
  });

  afterEach(() => {
    if (tree) act(() => tree.unmount());
    tree = null;
  });

  it('pulls the series and opens its reading', async () => {
    let resolvePull: (value: ReturnType<typeof pulledSeries>) => void = () => {};
    mockPullDevotionalContent.mockImplementation(() => new Promise((resolve) => { resolvePull = resolve; }));
    await openReadyPush(PULLED_ID);

    expect(mockPullDevotionalContent).toHaveBeenCalledTimes(1);
    expect(mockPullDevotionalContent).toHaveBeenCalledWith(PULLED_ID, { timeoutMs: REVEAL_SERIES_PULL_TIMEOUT_MS });
    // Nothing opens while the pull is out.
    expect(canOpen()).toBe(false);
    expect(mockRouterReplace).not.toHaveBeenCalled();

    await act(async () => { resolvePull(pulledSeries()); });
    await settle();
    expect(useUnfoldStore.getState().devotionals.some((row) => row.id === PULLED_ID)).toBe(true);
    expect(mockCommitDevotionalPullCursor).toHaveBeenCalledTimes(1);
    expect(mockRouterReplace).not.toHaveBeenCalled();

    pressReveal();
    expect(mockRouterReplace).toHaveBeenCalledTimes(1);
    expect(mockRouterReplace.mock.calls[0][0]).toEqual(expect.objectContaining({
      pathname: '/(tabs)/(today)/reading',
      params: expect.objectContaining({ devotionalId: PULLED_ID, dayNumber: '1' }),
    }));
  });

  it('holds the picture of the reading over the window while the screens change', async () => {
    mockPullDevotionalContent.mockResolvedValueOnce(pulledSeries());
    await openReadyPush(PULLED_ID);
    mockPicture = 'page';
    try {
      pressReveal();
    } finally {
      mockPicture = null;
    }
    expect(mockBeginHandoff).toHaveBeenCalledTimes(1);
    expect(mockRouterReplace).not.toHaveBeenCalled();
    act(() => mockShow());
    expect(mockRouterReplace.mock.calls[0][0].params).toEqual(expect.objectContaining({ devotionalId: PULLED_ID, bookOpening: 'reveal-1' }));
  });

  it('makes the pulled series current only when the server would pick it', async () => {
    // The pull brings a series newer than the one here: it is the winner.
    mockPullDevotionalContent.mockResolvedValueOnce(pulledWithSeries([
      { id: LOCAL_ID, createdAt: NOW },
      { id: PULLED_ID, createdAt: '2026-10-09T09:00:00.000Z' },
    ]));
    await openReadyPush(PULLED_ID);
    pressReveal();
    expect(useUnfoldStore.getState().currentDevotionalId).toBe(PULLED_ID);
    expect(mockRouterReplace.mock.calls[0][0].params.readOnly).toBeUndefined();
    act(() => tree.unmount());
    tree = null;

    // An older push: the account has a newer series this device lacks, so the
    // pulled one opens read-only and Today keeps its series.
    jest.clearAllMocks();
    useUnfoldStore.setState({ devotionals: [localSeries], currentDevotionalId: LOCAL_ID, resumeContext: null });
    mockPullDevotionalContent.mockResolvedValueOnce(pulledWithSeries([
      { id: LOCAL_ID, createdAt: NOW },
      { id: PULLED_ID, createdAt: '2026-10-09T09:00:00.000Z' },
      { id: 'newest-series', createdAt: '2026-10-09T10:00:00.000Z' },
    ]));
    await openReadyPush(PULLED_ID);
    pressReveal();
    expect(useUnfoldStore.getState().currentDevotionalId).toBe(LOCAL_ID);
    expect(mockRouterReplace.mock.calls[0][0]).toEqual({
      pathname: '/(tabs)/(today)/reading',
      params: { devotionalId: PULLED_ID, dayNumber: '1', readOnly: '1' },
    });
  });

  it('keeps Today on a held series that was resumed elsewhere after the pushed one began', async () => {
    // This device holds a paused series. Another device resumed it after the
    // pushed series started; only the pull carries that newer clock.
    const paused = {
      ...localSeries,
      id: 'paused-series',
      createdAt: '2026-10-08T06:00:00.000Z',
      seriesStartDate: '2026-10-08T06:00:00.000Z',
      archivedAt: '2026-10-08T07:00:00.000Z',
      archivedStateAt: '2026-10-08T07:00:00.000Z',
    } as unknown as Devotional;
    useUnfoldStore.setState({ devotionals: [localSeries, paused], currentDevotionalId: LOCAL_ID, resumeContext: null });
    mockPullDevotionalContent.mockResolvedValueOnce(pulledWithSeries([
      { id: LOCAL_ID, createdAt: NOW },
      { id: PULLED_ID, createdAt: '2026-10-09T09:00:00.000Z' },
      { id: 'paused-series', createdAt: '2026-10-08T06:00:00.000Z', archivedAt: null, archivedStateAt: '2026-10-09T10:00:00.000Z' },
    ]));
    await openReadyPush(PULLED_ID);
    pressReveal();

    expect(useUnfoldStore.getState().currentDevotionalId).toBe(LOCAL_ID);
    expect(mockRouterReplace.mock.calls[0][0].params.readOnly).toBe('1');
  });

  // 2026-10-09 release audit: a newer series this device holds was archived
  // on another device. Only the pull carries that clock, and this pull does
  // not end the current series, so the local copy stays live.
  // A series this device archived blocks while its archive waits in the
  // outbox: the server still writes days for its live copy.
  it('keeps the current series when a newer series archived here has not reached the server', async () => {
    const archivedHere = {
      ...localSeries,
      id: 'archived-here',
      createdAt: '2026-10-09T10:00:00.000Z',
      seriesStartDate: '2026-10-09T10:00:00.000Z',
      archivedAt: '2026-10-09T11:00:00.000Z',
      archivedStateAt: '2026-10-09T11:00:00.000Z',
    } as unknown as Devotional;
    useUnfoldStore.setState({ devotionals: [localSeries, archivedHere], currentDevotionalId: LOCAL_ID, resumeContext: null });
    mmkvStorage.setItem(OUTBOX_KEY, JSON.stringify([{
      table: 'devotionals',
      id: 'archived-here',
      data: { id: 'archived-here', archivedAt: '2026-10-09T11:00:00.000Z', archivedStateAt: '2026-10-09T11:00:00.000Z' },
      clientUpdatedAt: '2026-10-09T11:00:00.000Z',
      deleted: false,
    }]));
    mockPullDevotionalContent.mockResolvedValueOnce(pulledWithSeries([
      { id: LOCAL_ID, createdAt: NOW },
      { id: PULLED_ID, createdAt: '2026-10-09T09:00:00.000Z' },
      { id: 'archived-here', createdAt: '2026-10-09T10:00:00.000Z', archivedStateAt: '2026-10-09T10:00:00.000Z' },
    ]));
    try {
      await openReadyPush(PULLED_ID);
      pressReveal();
    } finally {
      mmkvStorage.removeItem(OUTBOX_KEY);
    }

    expect(useUnfoldStore.getState().currentDevotionalId).toBe(LOCAL_ID);
  });

  it('opens the pushed series when a newer series held here was archived elsewhere', async () => {
    const endedElsewhere = {
      ...localSeries,
      id: 'ended-elsewhere',
      createdAt: '2026-10-09T10:00:00.000Z',
      seriesStartDate: '2026-10-09T10:00:00.000Z',
    } as unknown as Devotional;
    useUnfoldStore.setState({ devotionals: [localSeries, endedElsewhere], currentDevotionalId: LOCAL_ID, resumeContext: null });
    mockPullDevotionalContent.mockResolvedValueOnce(pulledWithSeries([
      { id: LOCAL_ID, createdAt: NOW },
      { id: PULLED_ID, createdAt: '2026-10-09T09:00:00.000Z' },
      {
        id: 'ended-elsewhere',
        createdAt: '2026-10-09T10:00:00.000Z',
        archivedAt: '2026-10-09T11:00:00.000Z',
        archivedStateAt: '2026-10-09T11:00:00.000Z',
      },
    ]));
    await openReadyPush(PULLED_ID);
    pressReveal();

    expect(useUnfoldStore.getState().currentDevotionalId).toBe(PULLED_ID);
    expect(mockRouterReplace.mock.calls[0][0].params.readOnly).toBeUndefined();
  });

  it('keeps the pulled rows when saving the pull fails', async () => {
    mockFlushStore.mockImplementation(async () => { throw new Error('disk full'); });
    mockPullDevotionalContent.mockResolvedValueOnce(pulledWithSeries([
      { id: LOCAL_ID, createdAt: NOW },
      { id: PULLED_ID, createdAt: '2026-10-09T09:00:00.000Z' },
      { id: 'newest-series', createdAt: '2026-10-09T10:00:00.000Z' },
    ]));
    await openReadyPush(PULLED_ID);
    pressReveal();

    expect(mockCommitDevotionalPullCursor).not.toHaveBeenCalled();
    expect(useUnfoldStore.getState().currentDevotionalId).toBe(LOCAL_ID);
    expect(mockRouterReplace.mock.calls[0][0].params.readOnly).toBe('1');
  });

  it.each([['batch' as const], [undefined]])('judges the pushed series by the server copy (mode %s), not the shell built from it', async (generationMode) => {
    // The server holds it as a batch series, or without a mode; the shell
    // from the pull is marked progressive. Only a progressive series can
    // become current.
    mockPullDevotionalContent.mockResolvedValueOnce(pulledWithSeries([
      { id: LOCAL_ID, createdAt: NOW },
      { id: PULLED_ID, createdAt: '2026-10-09T09:00:00.000Z', generationMode },
    ]));
    await openReadyPush(PULLED_ID);
    pressReveal();

    expect(useUnfoldStore.getState().currentDevotionalId).toBe(LOCAL_ID);
    expect(mockRouterReplace.mock.calls[0][0].params.readOnly).toBe('1');
  });

  it('judges the pushed series by a newer resume a sync lands after the pull', async () => {
    // The pull saw the series paused; a full sync then lands its newer resume
    // before the reader opens the day.
    const pausedAt = '2026-10-09T10:00:00.000Z';
    const pulled = pulledWithSeries([
      { id: LOCAL_ID, createdAt: NOW },
      { id: PULLED_ID, createdAt: '2026-10-09T09:00:00.000Z', archivedAt: pausedAt, archivedStateAt: pausedAt },
    ]);
    Object.assign(pulled.devotional, { archivedAt: pausedAt, archivedStateAt: pausedAt });
    mockPullDevotionalContent.mockResolvedValueOnce(pulled);
    await openReadyPush(PULLED_ID);
    act(() => {
      useUnfoldStore.setState((state) => ({
        devotionals: state.devotionals.map((row) => (row.id === PULLED_ID
          ? { ...row, archivedAt: null, archivedStateAt: '2026-10-09T11:00:00.000Z' }
          : row)),
      }));
    });
    pressReveal();

    expect(useUnfoldStore.getState().currentDevotionalId).toBe(PULLED_ID);
    expect(mockRouterReplace.mock.calls[0][0].params.readOnly).toBeUndefined();
  });

  // 2026-10-09 release audit round 6: the delete could reach the server while
  // the pull was out, and the pull's answer then restored the series.
  it('does not pull a series this device deleted, and sends the reader to Today', async () => {
    mmkvStorage.setItem(OUTBOX_KEY, JSON.stringify([{
      table: 'devotionals',
      id: PULLED_ID,
      data: {},
      clientUpdatedAt: '2026-10-09T11:00:00.000Z',
      deleted: true,
    }]));
    try {
      await openReadyPush(PULLED_ID);
    } finally {
      mmkvStorage.removeItem(OUTBOX_KEY);
    }

    expect(mockPullDevotionalContent).not.toHaveBeenCalled();
    expect(useUnfoldStore.getState().devotionals.some((row) => row.id === PULLED_ID)).toBe(false);
    expect(mockRouterReplace.mock.calls).toEqual([['/(tabs)/(today)']]);
  });

  it('sends the reader to Today once when the pull fails or finds nothing', async () => {
    mockPullDevotionalContent.mockRejectedValueOnce(new Error('Network request failed'));
    await openReadyPush(PULLED_ID);
    expect(mockPullDevotionalContent).toHaveBeenCalledTimes(1);
    expect(mockRouterReplace.mock.calls).toEqual([['/(tabs)/(today)']]);
    act(() => tree.unmount());
    tree = null;

    jest.clearAllMocks();
    mockPullDevotionalContent.mockResolvedValueOnce(nothingPulled());
    await openReadyPush(PULLED_ID);
    expect(mockPullDevotionalContent).toHaveBeenCalledTimes(1);
    expect(mockCommitDevotionalPullCursor).toHaveBeenCalledTimes(1);
    expect(mockRouterReplace.mock.calls).toEqual([['/(tabs)/(today)']]);
  });

  it('does not pull for a series already here whose day is out of range', async () => {
    await openReadyPush(LOCAL_ID, '99');
    expect(mockPullDevotionalContent).not.toHaveBeenCalled();
    expect(mockRouterReplace.mock.calls).toEqual([['/(tabs)/(today)']]);
  });
});
