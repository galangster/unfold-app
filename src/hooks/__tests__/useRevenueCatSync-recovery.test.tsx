import React from 'react';
import { AppState } from 'react-native';

const renderer = jest.requireActual('react-test-renderer');
const { act } = renderer;

let mockResolved = false;
let mockNetworkListener: ((state: { isConnected: boolean; isInternetReachable: boolean | null }) => void) | null = null;
const mockUnsubscribeNetwork = jest.fn();
const mockUpdateUser = jest.fn();

jest.mock('@react-native-community/netinfo', () => ({
  __esModule: true,
  default: {
    addEventListener: (listener: typeof mockNetworkListener) => {
      mockNetworkListener = listener;
      return mockUnsubscribeNetwork;
    },
  },
}));
jest.mock('@tanstack/react-query', () => {
  const client = { prefetchQuery: jest.fn(() => Promise.resolve()), getQueryData: jest.fn(() => undefined) };
  return { useQueryClient: () => client };
});
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('@/lib/store', () => {
  const state = { updateUser: (...args: unknown[]) => mockUpdateUser(...args), user: null, devotionals: [] };
  return {
    useUnfoldStore: Object.assign((selector: (s: typeof state) => unknown) => selector(state), { getState: () => state }),
  };
});
jest.mock('@/lib/ui-state', () => ({
  useUIState: {
    getState: () => ({
      pendingPaywallGrant: null,
      revenueCatResolved: mockResolved,
      setRevenueCatResolved: () => { mockResolved = true; },
      clearRevenueCatResolved: () => { mockResolved = false; },
    }),
  },
}));
jest.mock('@/lib/revenuecatClient', () => ({
  addCustomerInfoUpdateListener: jest.fn(async () => ({ ok: false })),
  getCustomerInfo: jest.fn(),
  getOfferings: jest.fn(async () => ({ ok: false })),
  hasRevenueCatConfigurationAttemptFailed: () => false,
  isRevenueCatEnabled: () => true,
  isRevenueCatIdentityVerified: () => true,
  retryRevenueCatIdentitySync: jest.fn(async () => true),
  subscribeRevenueCatIdentityEpoch: () => () => undefined,
  subscribeRevenueCatIdentityVerified: () => () => undefined,
}));
jest.mock('@/lib/auto-trial-exit', () => ({ resolveLaterEntryExit: jest.fn(), resolveVerifiedEntitlementExit: jest.fn() }));
jest.mock('@/lib/notification-ask', () => ({ requestLaterEntryNotifyAsk: jest.fn() }));
jest.mock('@/lib/trial-notification', () => ({ syncTrialEndingNotification: jest.fn() }));
jest.mock('@/lib/listener-registration', () => ({
  createSingleListenerGuard: () => ({ ensure: jest.fn(async () => undefined), dispose: jest.fn() }),
}));
jest.mock('@/lib/sync-session-fence', () => ({
  isLocalResetInProgress: () => false,
  subscribeLocalResetIdle: () => () => undefined,
}));
jest.mock('@/lib/logger', () => ({ logger: { log: jest.fn() } }));

import { REVENUECAT_RECOVERY_DELAYS_MS, useRevenueCatSync } from '../useRevenueCatSync';
import { getCustomerInfo } from '@/lib/revenuecatClient';

const check = getCustomerInfo as jest.Mock;
const FAILED = { ok: false, reason: 'sdk_error' };
const PREMIUM = { ok: true, data: { entitlements: { active: { 'Unfold Premium': {} } } } };
const ONLINE = { isConnected: true, isInternetReachable: true };
const OFFLINE = { isConnected: false, isInternetReachable: false };

function Probe() {
  useRevenueCatSync();
  return null;
}

let tree: { unmount: () => void } | null = null;
const flush = () => act(async () => { for (let i = 0; i < 10; i += 1) await Promise.resolve(); });
const mount = async () => {
  await act(async () => { tree = renderer.create(<Probe />); });
  await flush();
};
const wait = async (ms: number) => {
  await act(async () => { jest.advanceTimersByTime(ms); });
  await flush();
};
const network = async (state: typeof ONLINE) => {
  await act(async () => { mockNetworkListener?.(state); });
  await flush();
};

describe('useRevenueCatSync recovery while the app stays open', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    mockResolved = false;
    mockNetworkListener = null;
    check.mockResolvedValue(FAILED);
    jest.spyOn(AppState, 'addEventListener').mockReturnValue({ remove: jest.fn() } as never);
  });
  afterEach(() => {
    act(() => tree?.unmount());
    tree = null;
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('checks again when the network comes back', async () => {
    await mount();
    await network(OFFLINE);
    expect(check).toHaveBeenCalledTimes(1);

    check.mockResolvedValue(PREMIUM);
    await network(ONLINE);
    expect(check).toHaveBeenCalledTimes(2);
    expect(mockUpdateUser).toHaveBeenCalledWith({ isPremium: true });
    expect(mockResolved).toBe(true);
  });

  it('checks again on its own after a failure that was not the network', async () => {
    await mount();
    await network(ONLINE);
    expect(check).toHaveBeenCalledTimes(1);

    check.mockResolvedValue(PREMIUM);
    await wait(REVENUECAT_RECOVERY_DELAYS_MS[0]);
    expect(mockResolved).toBe(true);

    await wait(3_600_000);
    expect(check).toHaveBeenCalledTimes(2);
  });

  it('stops after a few failures and never guesses an answer', async () => {
    await mount();
    for (const delay of REVENUECAT_RECOVERY_DELAYS_MS) await wait(delay);
    expect(check).toHaveBeenCalledTimes(1 + REVENUECAT_RECOVERY_DELAYS_MS.length);

    await wait(3_600_000);
    expect(check).toHaveBeenCalledTimes(1 + REVENUECAT_RECOVERY_DELAYS_MS.length);
    expect(mockResolved).toBe(false);
    expect(mockUpdateUser).not.toHaveBeenCalled();
  });

  it('leaves an answered session alone', async () => {
    check.mockResolvedValue(PREMIUM);
    await mount();
    await network(OFFLINE);
    await network(ONLINE);
    await wait(3_600_000);
    expect(check).toHaveBeenCalledTimes(1);
  });

  it('stops when it unmounts', async () => {
    await mount();
    act(() => tree?.unmount());
    tree = null;
    await wait(3_600_000);
    expect(check).toHaveBeenCalledTimes(1);
    expect(mockUnsubscribeNetwork).toHaveBeenCalledTimes(1);
  });
});
