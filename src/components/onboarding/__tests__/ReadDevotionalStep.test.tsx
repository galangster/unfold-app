import React from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { Button } from '@/components/ui/Button';
import { DarkColors } from '@/constants/colors';
import { authenticatedFetch } from '@/lib/device-credential';
import { mmkvStorage } from '@/lib/mmkv-storage';
import { peekSyncOutbox, resetDrainStateForTesting, OUTBOX_KEY } from '@/lib/sync-outbox';
import { useUnfoldStore } from '@/lib/store';
import { ReadDevotionalStep } from '../ReadDevotionalStep';

jest.mock('react-native-reanimated', () => ({ __esModule: true, default: { View: jest.requireActual('react-native').View } }));
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ reducedMotion: false }) }));
jest.mock('@/constants/animations', () => ({ beat: (n: number) => n }));
jest.mock('@/lib/arrive', () => ({ Arrive: { tell: () => undefined } }));
jest.mock('@/components/ui/Button', () => ({ Button: () => null }));
jest.mock('@/components/ui/Spinner', () => ({ Spinner: () => null }));
jest.mock('@/components/ui/AppText', () => ({ AppText: () => null }));
jest.mock('@/components/reading/DevotionalContent', () => ({ DevotionalContent: () => null }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('uuid', () => ({ v4: jest.fn(() => 'uuid'), v5: jest.fn((value: string) => value) }));
jest.mock('@react-native-community/netinfo', () => ({ addEventListener: jest.fn(() => jest.fn()) }));
jest.mock('@/lib/bug-logger', () => ({ logBugError: jest.fn(), logBugEvent: jest.fn() }));
jest.mock('@/lib/logger', () => ({ logger: { log: jest.fn(), warn: jest.fn(), error: jest.fn() } }));
jest.mock('@/lib/api-config', () => ({
  PRIMARY_BACKEND_URL: 'https://example.test',
  getAuthHeaders: jest.fn(async () => ({})),
}));
jest.mock('@/lib/device-credential', () => ({ authenticatedFetch: jest.fn() }));
jest.mock('@/lib/mmkv-storage', () => {
  const store = new Map<string, string>();
  return {
    mmkvStorage: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => { store.set(key, value); },
      removeItem: (key: string) => { store.delete(key); },
    },
    getDeviceId: () => 'test-device',
    getSharedEncryptionKey: () => 'test-key',
    isRecoverySession: () => false,
  };
});

const ID = 'onboarding-sample-test-device';
const DAY_ID = `day-${ID}-1`;
const READING = {
  dayNumber: 1,
  title: 'A quiet start',
  scriptureReference: 'Psalm 46:10',
  scriptureText: 'Be still, and know that I am God.',
  bodyText: 'An example reading.',
};

describe('finishing the first reading in setup', () => {
  let tree: ReactTestRenderer;
  const push = jest.mocked(authenticatedFetch);
  const onComplete = jest.fn();

  const sentRows = (table: string) => push.mock.calls.flatMap(([, init]) => (
    (JSON.parse(String(init?.body)) as { changes: { table: string; id: string; data: Record<string, unknown> }[] }).changes
  )).filter((change) => change.table === table);
  const queuedDay = () => peekSyncOutbox().find((change) => change.table === 'devotional_days');
  const storedDay = () => useUnfoldStore.getState().devotionals.find((row) => row.id === ID)?.days[0];

  const finish = async () => {
    await act(async () => { tree.root.findByType(Button).props.onPress(); });
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    mmkvStorage.removeItem(OUTBOX_KEY);
    resetDrainStateForTesting();
    useUnfoldStore.setState({ devotionals: [], currentDevotionalId: null });
    await act(async () => {
      tree = create(
        <ReadDevotionalStep devotionalDay={READING} devotionalId={ID} colors={DarkColors} onComplete={onComplete} />,
      );
    });
  });
  afterEach(() => act(() => tree.unmount()));

  it('sends the finished day to the server with the read time the phone keeps', async () => {
    push.mockImplementation(async (_url, init) => {
      const { changes } = JSON.parse(String(init?.body)) as { changes: { table: string; id: string }[] };
      const results = changes.map(({ table, id }) => ({
        table, id, requestedId: id, status: 'accepted', serverUpdatedAt: new Date().toISOString(),
      }));
      return { ok: true, json: async () => ({ results }) } as Response;
    });
    await finish();

    expect(storedDay()).toMatchObject({ isRead: true, readAt: expect.any(String) });
    expect(sentRows('devotional_days')).toEqual([expect.objectContaining({
      id: DAY_ID,
      data: expect.objectContaining({ devotionalId: ID, dayNumber: 1, isRead: true, readAt: storedDay()?.readAt }),
    })]);
    expect(queuedDay()).toBeUndefined();
    // Never on to day 2 of one: a pull would bring that back and pause the series.
    expect(sentRows('devotionals').map((change) => change.data.currentDay)).toEqual([1]);
  });

  it('goes on at once and keeps the read queued when the push fails', async () => {
    push.mockRejectedValue(new Error('offline'));
    await finish();

    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(queuedDay()).toMatchObject({ id: DAY_ID, data: { isRead: true } });
  });

  it('does not send the read again, or move its time, when the step is finished twice', async () => {
    push.mockRejectedValue(new Error('offline'));
    await finish();
    const readAt = storedDay()?.readAt;
    await finish();

    expect(sentRows('devotional_days')).toHaveLength(1);
    expect(storedDay()?.readAt).toBe(readAt);
    expect(onComplete).toHaveBeenCalledTimes(2);
  });
});
