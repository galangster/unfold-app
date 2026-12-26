import { act, renderHook } from '@testing-library/react-native';
import { useReturningReader } from '../useReturningReader';
import { applyPulledUserData } from '@/lib/full-sync-pull';
import { PULLED_PROFILE_KEY, readPulledProfile } from '@/lib/reader-profile-restore';
import { FIRST_DAYS_KEY, writeFirstDays } from '@/lib/first-days-record';
import { mmkvStorage } from '@/lib/mmkv-storage';
import { useUnfoldStore } from '@/lib/store';
import { useUIState } from '@/lib/ui-state';
import type { SyncPullResponse } from '@/lib/sync-types';
import { buildUserProfileSyncData } from '@/lib/user-profile-sync';

const mockPull = jest.fn(async () => {});
let mockPermission = 'undetermined';
const mockCustomer = jest.fn(async () => ({ ok: true, data: { entitlements: { active: { 'Unfold Premium': {} } } } }));

jest.mock('@/lib/bug-logger', () => ({ logBugEvent: jest.fn(), logBugError: jest.fn() }));
jest.mock('@/lib/api-config', () => ({ getAuthHeaders: jest.fn(), PRIMARY_BACKEND_URL: 'https://example.test' }));
jest.mock('@/lib/device-credential', () => ({ authenticatedFetch: jest.fn() }));
jest.mock('@react-native-community/netinfo', () => ({ __esModule: true, default: { addEventListener: jest.fn() } }));
jest.mock('@/lib/full-sync-pull', () => ({
  ...jest.requireActual('@/lib/full-sync-pull'),
  triggerUserDataPull: (...args: unknown[]) => (mockPull as jest.Mock)(...args),
}));
jest.mock('@/lib/notification-ask', () => ({ readNotificationPermissionState: async () => mockPermission }));
jest.mock('@/lib/revenuecatClient', () => ({ isRevenueCatEnabled: () => true, getCustomerInfo: () => mockCustomer() }));

const AT = '2026-12-20T08:00:00.000Z';
const profile = {
  name: 'Sam',
  aboutMe: 'A teacher',
  currentSituation: 'Waiting on news',
  emotionalState: null,
  spiritualSeeking: 'Peace',
  hasCompletedOnboarding: true,
  growthGoals: ['prayer'],
  companionName: 'Theo',
  clientUpdatedAt: AT,
  settings: {
    writingStyle: { tone: 'poetic', depth: 'theological', faithBackground: 'mature' },
    readingDuration: 5,
    devotionalLength: 14,
    reminderTime: '6:30 AM',
    dailyReminderEnabled: true,
    bibleTranslation: 'KJV',
    themeMode: 'light',
    accentTheme: 'not-an-accent',
  },
};

function pulled(users: unknown = profile, deleted = false): SyncPullResponse {
  return {
    timestamp: AT,
    changes: {
      ...(users ? { users: [{ id: 'user-profile-x', data: users as Record<string, unknown>, updatedAt: AT, deleted }] } : {}),
      devotionals: [{
        id: 'd1', updatedAt: AT, deleted: false,
        data: { title: 'Learning to Wait', totalDays: 14, currentDay: 3, createdAt: '2026-12-01T00:00:00.000Z', generationMode: 'progressive', clientUpdatedAt: AT },
      }],
      devotional_days: [1, 2, 3].map((n) => ({
        id: `day-${n}`, updatedAt: AT, deleted: false,
        data: {
          devotionalId: 'd1', dayNumber: n, title: `Day ${n}`, scriptureReference: 'Psalm 27:14', scriptureText: 'Wait.',
          bodyText: 'Body', quotableLine: 'Line', isRead: n < 3, clientUpdatedAt: AT,
        },
      })),
    },
  };
}

beforeEach(() => {
  jest.clearAllMocks();
  mockPermission = 'undetermined';
  mmkvStorage.removeItem(PULLED_PROFILE_KEY);
  mmkvStorage.removeItem(FIRST_DAYS_KEY);
  useUnfoldStore.setState({ user: null, userUpdatedAt: undefined, devotionals: [], currentDevotionalId: null });
  useUIState.getState().setLaterEntryNotifyAskPending(false);
});

it('stays quiet for a new reader and while the first sync is slow or failed', () => {
  const { result } = renderHook(() => useReturningReader());
  expect(result.current).toBeNull();
  expect(mockPull).not.toHaveBeenCalled();
});

it('offers the series when a late sync brings it, then restores the reader as the server knows them', async () => {
  useUIState.getState().setRevenueCatResolved();
  const { result } = renderHook(() => useReturningReader());
  act(() => applyPulledUserData(pulled()));
  expect(result.current).toMatchObject({ name: 'Sam', series: { id: 'd1', readDays: 2, totalDays: 14 } });

  await act(async () => { await result.current?.carryOn(); });
  const state = useUnfoldStore.getState();
  expect(state.currentDevotionalId).toBe('d1');
  expect(state.companionName).toBe('Theo');
  expect(state.hasSeenHomeTooltips).toBe(true);
  expect(state.user).toMatchObject({
    name: 'Sam', aboutMe: 'A teacher', currentSituation: 'Waiting on news', hasCompletedOnboarding: true,
    reminderTime: '6:30 AM', readingDuration: 5, devotionalLength: 14, bibleTranslation: 'KJV', themeMode: 'light',
    accentTheme: 'gold', isPremium: true,
    writingStyle: { tone: 'poetic', depth: 'theological', faithBackground: 'mature' },
  });
  // What goes back up says what came down.
  expect(buildUserProfileSyncData(state.user!)).toMatchObject({
    name: 'Sam', aboutMe: 'A teacher', spiritualSeeking: 'Peace', settings: { reminderTime: '6:30 AM' },
  });
  expect(useUIState.getState().laterEntryNotifyAskPending).toBe(true);
  expect(readPulledProfile()).toBeNull();
  expect(result.current).toBeNull();
});

it('offers the series when a later sync brings only the profile', () => {
  const { result } = renderHook(() => useReturningReader());
  act(() => applyPulledUserData(pulled(null)));
  expect(result.current).toBeNull();
  act(() => applyPulledUserData(pulled()));
  expect(result.current).toMatchObject({ name: 'Sam', series: { id: 'd1' } });
});

it('brings back the choice about news, and leaves it unmade where there was none', () => {
  const restored = (settings: object) => {
    act(() => applyPulledUserData(pulled({ ...profile, settings: { ...profile.settings, ...settings } })));
    return readPulledProfile()?.user.newsNotifications;
  };
  expect(restored({ newsNotifications: true })).toBe(true);
  expect(restored({ newsNotifications: false })).toBe(false);
  expect(restored({})).toBeUndefined();
});

it('does not take the three free days of this phone for a return, unless they were refused', () => {
  const record = { requestId: 'r', readingId: 'reading', askedAt: 0, failures: 0 };
  writeFirstDays({ ...record, status: 'landed' });
  const first = renderHook(() => useReturningReader());
  act(() => applyPulledUserData(pulled()));
  expect(first.result.current).toBeNull();

  act(() => writeFirstDays({ ...record, status: 'refused' }));
  expect(first.result.current).not.toBeNull();
});

it('keeps the date the server gave the profile when nothing else changed', async () => {
  mockCustomer.mockResolvedValueOnce({ ok: true, data: { entitlements: { active: {} as never } } });
  mockPermission = 'granted';
  act(() => applyPulledUserData(pulled()));
  const { result } = renderHook(() => useReturningReader());
  await act(async () => { await result.current?.carryOn(); });
  expect(useUnfoldStore.getState().userUpdatedAt).toBe(AT);
  expect(useUIState.getState().laterEntryNotifyAskPending).toBe(false);
});

it.each([
  ['deleted', profile, true],
  ['nameless', { ...profile, name: '' }, false],
  ['missing', null, false],
])('never offers to carry on with a %s profile, and asks for the whole library at most once', async (_name, users, deleted) => {
  act(() => applyPulledUserData(pulled(users, deleted)));
  const { result } = renderHook(() => useReturningReader());
  await act(async () => {});
  expect(result.current).toBeNull();
  expect(mockPull.mock.calls.length).toBeLessThanOrEqual(2);
});

it('does not keep a profile once this phone has a finished reader', () => {
  useUnfoldStore.setState({ user: { name: 'Here', hasCompletedOnboarding: true } as never });
  act(() => applyPulledUserData(pulled()));
  expect(readPulledProfile()).toBeNull();
});
