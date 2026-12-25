import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { saveOnboardingDraft, saveOnboardingSampleDay } from '@/lib/onboarding-draft-store';
import { FIRST_DAYS_KEY, readFirstDays, writeFirstDays, type FirstDaysRecord, type FirstDaysStatus } from '@/lib/first-days-record';
import { FIRST_DAYS_ANSWER_WAIT_MS } from '@/components/onboarding/FirstDays';
import { resetNotificationAskBaseline } from '@/lib/notification-ask';

const renderer = require('react-test-renderer');
const { act } = renderer;

const mockReplace = jest.fn();
const mockDismissTo = jest.fn();
const mockGetPermissionsAsync = jest.fn();
const mockRequestPermissionsAsync = jest.fn();
const mockRegisterPushToken = jest.fn();
const mockSetItem = jest.fn((key: string, value: string) => {
  mockMmkvStore.set(key, value);
});
const mockMmkvStore = new Map<string, string>();

const mockAsk = jest.fn();
const mockRun = jest.fn();
let mockSwitchedOn = true;
let mockPaywall: Record<string, unknown> = {};
let mockOnboardingSearchParams: Record<string, string> = { startAt: 'readDevotional' };

let mockReduced = true;
jest.mock('@/hooks/useAccessibility', () => ({ ...jest.requireActual('@/hooks/useAccessibility'), useAccessibleAnimation: () => ({ reducedMotion: mockReduced }) }));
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
    default: { View, Text: RNText, ScrollView: View, createAnimatedComponent: (c: unknown) => c },
    FadeIn: chainable(),
    FadeOut: chainable(),
    Easing: { bezier: () => (value: number) => value, out: () => 0, in: () => 0, inOut: () => 0, linear: 0, cubic: 0, quad: 0 },
    useReducedMotion: () => true,
    useSharedValue: (initial: unknown) => ({ value: initial }),
    useAnimatedStyle: () => ({}),
    useAnimatedScrollHandler: () => () => undefined,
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
  useRouter: () => ({
    canGoBack: () => true,
    replace: (...args: unknown[]) => mockReplace(...args),
    dismissTo: (...args: unknown[]) => mockDismissTo(...args),
    back: jest.fn(),
    push: jest.fn(),
  }),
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
  user: null as Record<string, unknown> | null,
  updateUser: jest.fn(),
  lifeContextDraft: null as string | null,
  setLifeContextDraft: jest.fn(),
  newSeriesLifeDraft: null as string | null,
  setNewSeriesLifeDraft: jest.fn(),
  setUser: jest.fn(),
  setCompanionName: jest.fn(),
  addDevotional: jest.fn(),
  devotionals: [] as Record<string, unknown>[],
  companionName: null,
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
    setItem: (key: string, value: string) => mockSetItem(key, value),
    removeItem: (key: string) => { mockMmkvStore.delete(key); },
  },
  getDeviceId: () => 'device-1',
}));
jest.mock('@/lib/remote-config', () => ({
  refreshRemoteConfig: jest.fn(async () => undefined),
  awaitRemoteConfigSettled: jest.fn(async () => ({ status: 'ok' })),
  readAutoTrialSwitchSnapshot: () => ({ enabled: true, maxTrialDays: 7, fetchedAtMs: 1, reason: 'ok' }),
  readChapteredSeriesEnabled: () => false,
  readFirstDaysEnabled: () => mockSwitchedOn,
  hasRemoteConfigSettled: () => true,
  subscribeRemoteConfig: () => () => undefined,
}));
jest.mock('@/lib/device-timezone', () => ({ getDeviceTimezone: () => 'America/Chicago' }));
jest.mock('@/lib/logger', () => ({ logger: { log: jest.fn(), warn: jest.fn(), error: jest.fn() } }));
jest.mock('@/lib/review-prompt', () => ({ requestReviewOncePerVersion: jest.fn() }));
jest.mock('@/lib/voice-feature', () => ({ isVoiceCheckInsEnabled: () => false }));
jest.mock('@/lib/sentry', () => ({ addAppBreadcrumb: jest.fn(), captureAppEvent: jest.fn() }));
jest.mock('@/lib/devotional-service', () => ({
  generateAdaptiveQuestion: jest.fn(),
  generateDiagnosticQuestions: jest.fn(),
  generateMirrorBackText: jest.fn(),
}));
jest.mock('@/lib/generation-api', () => ({
  submitGenerationJob: jest.fn(),
  buildInitialArcUserContext: (user: { name: string }) => ({ name: user.name }),
}));
jest.mock('@/lib/first-days', () => ({
  beginFirstDays: (readingId: string) => mockAsk(readingId),
  runFirstDays: (ask: { context: () => unknown }) => mockRun(ask),
}));
jest.mock('@/lib/generation-session', () => ({
  captureSyncSession: jest.fn(),
  isSyncSessionCurrent: () => true,
  SyncSessionInvalidatedError: class SyncSessionInvalidatedError extends Error {},
}));
// Headlines finish typing at once unless a test holds one mid-reveal.
let mockWordsArrive = true;
jest.mock('@/components/light/LightWords', () => {
  const ReactActual = require('react');
  const { Text } = require('react-native');
  return {
    LightWords: ({ text, onArrive }: { text: string; onArrive?: () => void }) => {
      ReactActual.useEffect(() => {
        if (mockWordsArrive) onArrive?.();
      }, [onArrive]);
      return ReactActual.createElement(Text, null, text);
    },
  };
});
jest.mock('@/components/onboarding/ThreeStepPaywall', () => ({
  ThreeStepPaywall: (props: Record<string, unknown>) => { mockPaywall = props; return null; },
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
jest.mock('@/components/onboarding/ReadDevotionalStep', () => ({
  ReadDevotionalStep: ({ onComplete }: { onComplete: () => void }) => {
    const { Pressable } = require('react-native');
    return require('react').createElement(Pressable, { accessibilityLabel: 'I’ve finished reading', onPress: onComplete });
  },
}));
jest.mock('@/components/onboarding/OnboardingCelebration', () => ({
  OnboardingCelebration: () => require('react').createElement(require('react-native').Text, null, 'the celebration'),
}));
jest.mock('@/components/onboarding/CommitmentStep', () => ({ CommitmentStep: () => null }));
jest.mock('@/components/onboarding/WelcomeBackStep', () => ({ WelcomeBackStep: () => null }));

jest.mock('@/lib/onboarding-first-reading', () => ({ persistOnboardingFirstReading: jest.fn(() => true) }));

import OnboardingScreen from '@/app/onboarding';
import { VerseLights } from '@/components/light/VerseLights';

function findByLabel(tree: { root: { findAll: Function } }, label: string) {
  return tree.root.findAll(
    (node: { props?: { accessibilityLabel?: string; onPress?: unknown } }) =>
      node.props?.accessibilityLabel === label && typeof node.props?.onPress === 'function',
  );
}

const READING = { dayNumber: 1, title: 'The long way home', scriptureReference: 'Psalm 23:3', scriptureText: 'He restores my soul.', bodyText: 'You came in tired. '.repeat(30) };

function record(status: FirstDaysStatus, extra: Partial<FirstDaysRecord> = {}) {
  writeFirstDays({ requestId: 'request-1', readingId: 'reading-1', askedAt: 1, failures: 0, ...readFirstDays(), ...extra, status });
}

describe('setup with three free days', () => {
  let client: QueryClient;
  let tree: { root: { findAll: Function }; unmount: () => void };

  beforeEach(() => {
    jest.useFakeTimers();
    mockMmkvStore.clear();
    writeFirstDays({ status: 'refused', requestId: '', readingId: '', askedAt: 0, failures: 0 });
    mockMmkvStore.delete(FIRST_DAYS_KEY);
    mockSwitchedOn = true;
    mockReduced = true;
    mockPaywall = {};
    mockReplace.mockClear();
    mockRun.mockReset();
    mockAsk.mockReset().mockImplementation(() => record('asking'));
    mockStoreState.user = null;
    mockStoreState.devotionals = [];
    mockStoreState.setUser.mockClear();
    mockGetPermissionsAsync.mockResolvedValue({ status: 'undetermined' });
    mockRequestPermissionsAsync.mockClear().mockResolvedValue({ status: 'granted' });
    resetNotificationAskBaseline();
    client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  });

  afterEach(async () => {
    await act(async () => {
      tree.unmount();
      client.clear();
    });
    jest.useRealTimers();
  });

  async function open(stepId = 'readDevotional', purchasedDuringOnboarding = false) {
    saveOnboardingDraft({
      deviceId: 'device-1',
      stepId,
      data: { name: 'Sam', reminderTime: '8:00 AM', picks: { aspiration: [], spiritualSeeking: [] } } as never,
      sampleDevotionalId: 'reading-1',
      purchasedDuringOnboarding,
    } as never);
    saveOnboardingSampleDay(READING as never);
    mockOnboardingSearchParams = {};
    await act(async () => {
      tree = renderer.create(
        <QueryClientProvider client={client}>
          <OnboardingScreen />
        </QueryClientProvider>,
      );
    });
  }

  async function press(label: string) {
    const [target] = findByLabel(tree, label);
    if (!target) throw new Error(`No button says "${label}"`);
    await act(async () => {
      target.props.onPress();
      await jest.advanceTimersByTimeAsync(400);
    });
  }

  const shows = (text: string) => tree.root.findAll(
    (n: { props?: { children?: unknown } }) => n.props?.children === text,
  ).length > 0;

  it('goes from the first reading to one question, the plans and Today', async () => {
    await open();
    await press('I’ve finished reading');
    expect(mockAsk).toHaveBeenCalledWith('reading-1');
    expect(mockRun.mock.calls[0][0].context()).toEqual({ name: 'Sam' });
    // Nothing is promised before the server's yes.
    expect(shows('That was day one.')).toBe(false);

    await act(async () => record('writing'));
    expect(shows('That was day one.')).toBe(true);
    expect(shows('Two more are being written for you,\u00A0free.')).toBe(true);

    await press('See my three days');
    expect(shows('Your three days')).toBe(true);
    await press('Continue');
    expect(shows('When should day\u00A0two\u00A0come?')).toBe(true);
    await press('Bring me day two');
    expect(mockRequestPermissionsAsync).toHaveBeenCalledTimes(1);
    expect(mockPaywall.keepsFirstDays).toBe(true);

    await act(async () => {
      (mockPaywall.onDecideLater as () => void)();
      await jest.advanceTimersByTimeAsync(400);
    });
    expect(mockReplace.mock.calls).toEqual([['/(tabs)/(today)']]);
    expect(mockStoreState.setUser).toHaveBeenCalledWith(expect.objectContaining({ hasCompletedOnboarding: true, reminderTime: '8:00 AM' }));
  });

  it('lets the road of the three days go down before the question, once for two taps', async () => {
    mockReduced = false;
    await open();
    await press('I’ve finished reading');
    await act(async () => record('writing'));
    await press('See my three days');
    const [goOn] = findByLabel(tree, 'Continue');
    await act(async () => {
      goOn.props.onPress();
      await jest.advanceTimersByTimeAsync(200);
    });
    expect(shows('Your three days')).toBe(true);
    await press('Continue');
    expect(findByLabel(tree, 'Bring me day two')).not.toHaveLength(0);
  });

  it('keeps its field while the last light gathers, though setup is saved as done by then', async () => {
    mockStoreState.setUser.mockImplementationOnce((user: Record<string, unknown>) => { mockStoreState.user = user; });
    await open();
    await press('I’ve finished reading');
    await act(async () => record('writing'));
    await press('See my three days');
    await press('Continue');
    await press('Bring me day two');
    const field = () => tree.root.findAll((n: { type?: unknown }) => n.type === VerseLights);
    const [before] = field();
    await act(async () => {
      (mockPaywall.onDecideLater as () => void)();
      await jest.advanceTimersByTimeAsync(400);
    });
    expect(mockStoreState.user).toMatchObject({ hasCompletedOnboarding: true });
    expect(field()).toHaveLength(1);
    expect(field()[0]).toBe(before);
    expect(field()[0].props.page).toBe('leaving');
  });

  it('opens Today when the last light has gathered, unless they are somewhere else by then', async () => {
    mockReduced = false;
    record('writing');
    const decideLater = async () => {
      await open('threeStepPaywall');
      await act(async () => {
        (mockPaywall.onDecideLater as () => void)();
        await jest.advanceTimersByTimeAsync(1000);
      });
      expect(mockReplace).not.toHaveBeenCalled();
    };
    await decideLater();
    await act(async () => { await jest.advanceTimersByTimeAsync(2000); });
    expect(mockReplace.mock.calls).toEqual([['/(tabs)/(today)']]);
    await act(async () => tree.unmount());

    mockReplace.mockClear();
    mockStoreState.user = null;
    await decideLater();
    await act(async () => tree.unmount());
    await act(async () => { await jest.advanceTimersByTimeAsync(4000); });
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it('leaves nobody on the last light when their setup could not be saved', async () => {
    mockStoreState.setUser.mockImplementationOnce(() => { throw new Error('full'); });
    record('writing');
    await open('threeStepPaywall');
    await act(async () => {
      (mockPaywall.onDecideLater as () => void)();
      await jest.advanceTimersByTimeAsync(400);
    });
    expect(mockReplace.mock.calls).toEqual([['/']]);
  });

  it('gives the plans their own page, with no field behind it, when no days were promised', async () => {
    record('refused');
    await open('threeStepPaywall');
    expect(mockPaywall.keepsFirstDays).toBe(false);
    expect(tree.root.findAll((n: { type?: unknown }) => n.type === VerseLights)).toHaveLength(0);
  });

  it('names the series and its days as soon as they are planned', async () => {
    await open();
    await press('I’ve finished reading');
    await act(async () => record('writing'));
    mockStoreState.devotionals = [{
      id: 'series-1',
      title: 'Rest for the long road',
      totalDays: 3,
      currentDay: 2,
      days: [{ dayNumber: 1, title: 'The long way home', isRead: true }],
      seriesArc: { seriesKind: 'first_days', promise: 'Three days on letting the night be long.', dayHints: [{ dayNumber: 2, dayTitle: 'What the night is for' }, { dayNumber: 3, dayTitle: 'Morning, slowly' }] },
    }];
    await act(async () => record('landed'));
    await press('See my three days');
    for (const words of ['Rest for the long road', 'Three days on letting the night be long.', 'The long way home', 'Day 1, finished', 'What the night is for', 'Day 2, tomorrow', 'Morning, slowly', 'Day 3']) {
      expect([words, shows(words)]).toEqual([words, true]);
    }
  });

  it('gives the usual celebration when the server says no', async () => {
    await open();
    await press('I’ve finished reading');
    await act(async () => record('refused'));
    expect(shows('the celebration')).toBe(true);
  });

  it('stops waiting for an answer that does not come', async () => {
    await open();
    await press('I’ve finished reading');
    await act(async () => { await jest.advanceTimersByTimeAsync(FIRST_DAYS_ANSWER_WAIT_MS + 400); });
    expect(shows('the celebration')).toBe(true);
    // An answer after that changes nothing in this setup. Today shows the days.
    await act(async () => record('writing'));
    expect(shows('the celebration')).toBe(true);
  });

  it('gives a reader who pays after a late yes these days only, and asks for the reminder', async () => {
    record('writing', { wentOnWithout: true });
    await open('purchaseConfirmation', true);
    expect(shows('When should day\u00A0two\u00A0come?')).toBe(true);
    await press('Bring me day two');
    expect(mockReplace.mock.calls).toEqual([['/(tabs)/(today)']]);
  });

  it('starts the series of a reader who paid before any yes, and drops the open question', async () => {
    record('asking', { wentOnWithout: true });
    await open('reminderTime', true);
    expect(shows('When should day\u00A0two\u00A0come?')).toBe(false);
    await press('Create my series');
    expect(mockReplace.mock.calls.flat()).not.toContain('/(tabs)/(today)');
    expect(readFirstDays()?.status).toBe('refused');
  });

  it('promises nothing on a page opened again before the yes', async () => {
    record('asking');
    await open('firstDays');
    expect(shows('Your three days')).toBe(false);
    expect(shows('That was day one.')).toBe(false);
    await act(async () => record('writing'));
    expect(shows('That was day one.')).toBe(true);
    await act(async () => { tree.unmount(); });

    record('asking', { wentOnWithout: true, promised: undefined });
    await open('firstDays');
    await act(async () => record('writing'));
    expect(shows('That was day one.')).toBe(false);
    await act(async () => { tree.unmount(); });
    record('asking');
    await open('threeStepPaywall');
    expect(mockPaywall.keepsFirstDays).toBe(false);
  });

  it('still shows the plans when promised days could not be written', async () => {
    record('writing', { promised: true });
    await open('reminderTime');
    await act(async () => record('refused'));
    expect(shows('When should day\u00A0two\u00A0come?')).toBe(false);
    expect(findByLabel(tree, 'Create my series')).toHaveLength(0);
    mockPaywall = {};
    await press('Continue');
    expect(mockPaywall.keepsFirstDays).toBe(false);
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it('asks for nothing while the switch is off', async () => {
    mockSwitchedOn = false;
    await open();
    await press('I’ve finished reading');
    expect(mockAsk).not.toHaveBeenCalled();
    expect(shows('the celebration')).toBe(true);
  });

  it('opens on the three days after a closed app', async () => {
    record('writing', { promised: true });
    await open('firstDays');
    expect(shows('Your three days')).toBe(true);
    expect(findByLabel(tree, 'Go back')).toHaveLength(0);
  });

  it('sends a reader who paid to Today, with no second series', async () => {
    record('landed');
    await open('purchaseConfirmation', true);
    expect(shows('Day two opens in the morning, and every series after these three days is\u00A0yours.')).toBe(true);
    await press('Continue');
    expect(mockReplace.mock.calls).toEqual([['/(tabs)/(today)']]);
  });
});
