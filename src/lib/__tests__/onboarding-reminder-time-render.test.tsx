import React from 'react';
import { Dimensions, StyleSheet } from 'react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AUTO_TRIAL_INTENT_KEY } from '@/lib/auto-trial-intent';
import { STORE_KEY, saveOnboardingDraft } from '@/lib/onboarding-draft-store';
import { resetNotificationAskBaseline } from '@/lib/notification-ask';

const renderer = require('react-test-renderer');
const { act } = renderer;

const mockReplace = jest.fn();
const mockGetPermissionsAsync = jest.fn();
const mockRequestPermissionsAsync = jest.fn();
const mockRegisterPushToken = jest.fn();
const mockSubmitGenerationJob = jest.fn();
const mockMmkvStore = new Map<string, string>();

let mockOnboardingSearchParams: Record<string, string> = {};

jest.mock('@/hooks/useAccessibility', () => ({ ...jest.requireActual('@/hooks/useAccessibility'), useAccessibleAnimation: () => ({ reducedMotion: true }) }));
jest.mock('@/components/onboarding/ReturningReaderSheet', () => ({ ReturningReaderSheet: () => null }));
jest.mock('react-native-reanimated', () => {
  const { View, Text: RNText } = require('react-native');
  const chainable = () => {
    const anim: Record<string, unknown> = {};
    for (const method of ['duration', 'delay', 'easing', 'springify', 'damping', 'build']) {
      anim[method] = () => anim;
    }
    return anim;
  };
  return {
    __esModule: true,
    default: { View, Text: RNText, createAnimatedComponent: (c: unknown) => c },
    FadeIn: chainable(),
    FadeOut: chainable(),
    Easing: { bezier: () => (value: number) => value, out: () => 0, in: () => 0, inOut: () => 0, linear: 0, cubic: 0, quad: 0 },
    useReducedMotion: () => true,
    useSharedValue: (initial: unknown) => ({ value: initial }),
    useAnimatedStyle: () => ({}),
    withTiming: (v: unknown) => v,
    withRepeat: (v: unknown) => v,
    withSequence: (v: unknown) => v,
    withDelay: (_d: unknown, v: unknown) => v,
  };
});
jest.mock('react-native-gesture-handler', () => {
  const { View, TouchableOpacity } = require('react-native');
  return { Gesture: { Pan: () => ({}), Tap: () => ({}) }, GestureDetector: ({ children }: { children: unknown }) => children, TouchableOpacity, View };
});
jest.mock('react-native-safe-area-context', () => {
  const { View } = require('react-native');
  return { SafeAreaView: View, useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) };
});
jest.mock('react-native-keyboard-controller', () => {
  const { ScrollView } = require('react-native');
  return { KeyboardAwareScrollView: ScrollView, KeyboardStickyView: ScrollView };
});
jest.mock('@react-native-community/datetimepicker', () => ({ __esModule: true, default: 'DateTimePicker' }));
jest.mock('expo-router', () => ({
  useIsFocused: () => true,
  useRouter: () => ({ canGoBack: () => true, replace: (...args: unknown[]) => mockReplace(...args), back: jest.fn(), push: jest.fn() }),
  useSegments: () => [],
  useNavigation: () => ({ getState: () => ({ index: 1, routes: [] }) }),
  useLocalSearchParams: () => mockOnboardingSearchParams,
}));
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(),
  notificationAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
}));
jest.mock('expo-image', () => ({ Image: 'ExpoImage' }));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: 'LinearGradient' }));
jest.mock('expo-notifications', () => ({
  getPermissionsAsync: (...args: unknown[]) => mockGetPermissionsAsync(...args),
  requestPermissionsAsync: (...args: unknown[]) => mockRequestPermissionsAsync(...args),
}));
jest.mock('@/lib/notifications', () => ({
  requestNotificationPermissions: async () => {
    const existing = await mockGetPermissionsAsync();
    if (existing.status === 'granted') return true;
    const next = await mockRequestPermissionsAsync();
    return next.status === 'granted';
  },
}));
jest.mock('@/lib/push-notifications', () => ({
  registerPushToken: (...args: unknown[]) => mockRegisterPushToken(...args),
}));
jest.mock('@/lib/trial-notification', () => ({ syncTrialEndingNotification: jest.fn() }));
jest.mock('@/lib/auto-trial-telemetry', () => ({ trackNotificationPermissionAnswered: jest.fn() }));
jest.mock('@/lib/ui-state', () => ({
  useUIState: Object.assign(
    (selector: (s: Record<string, unknown>) => unknown) => selector({}),
    {
      getState: () => ({
        bumpNotificationPermissionEpoch: jest.fn(),
        setLaterEntryNotifyAskPending: jest.fn(),
      }),
    },
  ),
}));
jest.mock('@/lib/theme', () => ({
  AlwaysDarkTheme: ({ children }: { children: React.ReactNode }) => children,
  useTheme: () => ({ colors: { accent: '#C8A55C', text: '#F6EFE3', textMuted: '#B8AA96', background: '#111' }, isDark: true }),
}));
jest.mock('@/hooks/useOnboardingDarkColors', () => ({
  useOnboardingDarkColors: () => ({
    accent: '#C8A55C',
    background: '#111111',
    text: '#F6EFE3',
    textMuted: '#B8AA96',
    textSubtle: '#8D806D',
    textHint: '#6B5F4E',
    border: '#3A3328',
  }),
}));
const mockStoreState = {
  user: null,
  updateUser: jest.fn(),
  lifeContextDraft: null,
  setLifeContextDraft: jest.fn(),
  setUser: jest.fn(),
  setCompanionName: jest.fn(),
  addDevotional: jest.fn(),
  devotionals: [],
};
jest.mock('@/lib/store', () => ({
  useUnfoldStore: Object.assign(
    (selector: (s: typeof mockStoreState) => unknown) => selector(mockStoreState),
    { getState: () => mockStoreState },
  ),
  flushUnfoldStorePersistAsync: jest.fn(async () => undefined),
  ACCENT_THEMES: [{ id: 'gold', dark: '#C8A55C' }],
}));
jest.mock('@/lib/revenuecatClient', () => ({
  getOfferings: jest.fn(),
  purchasePackage: jest.fn(),
  isRevenueCatEnabled: () => false,
  isTrialEligibleForProduct: jest.fn(),
}));
jest.mock('@/lib/mmkv-storage', () => ({
  mmkvStorage: {
    getItem: (key: string) => mockMmkvStore.get(key) ?? null,
    setItem: (key: string, value: string) => { mockMmkvStore.set(key, value); },
    removeItem: (key: string) => { mockMmkvStore.delete(key); },
  },
  getDeviceId: () => 'device-1',
}));
jest.mock('@/lib/remote-config', () => ({
  refreshRemoteConfig: jest.fn(async () => undefined),
  awaitRemoteConfigSettled: jest.fn(async () => ({ status: 'ok' })),
  readAutoTrialSwitchSnapshot: () => ({ enabled: true, maxTrialDays: 7, fetchedAtMs: 1, reason: 'ok' }),
  readChapteredSeriesEnabled: () => false,
  hasRemoteConfigSettled: () => true,
  subscribeRemoteConfig: () => () => undefined,
}));
const mockResolveExit = jest.fn(async () => ({ kind: 'standard' }));
jest.mock('@/lib/auto-trial-exit', () => ({ resolveVerifiedEntitlementExit: () => mockResolveExit() }));
jest.mock('@/lib/device-timezone', () => ({ getDeviceTimezone: () => 'America/Chicago' }));
jest.mock('@/lib/logger', () => ({ logger: { log: jest.fn(), warn: jest.fn(), error: jest.fn() } }));
jest.mock('@/lib/review-prompt', () => ({ requestReviewOncePerVersion: jest.fn() }));
jest.mock('@/lib/voice-feature', () => ({ isVoiceCheckInsEnabled: () => false }));
jest.mock('@/lib/sentry', () => ({ addAppBreadcrumb: jest.fn(), captureAppEvent: jest.fn() }));
jest.mock('@/lib/devotional-service', () => ({
  generateAdaptiveQuestion: jest.fn(),
  generateDiagnosticQuestions: jest.fn(),
  generateMirrorBackText: jest.fn().mockResolvedValue({ content: { reflection: 'You are tired.', verse: '', verseRef: '' } }),
}));
jest.mock('@/lib/generation-api', () => ({ submitGenerationJob: (...args: unknown[]) => mockSubmitGenerationJob(...args) }));
jest.mock('@/lib/first-days', () => ({ beginFirstDays: jest.fn(), runFirstDays: jest.fn() }));
jest.mock('@/lib/generation-session', () => ({
  captureSyncSession: jest.fn(),
  isSyncSessionCurrent: () => true,
  SyncSessionInvalidatedError: class SyncSessionInvalidatedError extends Error {},
}));
jest.mock('@/components/light/LightWords', () => {
  const ReactActual = require('react');
  const { Text } = require('react-native');
  return {
    LightWords: ({ text, onArrive }: { text: string; onArrive?: () => void }) => {
      ReactActual.useEffect(() => {
        onArrive?.();
      }, [onArrive]);
      return ReactActual.createElement(Text, null, text);
    },
  };
});
jest.mock('@/components/onboarding/ThreeStepPaywall', () => ({
  ThreeStepPaywall: (props: { onDecideLater: () => void; onPurchaseSuccess: (exit: unknown) => Promise<void> }) => require('react').createElement('Paywall', props),
}));
jest.mock('@/components/companion/CompanionAvatar', () => ({ CompanionAvatar: () => null }));
jest.mock('@/components/CompanionOrb', () => ({ CompanionOrb: () => null }));
jest.mock('@/components/VoiceInputBar', () => ({ VoiceInputBar: () => null }));
jest.mock('@/components/PremiumFeatureSheet', () => ({ PremiumFeatureSheet: () => null }));
jest.mock('@/components/icons', () => new Proxy({}, { get: () => () => null }));
jest.mock('@/components/ui', () => ({ alpha: (c: string) => c }));
jest.mock('@/components/onboarding/OnboardingVoiceAnswerSheet', () => ({ OnboardingVoiceAnswerSheet: () => null }));
jest.mock('@/components/onboarding/VoiceAnswerButton', () => ({ VoiceAnswerButton: () => null }));
jest.mock('@/components/onboarding/MultiSelectPills', () => ({ MultiSelectPills: () => null }));
jest.mock('@/components/onboarding/MeetCompanion', () => ({ MeetCompanion: () => null }));
jest.mock('@/components/onboarding/DevotionalSegue', () => ({ DevotionalSegue: () => null }));
jest.mock('@/components/onboarding/ReadDevotionalStep', () => ({ ReadDevotionalStep: () => null }));
jest.mock('@/components/onboarding/OnboardingCelebration', () => ({ OnboardingCelebration: () => null }));
jest.mock('@/components/onboarding/CommitmentStep', () => ({ CommitmentStep: () => null }));
jest.mock('@/components/onboarding/WelcomeBackStep', () => ({ WelcomeBackStep: () => null }));

import OnboardingScreen from '@/app/onboarding';
import { readAutoTrialIntent } from '@/lib/auto-trial-intent';
import { PageLight } from '@/components/light/PageLight';

const INTENT_ID = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';

function purchasedIntent(overrides: Record<string, unknown> = {}) {
  return {
    version: 1,
    intentId: INTENT_ID,
    deviceId: 'device-1',
    entry: 'onboarding',
    surface: 'onboarding_paywall',
    source: 'purchase',
    simulated: false,
    trialDays: 3,
    purchasedAt: '2026-09-08T17:00:00.000Z',
    expiresAt: '2026-12-01T17:00:00.000Z',
    purchaseLocalDate: '2026-09-08',
    timeZone: 'America/Chicago',
    platform: 'ios',
    isSandbox: false,
    productIdentifier: 'unfold_premium_yearly',
    switchEnabledAtPurchase: true,
    switchFetchedAt: '2026-09-08T17:00:00.000Z',
    requestId: '11111111-2222-4333-8444-555555555555',
    status: 'purchased',
    jobId: null,
    devotionalId: null,
    createdAt: '2026-09-08T17:00:00.000Z',
    updatedAt: '2026-09-08T17:00:00.000Z',
    submittedAt: null,
    landedAt: null,
    revealedAt: null,
    completedAt: null,
    dismissedAt: null,
    failedAt: null,
    failureCode: null,
    abandonedAt: null,
    abandonReason: null,
    ...overrides,
  };
}

function seedDraft() {
  saveOnboardingDraft({
    deviceId: 'device-1',
    stepId: 'purchaseConfirmation',
    purchasedDuringOnboarding: true,
    data: {
      name: 'Ada',
      reminderTime: '8:00 AM',
    } as never,
  });
}

function findByLabel(tree: { root: { findAll: Function } }, label: string) {
  return tree.root.findAll(
    (node: { props?: { accessibilityLabel?: string; onPress?: unknown } }) =>
      node.props?.accessibilityLabel === label && typeof node.props?.onPress === 'function',
  );
}

function findText(tree: { root: { findAll: Function } }, text: string) {
  return tree.root.findAll((node: { props?: { children?: unknown } }) => node.props?.children === text);
}

async function renderOnboarding() {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { retry: false, gcTime: Infinity },
    },
  });
  let tree: { root: { findAll: Function }; update: (next: React.ReactElement) => void; unmount: () => void };
  await act(async () => {
    tree = renderer.create(
      <QueryClientProvider client={client}>
        <OnboardingScreen />
      </QueryClientProvider>,
    );
    await Promise.resolve();
  });
  return {
    tree: tree!,
    redraw: async () => {
      await act(async () => {
        tree.update(
          <QueryClientProvider client={client}>
            <OnboardingScreen />
          </QueryClientProvider>,
        );
      });
    },
    unmount: async () => {
      await act(async () => {
        tree.unmount();
        client.clear();
      });
    },
  };
}

async function settleReminderCommit() {
  await act(async () => {
    await new Promise<void>((resolve) => {
      setTimeout(resolve, 400);
    });
  });
}

describe('G2 onboarding mount abandon', () => {
  beforeEach(() => {
    mockMmkvStore.clear();
    mockReplace.mockClear();
    mockOnboardingSearchParams = {};
    mockStoreState.user = null;
    resetNotificationAskBaseline();
  });

  it('abandons an expired purchased intent at mount and asks only for the reminder', async () => {
    seedDraft();
    mockMmkvStore.set(AUTO_TRIAL_INTENT_KEY, JSON.stringify(purchasedIntent({
      expiresAt: '2026-01-01T00:00:00.000Z',
    })));

    const { tree, unmount } = await renderOnboarding();

    expect(readAutoTrialIntent()?.status).toBe('abandoned');
    expect(readAutoTrialIntent()?.abandonReason).toBe('trial_expired_before_submit');
    expect(findText(tree, 'When should the\u00A0reminder\u00A0come?').length).toBeGreaterThan(0);
    expect(mockMmkvStore.get(STORE_KEY)).toBeTruthy();
    await unmount();
  });
});

describe('G7 onboarding reminderTime render', () => {
  beforeEach(() => {
    mockMmkvStore.clear();
    mockReplace.mockClear();
    mockGetPermissionsAsync.mockReset();
    mockRequestPermissionsAsync.mockReset();
    mockRegisterPushToken.mockReset();
    mockGetPermissionsAsync.mockResolvedValue({ status: 'undetermined' });
    mockRequestPermissionsAsync.mockResolvedValue({ status: 'granted' });
    mockRegisterPushToken.mockResolvedValue('registered');
    mockOnboardingSearchParams = { startAt: 'reminderTime' };
    mockStoreState.user = null;
    resetNotificationAskBaseline();
  });

  const tap = async (tree: Awaited<ReturnType<typeof renderOnboarding>>['tree'], label: string) => {
    await act(async () => findByLabel(tree, label)[0].props.onPress());
  };

  it('asks once then replaces /generating when there is no intent', async () => {
    const { tree, unmount } = await renderOnboarding();
    await tap(tree, 'Create my series');
    await settleReminderCommit();

    expect(mockRequestPermissionsAsync).toHaveBeenCalledTimes(1);
    expect(mockReplace).toHaveBeenCalledTimes(1);
    expect(mockReplace).toHaveBeenCalledWith('/generating');
    await unmount();
  });

  it('replaces /generating after a purchased auto-trial intent', async () => {
    seedDraft();
    mockMmkvStore.set(AUTO_TRIAL_INTENT_KEY, JSON.stringify(purchasedIntent()));
    const { tree, unmount } = await renderOnboarding();
    await tap(tree, 'Create my series');
    await settleReminderCommit();

    expect(mockRequestPermissionsAsync).toHaveBeenCalledTimes(1);
    expect(mockReplace).toHaveBeenCalledTimes(1);
    expect(mockReplace).toHaveBeenCalledWith('/generating');
    await unmount();
  });

  it('only chooses the hour when one is tapped, and saves the last one', async () => {
    mockStoreState.setUser.mockClear();
    const { tree, unmount } = await renderOnboarding();
    await tap(tree, 'Midday, 12:00 PM');
    await tap(tree, 'Evening, 6:00 PM');
    await settleReminderCommit();
    expect(mockRequestPermissionsAsync).not.toHaveBeenCalled();
    expect(mockReplace).not.toHaveBeenCalled();

    await tap(tree, 'Create my series');
    await settleReminderCommit();
    expect(mockStoreState.setUser).toHaveBeenCalledWith(expect.objectContaining({ reminderTime: '6:00 PM' }));
    await unmount();
  });

  it('navigates once when "Create my series" is tapped twice', async () => {
    const { tree, unmount } = await renderOnboarding();
    const create = findByLabel(tree, 'Create my series')[0];
    await act(async () => {
      create.props.onPress();
      create.props.onPress();
    });
    await settleReminderCommit();

    expect(mockRequestPermissionsAsync).toHaveBeenCalledTimes(1);
    expect(mockReplace).toHaveBeenCalledTimes(1);
    await unmount();
  });

  it('goes on when the permission ask fails', async () => {
    mockRequestPermissionsAsync.mockReset().mockRejectedValue(new Error('no dialog'));
    const { tree, unmount } = await renderOnboarding();
    await tap(tree, 'Create my series');
    await settleReminderCommit();

    expect(mockReplace).toHaveBeenCalledWith('/generating');
    await unmount();
  });
});

describe('going on without Premium', () => {
  const press = async (tree: { root: { findAll: Function } }, label: string) => {
    await act(async () => {
      findByLabel(tree, label)[0].props.onPress();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  };
  const paywall = (tree: { root: { findAll: Function } }) => tree.root.findAll((node: { type?: unknown }) => node.type === 'Paywall');
  const decideLater = async (tree: { root: { findAll: Function } }) => {
    await act(async () => {
      await paywall(tree)[0].props.onDecideLater();
    });
  };

  beforeEach(() => {
    mockMmkvStore.clear();
    mockReplace.mockClear();
    mockStoreState.setUser.mockClear();
    mockStoreState.updateUser.mockClear();
    mockGetPermissionsAsync.mockReset().mockResolvedValue({ status: 'undetermined', canAskAgain: true });
    mockRequestPermissionsAsync.mockReset().mockResolvedValue({ status: 'granted' });
    mockRegisterPushToken.mockReset().mockResolvedValue('registered');
    mockOnboardingSearchParams = { startAt: 'threeStepPaywall' };
    mockStoreState.user = null;
    resetNotificationAskBaseline();
  });

  /** Today opens once the lights have gathered into one. */
  const lastLight = () => act(async () => { await new Promise((resolve) => setTimeout(resolve, 2000)); });

  it('asks for a reminder before Today, and saves the time picked', async () => {
    const { tree, unmount } = await renderOnboarding();
    await decideLater(tree);
    expect(mockReplace).not.toHaveBeenCalled();
    expect(mockRequestPermissionsAsync).not.toHaveBeenCalled();

    await press(tree, 'Evening, 6:00 PM');
    await press(tree, 'Remind me');

    expect(mockRequestPermissionsAsync).toHaveBeenCalledTimes(1);
    expect(mockStoreState.setUser).toHaveBeenCalledWith(expect.objectContaining({ reminderTime: '6:00 PM', dailyReminderEnabled: true }));
    await lastLight();
    expect(mockReplace.mock.calls).toEqual([['/(tabs)/(today)']]);
    await unmount();
  });

  it('takes no for an answer: no permission dialog, and the reminder is off', async () => {
    const { tree, unmount } = await renderOnboarding();
    await decideLater(tree);
    await press(tree, 'Not now');

    expect(mockRequestPermissionsAsync).not.toHaveBeenCalled();
    expect(mockStoreState.setUser).toHaveBeenCalledWith(expect.objectContaining({ dailyReminderEnabled: false }));
    await lastLight();
    expect(mockReplace.mock.calls).toEqual([['/(tabs)/(today)']]);
    await unmount();
  });

  it('goes back to the plans, which were there all along', async () => {
    const { tree, unmount } = await renderOnboarding();
    await decideLater(tree);
    // A purchase waiting on the store lives in the plans, so they must stay mounted.
    expect(paywall(tree)).toHaveLength(1);
    // The question covers the plans' light as well, up to the window's top and out to both its edges.
    const { height, width } = Dimensions.get('window');
    const [ground] = tree.root.findAll((node: { props?: { testID?: string } }) => node.props?.testID === 'reminder-ground');
    expect(StyleSheet.flatten(ground.props.style)).toMatchObject({ top: -height, bottom: 0, left: -width, right: -width, backgroundColor: '#111111' });
    await press(tree, 'Go back');
    expect(paywall(tree)).toHaveLength(1);
    expect(findByLabel(tree, 'Remind me')).toHaveLength(0);
    await unmount();
  });

  it('keeps the time picked when the page redraws behind the permission dialog', async () => {
    let answer: (value: { status: string }) => void = () => undefined;
    mockRequestPermissionsAsync.mockReturnValue(new Promise((resolve) => { answer = resolve; }));
    const { tree, unmount, redraw } = await renderOnboarding();
    await decideLater(tree);
    await press(tree, 'Evening, 6:00 PM');
    await press(tree, 'Remind me');
    await redraw();
    await act(async () => {
      answer({ status: 'granted' });
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(mockStoreState.setUser).toHaveBeenCalledWith(expect.objectContaining({ reminderTime: '6:00 PM' }));
    await unmount();
  });

  it('lets a purchase that arrives late win over the question', async () => {
    let answer: (value: { status: string }) => void = () => undefined;
    mockRequestPermissionsAsync.mockReturnValue(new Promise((resolve) => { answer = resolve; }));
    const { tree, unmount } = await renderOnboarding();
    await decideLater(tree);
    await press(tree, 'Remind me');
    await act(async () => {
      await paywall(tree)[0].props.onPurchaseSuccess({ source: 'lateGrant' });
      answer({ status: 'granted' });
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(mockStoreState.updateUser).toHaveBeenCalledWith({ isPremium: true });
    expect(findByLabel(tree, 'Remind me')).toHaveLength(0);
    expect(mockStoreState.setUser).not.toHaveBeenCalled();
    expect(mockReplace).not.toHaveBeenCalled();
    await unmount();
  });

  it('lets no tap end setup while a purchase is being checked', async () => {
    let checked: (value: { kind: string }) => void = () => undefined;
    mockResolveExit.mockReturnValueOnce(new Promise((resolve) => { checked = resolve; }));
    const { tree, unmount } = await renderOnboarding();
    await decideLater(tree);
    const notNow = findByLabel(tree, 'Not now')[0].props.onPress;
    await act(async () => { void paywall(tree)[0].props.onPurchaseSuccess({ source: 'purchase' }); });
    expect(findByLabel(tree, 'Not now')).toHaveLength(0);
    await act(async () => {
      notNow();
      checked({ kind: 'standard' });
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(mockStoreState.updateUser).toHaveBeenCalledWith({ isPremium: true });
    expect(mockReplace).not.toHaveBeenCalled();
    await unmount();
  });

  it('asks on Android before the first ask, which reports itself as refused', async () => {
    mockGetPermissionsAsync.mockResolvedValue({ status: 'denied', canAskAgain: true });
    const { tree, unmount } = await renderOnboarding();
    await decideLater(tree);
    expect(findByLabel(tree, 'Remind me').length).toBeGreaterThan(0);
    expect(mockReplace).not.toHaveBeenCalled();
    await unmount();
  });

  it('asks nothing when notifications are refused for good', async () => {
    mockGetPermissionsAsync.mockResolvedValue({ status: 'denied', canAskAgain: false });
    const { tree, unmount } = await renderOnboarding();
    await decideLater(tree);
    await lastLight();
    expect(mockReplace.mock.calls).toEqual([['/(tabs)/(today)']]);
    await unmount();
  });
});

const HOPE_QUESTION = 'When you imagine your faith 6 months from now, what’s\u00A0different?';

describe('what the reader tapped', () => {
  it('saves a tapped hope with the profile', async () => {
    mockMmkvStore.clear();
    mockStoreState.user = null;
    mockStoreState.setUser.mockClear();
    mockGetPermissionsAsync.mockReset().mockResolvedValue({ status: 'denied', canAskAgain: false });
    const picked = { name: 'Ada', reminderTime: '8:00 AM', picks: { aspiration: ['Less anxiety'], spiritualSeeking: [] } };
    saveOnboardingDraft({ deviceId: 'device-1', stepId: 'threeStepPaywall', data: picked as never });
    mockOnboardingSearchParams = {};
    const { tree, unmount } = await renderOnboarding();
    await act(async () => {
      await tree.root.findAll((node: { type?: unknown }) => node.type === 'Paywall')[0].props.onDecideLater();
    });

    expect(mockStoreState.setUser).toHaveBeenCalledWith(expect.objectContaining({ spiritualSeeking: 'Less anxiety' }));
    await unmount();
  });

  it('saves what a returning reader tapped for a new series', async () => {
    mockMmkvStore.clear();
    mockStoreState.updateUser.mockClear();
    mockGetPermissionsAsync.mockReset().mockResolvedValue({ status: 'granted' });
    mockRegisterPushToken.mockReset().mockResolvedValue('registered');
    mockStoreState.user = { name: 'Ada', hasCompletedOnboarding: true } as never;
    mockOnboardingSearchParams = { startAt: 'spiritualSeeking' };
    const { tree, unmount } = await renderOnboarding();
    await act(async () => findByLabel(tree, 'Consistent rhythm')[0].props.onPress());
    for (const label of ['Continue', 'Skip for now', 'Continue', 'Continue', 'Create my series']) {
      await act(async () => findByLabel(tree, label)[0].props.onPress());
      await settleReminderCommit();
    }

    expect(mockStoreState.updateUser).toHaveBeenCalledWith(expect.objectContaining({ spiritualSeeking: 'Consistent rhythm' }));
    mockStoreState.user = null;
    await unmount();
  });

  it.each([
    ['a hope was tapped', ['Less anxiety']],
    ['none was given', []],
  ])('asks what they hope for once in setup, when %s', async (_name, aspiration) => {
    mockMmkvStore.clear();
    mockStoreState.user = null;
    mockOnboardingSearchParams = {};
    const data = { name: 'Ada', reminderTime: '8:00 AM', picks: { aspiration, spiritualSeeking: [] } };
    saveOnboardingDraft({ deviceId: 'device-1', stepId: 'upcomingEvent', data: data as never });
    const { tree, unmount } = await renderOnboarding();
    await act(async () => {
      findByLabel(tree, 'Go back')[0].props.onPress();
      await new Promise((resolve) => setTimeout(resolve, 400));
    });

    expect(findText(tree, HOPE_QUESTION)).toHaveLength(0);
    await unmount();
  });

  it('starts "Tell me about yourself" from a tapped line', async () => {
    mockMmkvStore.clear();
    mockStoreState.user = null;
    mockOnboardingSearchParams = { startAt: 'aboutMe' };
    const { tree, unmount } = await renderOnboarding();
    await act(async () => findByLabel(tree, 'I’m a parent')[0].props.onPress());
    expect(tree.root.findAll((node: { props?: { value?: unknown } }) => node.props?.value === 'I’m a parent. ').length).toBeGreaterThan(0);
    await unmount();
  });

  it('hears the hopes that were only tapped', async () => {
    mockMmkvStore.clear();
    mockStoreState.user = null;
    mockOnboardingSearchParams = { startAt: 'aspiration' };
    mockSubmitGenerationJob.mockReset().mockResolvedValue({ jobId: 'job-1', devotionalId: 'dev-1' });
    const { tree, unmount } = await renderOnboarding();
    await act(async () => findByLabel(tree, 'Less anxiety')[0].props.onPress());
    await act(async () => findByLabel(tree, 'Trusting more')[0].props.onPress());
    await act(async () => findByLabel(tree, 'Continue')[0].props.onPress());
    await settleReminderCommit();

    expect(mockSubmitGenerationJob.mock.calls[0][0].userContext.seeking).toBe('Less anxiety, Trusting more');
    await unmount();
  });
});

describe('the light behind the pages', () => {
  const flat = (node: { props: { style?: unknown } }) => StyleSheet.flatten(node.props.style as never) as Record<string, unknown>;

  beforeEach(() => {
    mockMmkvStore.clear();
    mockStoreState.user = null;
  });

  it('is darkened under the button to both edges of the window, past any safe area beside the page', async () => {
    mockOnboardingSearchParams = { startAt: 'lifeStage' };
    const { tree, unmount } = await renderOnboarding();
    const [ground] = tree.root.findAll((node: { props?: { testID?: string } }) => node.props?.testID === 'continue-bar-ground');
    const { width } = Dimensions.get('window');
    expect(flat(ground)).toMatchObject({ position: 'absolute', left: -width, right: -width, top: 0, bottom: 0, backgroundColor: '#111111' });
    // The bar itself keeps to the page and adds no ground of its own, which would end at the safe area.
    expect(flat(ground.parent.parent).backgroundColor).toBeUndefined();
    const fades = ground.parent.parent.findAll((node: { type?: unknown }) => node.type === 'LinearGradient');
    expect(flat(fades[0])).toMatchObject({ left: -width, right: -width });
    await unmount();
  });

  it('fills the window behind the plans, and the plans add no ground that would cut it off', async () => {
    mockOnboardingSearchParams = { startAt: 'threeStepPaywall' };
    const { tree, unmount } = await renderOnboarding();
    expect(tree.root.findAll((node: { type?: unknown }) => node.type === 'Paywall')).toHaveLength(1);
    const [light] = tree.root.findAll((node: { type?: unknown }) => node.type === PageLight);
    expect(light.props).toMatchObject({ at: { x: 0.5, y: 0.02 }, strength: 1 });
    await unmount();
  });
});
