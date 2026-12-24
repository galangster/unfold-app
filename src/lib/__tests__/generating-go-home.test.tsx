/* eslint-disable import/first */
/**
 * Regression pins for Jordan item 6 (App Store 1.1.0, 2026-09-04): "Go home —
 * we'll keep writing" on /generating looked dead. The tap navigated, but the
 * record it left behind carried nothing that said the reader chose to leave,
 * so Today read it as app-kill recovery and bounced straight back.
 *
 * These render the real screen. The pure resolver tests in
 * `inflight-generation-job.test.ts` pin Today's side of the decision; this
 * pins that the tap itself writes the marker — and that a retry which resolves
 * after the tap writes its own record already marked.
 */
jest.mock('../api-config', () => ({
  PRIMARY_BACKEND_URL: 'https://example.test',
  getAuthHeaders: jest.fn(async () => ({ 'Content-Type': 'application/json' })),
}));

jest.mock('@/components/light/useLightSeen', () => ({ useLightSeen: () => true }));
jest.mock('@react-native-community/netinfo', () => ({
  addEventListener: jest.fn(() => jest.fn()),
}));

const mockLogBugError = jest.fn();
jest.mock('../bug-logger', () => ({
  logBugError: (...args: unknown[]) => mockLogBugError(...args),
  logBugEvent: jest.fn(),
}));

jest.mock('../logger', () => ({
  logger: { log: jest.fn(), warn: jest.fn(), error: jest.fn() },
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

const mockPollJobStatus = jest.fn();
const mockRetryJob = jest.fn();
const mockSubmitGenerationJob = jest.fn();
jest.mock('@/lib/generation-api', () => ({
  submitGenerationJob: (...args: unknown[]) => mockSubmitGenerationJob(...args),
  pollJobStatus: (...args: unknown[]) => mockPollJobStatus(...args),
  retryJob: (...args: unknown[]) => mockRetryJob(...args),
  recoverCompletedGenerationResult: jest.fn(async () => null),
  buildInitialArcUserContext: jest.fn(() => ({})),
  buildAutoTrialUserContext: jest.fn(() => ({})),
}));

const mockGetPermissionsAsync = jest.fn(async (..._args: unknown[]) => ({ status: 'granted' }));
const mockRequestNotificationPermissions = jest.fn(async () => false);
const mockAreNotificationsEnabled = jest.fn(async () => false);
const mockRegisterPushToken = jest.fn(async (): Promise<'registered' | 'skipped' | 'failed'> => 'registered');
jest.mock('react-native-purchases', () => ({ __esModule: true, default: { getCustomerInfo: jest.fn(async () => ({ entitlements: { active: {} } })) } }));
jest.mock('expo-notifications', () => ({
  getPermissionsAsync: (...args: unknown[]) => mockGetPermissionsAsync(...args),
  requestPermissionsAsync: jest.fn(),
}));
jest.mock('expo-file-system/legacy', () => ({ documentDirectory: '', cacheDirectory: '', readAsStringAsync: jest.fn(async () => ''), writeAsStringAsync: jest.fn(async () => undefined) }));
jest.mock('expo-file-system', () => ({ File: jest.fn(), Paths: { cache: '' }, Directory: jest.fn() }));
jest.mock('expo-application', () => ({ nativeApplicationVersion: '1.0.0', nativeBuildVersion: '1' }));
jest.mock('@/lib/notifications', () => ({
  requestNotificationPermissions: () => mockRequestNotificationPermissions(),
  areNotificationsEnabled: () => mockAreNotificationsEnabled(),
}));

jest.mock('@/lib/push-notifications', () => ({
  registerPushToken: () => mockRegisterPushToken(),
}));

const mockReplace = jest.fn();
const mockSearchParams: {
  jobId?: string;
  devotionalId?: string;
  autoTrialIntentId?: string;
} = {};
jest.mock('expo-router', () => ({
  useIsFocused: () => true,
  useRouter: () => ({ canGoBack: () => true, replace: mockReplace, push: jest.fn(), back: jest.fn() }),
  useSegments: () => [],
  useNavigation: () => ({ setOptions: jest.fn(), addListener: jest.fn(() => jest.fn()) }),
  useLocalSearchParams: () => mockSearchParams,
}));

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: require('react-native').View,
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

// Every line an Animated.Text renders, in order, so a test can see each
// frame inside one act() as well as where it ends up.
const mockAnimatedTextRenders: unknown[] = [];
jest.mock('react-native-reanimated', () => {
  const { View, Text } = require('react-native');
  const chain: Record<string, unknown> = {};
  chain.duration = () => chain;
  chain.delay = () => chain;
  chain.easing = () => chain;
  const AnimatedText = (props: { children?: React.ReactNode }) => {
    mockAnimatedTextRenders.push(props.children);
    return <Text {...props} />;
  };
  return {
    __esModule: true,
    default: { View, Text: AnimatedText },
    FadeIn: chain,
    FadeInUp: chain,
    FadeOut: chain,
    Easing: { bezier: () => (value: number) => value, cubic: 'cubic', out: () => 'out', in: () => 'in', inOut: () => 'inOut' },
    useSharedValue: (value: unknown) => ({ value }),
    useAnimatedStyle: () => ({}),
    withRepeat: (value: unknown) => value,
    withDelay: (_ms: number, value: unknown) => value,
    withTiming: (value: unknown) => value,
    interpolate: () => 0,
    cancelAnimation: () => undefined,
    useReducedMotion: () => true,
  };
});

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(),
  notificationAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
}));

jest.mock('@/components/icons', () => ({
  BellIcon: () => null,
  BookOpenTextIcon: () => null,
  WarningCircleIcon: () => null,
}));

jest.mock('@/hooks/useAccessibility', () => ({
  useAccessibleAnimation: () => ({
    reducedMotion: true,
    entering: (anim: unknown) => anim,
    exiting: (anim: unknown) => anim,
  }),
}));

let mockLightAccent: string | undefined;
jest.mock('@/lib/theme', () => ({
  useTheme: () => ({
    isDark: !mockLightAccent,
    colors: mockLightAccent
      ? { ...jest.requireActual('@/constants/colors').LightColors, accent: mockLightAccent }
      : jest.requireActual('@/constants/colors').DarkColors,
  }),
}));

import { act, create } from 'react-test-renderer';
import { StyleSheet, Text } from 'react-native';
import { LightColors } from '@/constants/colors';

import GeneratingScreen from '@/app/generating';
import { SeriesReady } from '@/components/generating/SeriesReady';
import {
  INFLIGHT_GENERATION_JOB_KEY,
  readInflightGenerationJob,
  resolveTodayInflightAction,
  writeInflightGenerationJob,
} from '../inflight-generation-job';
import {
  beginLocalResetSession,
  endLocalResetSession,
  resetSyncSessionFenceForTesting,
} from '../generation-session';
import {
  INITIAL_GENERATION_REQUEST_ID_KEY,
  readInitialGenerationRequestId,
} from '../initial-generation-request';
import {
  createAutoTrialIntent,
  readAutoTrialIntent,
  transitionAutoTrialIntent,
  type CreateAutoTrialIntentInput,
} from '../auto-trial-intent';
import { LONG_SERIES_LONG_RUNNING_AFTER_MS, SHORT_SERIES_LONG_RUNNING_AFTER_MS } from '../generation-poll-outcome';
import { rememberDeletedSeries, resetDeletedSeriesForTesting } from '../deleted-series';
import { mmkvStorage } from '../mmkv-storage';
import { clearReplacedSeries, readReplacedSeries, readReplacementSeries, recordReplacedSeries } from '../series-replacement';
import { useUnfoldStore, type Devotional, type UserProfile } from '../store';
import { resolveCreateNewDuringPendingInitial } from '../support-clarity';
import { useUIState } from '@/lib/ui-state';
import { generatingStatusLines } from '@/constants/daily-copy';
import { copyVariationFor } from '../copy-variation';

const GO_HOME_LABEL = 'Go to Today';
const EXPO_LOST_CONNECTION = 'fetch failed: UnexpectedException: The network connection was lost. (at ExpoModulesCore/Promise.swift:56)';
const RECONNECTING = 'Reconnecting\u2026';

const user = {
  name: 'Jordan',
  aboutMe: 'New to this',
  currentSituation: 'Between jobs',
  emotionalState: 'anxious',
  selectedTheme: 'trust',
  selectedType: 'personal',
  devotionalLength: 3,
} as unknown as UserProfile;

type Tree = ReturnType<typeof create>;

function makeTrialIntent(overrides: Partial<CreateAutoTrialIntentInput> = {}): CreateAutoTrialIntentInput {
  return {
    deviceId: 'test-device-id',
    entry: 'onboarding',
    surface: 'onboarding_paywall',
    source: 'purchase',
    simulated: false,
    trialDays: 3,
    purchasedAt: '2026-09-08T17:00:00.000Z',
    expiresAt: '2026-09-11T17:00:00.000Z',
    timeZone: 'America/Chicago',
    isSandbox: false,
    productIdentifier: 'unfold_premium_yearly',
    switchFetchedAt: '2026-09-08T17:00:00.000Z',
    nowMs: 1_800_000_000_000,
    ...overrides,
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

async function flush() {
  await act(async () => {
    for (let tick = 0; tick < 10; tick++) {
      // eslint-disable-next-line no-await-in-loop
      await Promise.resolve();
    }
  });
}

async function renderScreen(): Promise<Tree> {
  let tree!: Tree;
  await act(async () => {
    tree = create(<GeneratingScreen />);
  });
  await flush();
  return tree;
}

function findPressable(tree: Tree, label: string) {
  const node = tree.root.findAll(
    (n) => n.props?.accessibilityLabel === label && typeof n.props?.onPress === 'function',
  )[0];
  if (!node) throw new Error(`No pressable found with accessibilityLabel "${label}"`);
  return node;
}

async function press(tree: Tree, label: string) {
  await act(async () => {
    findPressable(tree, label).props.onPress();
    await Promise.resolve();
  });
  await flush();
}

const mounted: Tree[] = [];

beforeEach(() => {
  mockLightAccent = undefined;
  jest.useFakeTimers();
  jest.clearAllMocks();
  resetSyncSessionFenceForTesting();
  mockReplace.mockReset();
  mockPollJobStatus.mockReset();
  mockRetryJob.mockReset();
  mockSubmitGenerationJob.mockReset();
  mockRequestNotificationPermissions.mockReset().mockResolvedValue(false);
  mockAreNotificationsEnabled.mockReset().mockResolvedValue(false);
  mockRegisterPushToken.mockReset().mockResolvedValue('registered');
  delete mockSearchParams.jobId;
  delete mockSearchParams.devotionalId;
  delete mockSearchParams.autoTrialIntentId;
  mmkvStorage.removeItem(INFLIGHT_GENERATION_JOB_KEY);
  mmkvStorage.removeItem(INITIAL_GENERATION_REQUEST_ID_KEY);
  mmkvStorage.removeItem('auto-trial-series-intent-v1');
  clearReplacedSeries();
  // The reveal guard is session state; an earlier test's key must not mark this mount as a repeat.
  useUIState.getState().setAutoTrialRevealGuardKey(null);
  useUIState.getState().setSeriesRevealMountedIntentId(null);
  useUnfoldStore.setState({
    devotionals: [],
    currentDevotionalId: null,
    usedScriptures: [],
    user,
    generationSession: { status: 'running', devotionalId: 'devo-1', totalDays: 3, generatedDayNumbers: [] },
  });
});

afterEach(async () => {
  await act(async () => {
    for (const tree of mounted.splice(0)) tree.unmount();
  });
  jest.useRealTimers();
});

describe('regression: Jordan item 6 — Go home from /generating', () => {
  it('keeps the actual notification handler unavailable when token registration skips', async () => {
    mockSubmitGenerationJob.mockReturnValue(new Promise(() => undefined));
    mockRequestNotificationPermissions.mockResolvedValue(true);
    mockRegisterPushToken.mockResolvedValue('skipped');

    const tree = await renderScreen();
    mounted.push(tree);
    await press(tree, 'Notify me when ready');

    expect(JSON.stringify(tree.toJSON())).toContain('Notifications aren’t available here.');
    expect(JSON.stringify(tree.toJSON())).not.toContain('You’ll get a notification.');
  });

  it('automatically retries the exact Expo connection loss with the same request id', async () => {
    mockSubmitGenerationJob
      .mockRejectedValueOnce(new Error(EXPO_LOST_CONNECTION))
      .mockResolvedValueOnce({ jobId: 'job-recovered', devotionalId: 'devo-recovered' });
    mockPollJobStatus.mockReturnValue(new Promise(() => {}));

    const tree = await renderScreen();
    mounted.push(tree);

    const firstRequestId = mockSubmitGenerationJob.mock.calls[0][0].requestId;
    expect(firstRequestId).toBe(readInitialGenerationRequestId());

    await act(async () => {
      jest.advanceTimersByTime(1000);
    });
    await flush();

    expect(mockSubmitGenerationJob).toHaveBeenCalledTimes(2);
    expect(mockSubmitGenerationJob.mock.calls[1][0].requestId).toBe(firstRequestId);
    expect(readInflightGenerationJob()).toEqual(expect.objectContaining({
      jobId: 'job-recovered',
      devotionalId: 'devo-recovered',
    }));
    expect(mockPollJobStatus).toHaveBeenCalledWith('job-recovered', expect.any(Number));
    expect(mockLogBugError).not.toHaveBeenCalled();
  });

  it('keeps the scheduled retry when the hydrated user profile updates', async () => {
    mockSubmitGenerationJob
      .mockRejectedValueOnce(new Error(EXPO_LOST_CONNECTION))
      .mockResolvedValueOnce({ jobId: 'job-profile-recovered', devotionalId: 'devo-profile-recovered' });
    mockPollJobStatus.mockReturnValue(new Promise(() => {}));

    const tree = await renderScreen();
    mounted.push(tree);
    const requestId = mockSubmitGenerationJob.mock.calls[0][0].requestId;

    await act(async () => {
      useUnfoldStore.setState({ user: { ...user, name: 'Jordan updated' } as UserProfile });
    });
    await act(async () => {
      jest.advanceTimersByTime(1000);
    });
    await flush();

    expect(mockSubmitGenerationJob).toHaveBeenCalledTimes(2);
    expect(mockSubmitGenerationJob.mock.calls[1][0].requestId).toBe(requestId);
    expect(mockPollJobStatus).toHaveBeenCalledWith('job-profile-recovered', expect.any(Number));
  });

  it('surfaces and reports the exact Expo connection loss after one automatic retry', async () => {
    mockSubmitGenerationJob
      .mockRejectedValueOnce(new Error(EXPO_LOST_CONNECTION))
      .mockRejectedValueOnce(new Error(EXPO_LOST_CONNECTION))
      .mockReturnValueOnce(new Promise(() => {}));

    const tree = await renderScreen();
    mounted.push(tree);
    const requestId = mockSubmitGenerationJob.mock.calls[0][0].requestId;
    await act(async () => {
      jest.advanceTimersByTime(1000);
    });
    await flush();

    expect(mockSubmitGenerationJob).toHaveBeenCalledTimes(2);
    findPressable(tree, 'Try again');
    expect(mockLogBugError).toHaveBeenCalledTimes(1);
    expect(mockLogBugError).toHaveBeenCalledWith(
      'generation',
      expect.objectContaining({ message: EXPO_LOST_CONNECTION }),
      { jobType: 'initial_arc', phase: 'server-job-submission' },
    );

    await press(tree, 'Try again');
    expect(mockSubmitGenerationJob).toHaveBeenCalledTimes(3);
    expect(mockSubmitGenerationJob.mock.calls[2][0].requestId).toBe(requestId);
  });

  it.each([
    ['#9A7B3C', '#000000'], // saved light Gold
    ['#4A8A5A', '#000000'], // Forest
    ['#A86840', '#000000'], // Ember
    ['#3A6FA0', LightColors.background], // Ocean already has sufficient contrast
  ])('renders the retry label in the correct ink on %s', async (accent, ink) => {
    mockLightAccent = accent;
    mockSubmitGenerationJob.mockRejectedValueOnce(new Error('Request rejected'));
    const tree = await renderScreen();
    mounted.push(tree);

    const retry = findPressable(tree, 'Try again');
    expect(StyleSheet.flatten(retry.props.style).backgroundColor).toBe(accent);
    expect(StyleSheet.flatten(retry.findByType(Text).props.style).color).toBe(ink);
  });

  it('does not automatically retry a permanent initial submission error', async () => {
    mockSubmitGenerationJob.mockRejectedValueOnce(new Error('Request rejected'));

    const tree = await renderScreen();
    mounted.push(tree);
    await act(async () => {
      jest.advanceTimersByTime(5000);
    });
    await flush();

    expect(mockSubmitGenerationJob).toHaveBeenCalledTimes(1);
    findPressable(tree, 'Try again');
    expect(mockLogBugError).toHaveBeenCalledTimes(1);
  });

  it('adopts an existing job without scheduling another submission', async () => {
    mockSubmitGenerationJob.mockRejectedValueOnce(
      Object.assign(new Error('Already generated today'), { existingJobId: 'job-existing' }),
    );
    mockPollJobStatus.mockReturnValue(new Promise(() => {}));

    const tree = await renderScreen();
    mounted.push(tree);
    await act(async () => {
      jest.advanceTimersByTime(5000);
    });
    await flush();

    expect(mockSubmitGenerationJob).toHaveBeenCalledTimes(1);
    expect(mockPollJobStatus).toHaveBeenCalledWith('job-existing', expect.any(Number));
    expect(mockLogBugError).not.toHaveBeenCalled();
  });

  it('cancels the scheduled retry when the screen unmounts', async () => {
    mockSubmitGenerationJob.mockRejectedValueOnce(new Error(EXPO_LOST_CONNECTION));

    const tree = await renderScreen();
    await act(async () => {
      tree.unmount();
    });
    await act(async () => {
      jest.advanceTimersByTime(1000);
    });
    await flush();

    expect(mockSubmitGenerationJob).toHaveBeenCalledTimes(1);
  });

  it('does not schedule a retry when the initial request rejects after unmount', async () => {
    let rejectSubmit!: (error: Error) => void;
    mockSubmitGenerationJob.mockReturnValueOnce(new Promise((_resolve, reject) => {
      rejectSubmit = reject;
    }));

    const tree = await renderScreen();
    await act(async () => {
      tree.unmount();
    });
    await act(async () => {
      rejectSubmit(new Error(EXPO_LOST_CONNECTION));
    });
    await flush();
    await act(async () => {
      jest.advanceTimersByTime(1000);
    });
    await flush();

    expect(mockSubmitGenerationJob).toHaveBeenCalledTimes(1);
  });

  it('does not replay after a local reset invalidates the generation session', async () => {
    mockSubmitGenerationJob.mockRejectedValueOnce(new Error(EXPO_LOST_CONNECTION));

    const tree = await renderScreen();
    mounted.push(tree);
    const token = beginLocalResetSession();
    endLocalResetSession(token);
    await act(async () => {
      jest.advanceTimersByTime(1000);
    });
    await flush();

    expect(mockSubmitGenerationJob).toHaveBeenCalledTimes(1);
  });

  it('clears the request id when the reader starts over with new answers', async () => {
    mockSubmitGenerationJob.mockRejectedValueOnce(new Error('Request rejected'));

    const tree = await renderScreen();
    mounted.push(tree);
    expect(readInitialGenerationRequestId()).not.toBeNull();

    await press(tree, 'Change my answers');

    expect(readInitialGenerationRequestId()).toBeNull();
    expect(mockReplace).toHaveBeenCalledWith('/onboarding');
  });

  it('regression: Jordan item 6 — Go home marks the kept record so Today watches it instead of bouncing back to /generating', async () => {
    writeInflightGenerationJob({ jobId: 'job-1', devotionalId: 'devo-1', submittedAt: Date.now() - 30_000 });
    mockPollJobStatus.mockResolvedValue({ status: 'processing' });

    const tree = await renderScreen();
    mounted.push(tree);
    // Resumed the record: the screen is on the ripple, polling the server.
    expect(mockPollJobStatus).toHaveBeenCalledWith('job-1', expect.any(Number));

    await press(tree, GO_HOME_LABEL);

    // The tap always leaves for Today — nothing awaited sits in between.
    expect(mockReplace).toHaveBeenCalledTimes(1);
    expect(mockReplace).toHaveBeenCalledWith('/(tabs)/(today)');

    // The record is kept (the server job keeps running) and now carries the
    // marker. Today reads it and keeps the reader there.
    const read = readInflightGenerationJob();
    expect(read).toEqual({ jobId: 'job-1', devotionalId: 'devo-1', submittedAt: expect.any(Number), leftForHome: true });
    for (const sessionStatus of ['idle', 'running', 'complete'] as const) {
      expect(resolveTodayInflightAction(read, sessionStatus)).toEqual({
        action: 'watch-on-today',
        job: expect.objectContaining({ jobId: 'job-1', leftForHome: true }),
      });
    }
  });

  it('regression: Jordan item 6 — a retry that resolves after Go home writes its record already marked for Today', async () => {
    // The first job fails on the server: the record is cleared and the error
    // state shows. Try again asks the server to retry that job.
    writeInflightGenerationJob({ jobId: 'job-1', devotionalId: 'devo-1', submittedAt: Date.now() - 30_000 });
    mockPollJobStatus.mockResolvedValue({ status: 'failed', error: 'The writer stumbled', canRetry: true });

    const tree = await renderScreen();
    mounted.push(tree);
    expect(readInflightGenerationJob()).toBeNull();
    findPressable(tree, 'Try again');

    // The retry request is still in flight when the reader taps Go home:
    // there is no record to mark yet.
    const retry = deferred<{ jobId: string }>();
    mockRetryJob.mockReturnValue(retry.promise);
    await press(tree, 'Try again');
    expect(mockRetryJob).toHaveBeenCalledWith('job-1', expect.any(Number));
    expect(readInflightGenerationJob()).toBeNull();

    await press(tree, GO_HOME_LABEL);
    expect(mockReplace).toHaveBeenCalledWith('/(tabs)/(today)');

    // The retry resolves on a screen nobody is looking at. Its record has to
    // carry the marker itself, or Today reads a fresh unmarked record as
    // app-kill recovery and bounces the reader straight back — the symptom
    // re-created on the retry path.
    mockPollJobStatus.mockClear();
    await act(async () => {
      retry.resolve({ jobId: 'job-2' });
    });
    await flush();

    const read = readInflightGenerationJob();
    expect(read).toEqual(expect.objectContaining({ jobId: 'job-2', leftForHome: true }));
    expect(resolveTodayInflightAction(read, 'running')).toEqual({
      action: 'watch-on-today',
      job: expect.objectContaining({ jobId: 'job-2', leftForHome: true }),
    });
    // Today owns the watch: the unmounted screen does not start polling job-2.
    expect(mockPollJobStatus).not.toHaveBeenCalledWith('job-2', expect.any(Number));
  });

  it('stops a resumed poll on unmount so a late completion cannot land', async () => {
    writeInflightGenerationJob({ jobId: 'job-1', devotionalId: 'devo-1', submittedAt: Date.now() - 30_000 });
    const poll = deferred<{
      status: string;
      result: { devotionalId: string; seriesTitle: string; totalDays: number; devotionalDay: { dayNumber: number; title: string } };
    }>();
    mockPollJobStatus.mockReturnValue(poll.promise);

    const tree = await renderScreen();
    mounted.push(tree);
    expect(mockPollJobStatus).toHaveBeenCalledWith('job-1', expect.any(Number));

    await act(async () => {
      tree.unmount();
    });
    mounted.pop();

    await act(async () => {
      poll.resolve({
        status: 'complete',
        result: {
          devotionalId: 'devo-1',
          seriesTitle: 'Late title',
          totalDays: 3,
          devotionalDay: { dayNumber: 1, title: 'Late day' },
        },
      });
    });
    await flush();

    expect(useUnfoldStore.getState().devotionals).toHaveLength(0);
    expect(useUnfoldStore.getState().generationSession.status).toBe('running');
  });

  it('lets a same-session Go home keep a late first submission for Today', async () => {
    const submit = deferred<{ jobId: string; devotionalId: string }>();
    mockSubmitGenerationJob.mockReturnValue(submit.promise);

    const tree = await renderScreen();
    mounted.push(tree);
    expect(mockSubmitGenerationJob).toHaveBeenCalled();

    await press(tree, 'Go home');

    await act(async () => {
      submit.resolve({ jobId: 'job-late', devotionalId: 'devo-late' });
    });
    await flush();

    const read = readInflightGenerationJob();
    expect(read).toEqual(expect.objectContaining({
      jobId: 'job-late',
      devotionalId: 'devo-late',
      leftForHome: true,
    }));
    expect(resolveTodayInflightAction(read, 'running')).toEqual({
      action: 'watch-on-today',
      job: expect.objectContaining({ jobId: 'job-late', leftForHome: true }),
    });
  });

  it('does not apply a resumed completion after reset invalidates the originating session', async () => {
    writeInflightGenerationJob({ jobId: 'job-1', devotionalId: 'devo-1', submittedAt: Date.now() - 30_000 });
    const poll = deferred<{
      status: string;
      result: { devotionalId: string; seriesTitle: string; totalDays: number; devotionalDay: { dayNumber: number; title: string } };
    }>();
    mockPollJobStatus.mockReturnValue(poll.promise);

    const tree = await renderScreen();
    mounted.push(tree);

    const token = beginLocalResetSession();
    endLocalResetSession(token);

    await act(async () => {
      poll.resolve({
        status: 'complete',
        result: {
          devotionalId: 'devo-1',
          seriesTitle: 'Stale title',
          totalDays: 3,
          devotionalDay: { dayNumber: 1, title: 'Stale day' },
        },
      });
    });
    await flush();

    expect(useUnfoldStore.getState().devotionals).toHaveLength(0);
    expect(useUnfoldStore.getState().generationSession.status).not.toBe('complete');
  });
});

describe('Go home after the server ruled on the first series', () => {
  // How the worker stores a provider abort. The friendly copy reads it as a
  // lost connection, but it is the server's verdict on the job.
  const PROVIDER_TIMEOUT = 'The operation timed out.';

  function hasPressable(tree: Tree, label: string): boolean {
    return tree.root.findAll(
      (n) => n.props?.accessibilityLabel === label && typeof n.props?.onPress === 'function',
    ).length > 0;
  }

  function showsError(tree: Tree): boolean {
    const json = JSON.stringify(tree.toJSON());
    return json.includes('isn’t written yet') || json.includes('No connection');
  }

  // Polls run on timers; walk them until the screen shows its error state.
  async function settleOnError(tree: Tree) {
    for (let step = 0; step < 6 && !showsError(tree); step++) {
      // eslint-disable-next-line no-await-in-loop
      await act(async () => {
        jest.advanceTimersByTime(3_000);
      });
      // eslint-disable-next-line no-await-in-loop
      await flush();
    }
    expect(showsError(tree)).toBe(true);
  }

  // The question Today's "New series" asks before it opens
  // new-series setup, built as Today's handleCreateNew builds it. The reader
  // has no series yet.
  function todayCreateNewAction() {
    return resolveCreateNewDuringPendingInitial({
      inflight: readInflightGenerationJob(),
      requestId: readInitialGenerationRequestId(),
      generationSessionStatus: useUnfoldStore.getState().generationSession.status,
      hasReadableCurrentSeries: false,
      autoTrialOwnsFlow: readAutoTrialIntent()?.status === 'purchased',
    });
  }

  async function renderSubmittedJob(): Promise<Tree> {
    mockSubmitGenerationJob.mockResolvedValue({ jobId: 'job-1', devotionalId: 'devo-1' });
    const tree = await renderScreen();
    mounted.push(tree);
    expect(mockSubmitGenerationJob).toHaveBeenCalledTimes(1);
    await settleOnError(tree);
    return tree;
  }

  it('offers Start over when a failed verdict with no retries left reads like a lost connection', async () => {
    mockPollJobStatus.mockResolvedValue({ status: 'failed', error: PROVIDER_TIMEOUT, canRetry: false });

    const tree = await renderSubmittedJob();

    expect(hasPressable(tree, 'Try again')).toBe(false);
    expect(hasPressable(tree, 'Change my answers')).toBe(true);
    expect(JSON.stringify(tree.toJSON())).not.toContain('No connection');
  });

  it('retires the request id so Today opens new-series setup instead of the failed job', async () => {
    mockPollJobStatus.mockResolvedValue({ status: 'failed', error: PROVIDER_TIMEOUT, canRetry: false });

    const tree = await renderSubmittedJob();
    expect(readInitialGenerationRequestId()).not.toBeNull();

    await press(tree, 'Go home');

    expect(mockReplace).toHaveBeenCalledWith('/(tabs)/(today)');
    expect(readInflightGenerationJob()).toBeNull();
    expect(readInitialGenerationRequestId()).toBeNull();
    expect(todayCreateNewAction()).toBe('start-fresh');
  });

  it.each([
    ['an unopenable result', () => mockPollJobStatus.mockResolvedValue({ status: 'complete' })],
    ['an unknown status', () => mockPollJobStatus.mockResolvedValue({ status: 'archived' })],
    ['no such job', () => mockPollJobStatus.mockRejectedValue(Object.assign(new Error('Job not found'), { status: 404 }))],
  ])('retires the request id after %s', async (_verdict, arrangePoll) => {
    arrangePoll();

    const tree = await renderSubmittedJob();
    expect(readInitialGenerationRequestId()).not.toBeNull();

    await press(tree, 'Go home');

    expect(readInitialGenerationRequestId()).toBeNull();
    expect(todayCreateNewAction()).toBe('start-fresh');
  });

  // 2026-10-09 release audit round 4: another device can spend the last retry
  // first, and the server's refusal is its final verdict on the job.
  it('retires the request id after the server refuses a retry for an exhausted job', async () => {
    mockSubmitGenerationJob.mockResolvedValue({ jobId: 'job-1', devotionalId: 'devo-1' });
    mockPollJobStatus.mockResolvedValue({ status: 'failed', error: PROVIDER_TIMEOUT, canRetry: true });
    const tree = await renderScreen();
    mounted.push(tree);
    await settleOnError(tree);
    mockRetryJob.mockRejectedValue(Object.assign(new Error('Job has exhausted all manual retries'), { status: 409, code: 'MAX_RETRIES_EXCEEDED' }));
    await press(tree, 'Try again');
    await flush();
    expect(showsError(tree)).toBe(true);

    await press(tree, 'Go home');

    expect(readInitialGenerationRequestId()).toBeNull();
    expect(todayCreateNewAction()).toBe('start-fresh');
  });

  // 2026-10-09 release 1.1.19 lane: the refusal left Try again on screen, and
  // each tap asked the server for a retry it had already refused.
  it('stops offering Try again once the server refuses a retry for an exhausted job', async () => {
    mockSubmitGenerationJob.mockResolvedValue({ jobId: 'job-1', devotionalId: 'devo-1' });
    mockPollJobStatus.mockResolvedValue({ status: 'failed', error: PROVIDER_TIMEOUT, canRetry: true });
    const tree = await renderScreen();
    mounted.push(tree);
    await settleOnError(tree);
    mockRetryJob.mockRejectedValue(Object.assign(new Error('Job has exhausted all manual retries'), { status: 409, code: 'MAX_RETRIES_EXCEEDED' }));
    await press(tree, 'Try again');
    await flush();

    expect(showsError(tree)).toBe(true);
    expect(hasPressable(tree, 'Try again')).toBe(false);
    expect(hasPressable(tree, 'Change my answers')).toBe(true);
  });

  it('binds a waiting "Start a new series" choice to the series its job generates', async () => {
    recordReplacedSeries('old-series');
    mockSubmitGenerationJob.mockResolvedValue({ jobId: 'job-1', devotionalId: 'devo-1' });
    mockPollJobStatus.mockResolvedValue({ status: 'processing' });
    const tree = await renderScreen();
    mounted.push(tree);

    expect(readReplacementSeries()).toBe('devo-1');
  });

  // 2026-10-09 release audit round 4: an adopted job was recorded under the
  // session's series, which can be the replaced one or none, so its result
  // never ended the series it replaced.
  it.each([
    ['polled to completion', false],
    ['recovered at once', true],
  ])('ends a waiting replaced series with the result of a job the submission adopted (%s)', async (_label, recovered) => {
    const landed = { devotionalId: 'devo-1', seriesTitle: 'New', totalDays: 3, devotionalDay: { dayNumber: 1, title: 'Day one' } };
    useUnfoldStore.setState({
      devotionals: [{
        id: 'old-series', title: 'Old', totalDays: 7, currentDay: 3, days: [], createdAt: '2026-10-01T08:00:00.000Z',
        updatedAt: '2026-10-08T08:00:00.000Z', generationMode: 'progressive',
      } as unknown as Devotional],
      currentDevotionalId: 'old-series',
      generationSession: { status: 'running', devotionalId: 'old-series', totalDays: 3, generatedDayNumbers: [] },
    });
    recordReplacedSeries('old-series');
    mockSubmitGenerationJob.mockRejectedValue(
      Object.assign(new Error('Already generated today'), { existingJobId: 'job-existing' }),
    );
    if (recovered) {
      (jest.requireMock('@/lib/generation-api') as { recoverCompletedGenerationResult: jest.Mock })
        .recoverCompletedGenerationResult.mockResolvedValueOnce(landed);
    }
    mockPollJobStatus.mockResolvedValue({ status: 'complete', result: landed });
    const tree = await renderScreen();
    mounted.push(tree);
    await act(async () => { jest.advanceTimersByTime(3_000); });
    await flush();

    expect(useUnfoldStore.getState().devotionals.find((d) => d.id === 'old-series')?.archivedAt).toBeTruthy();
    expect(readReplacedSeries()).toBeNull();
  });

  it('keeps a waiting "Start a new series" choice through Start over, for the series the new answers generate', async () => {
    recordReplacedSeries('old-series');
    mockPollJobStatus.mockResolvedValue({ status: 'failed', error: PROVIDER_TIMEOUT, canRetry: false });
    const tree = await renderSubmittedJob();
    expect(readReplacementSeries()).toBe('devo-1');

    await press(tree, 'Change my answers');

    expect(readReplacedSeries()).toBe('old-series');
    expect(readReplacementSeries()).toBeNull();
  });

  it('retires the request id after a verdict on the job its submission adopted', async () => {
    mockSubmitGenerationJob.mockRejectedValue(
      Object.assign(new Error('Already generated today'), { existingJobId: 'job-existing' }),
    );
    mockPollJobStatus.mockResolvedValue({ status: 'failed', error: PROVIDER_TIMEOUT, canRetry: false });
    const tree = await renderScreen();
    mounted.push(tree);
    await settleOnError(tree);
    expect(mockPollJobStatus).toHaveBeenCalledWith('job-existing', expect.any(Number));

    await press(tree, 'Go home');

    expect(readInitialGenerationRequestId()).toBeNull();
    expect(todayCreateNewAction()).toBe('start-fresh');
  });

  // 2026-10-09 release audit: a screen that resumed the job after a restart
  // did not know the request behind it, so Go home kept the failed request
  // and Today's next tap returned to the same failed job.
  it('retires the request id after a verdict on a job the screen resumed after a restart', async () => {
    mockSubmitGenerationJob.mockResolvedValue({ jobId: 'job-1', devotionalId: 'devo-1' });
    mockPollJobStatus.mockResolvedValue({ status: 'processing' });
    const first = await renderScreen();
    expect(mockSubmitGenerationJob).toHaveBeenCalledTimes(1);
    // The app closes while the job runs.
    await act(async () => { first.unmount(); });

    mockPollJobStatus.mockResolvedValue({ status: 'failed', error: PROVIDER_TIMEOUT, canRetry: false });
    const resumed = await renderScreen();
    mounted.push(resumed);
    expect(mockSubmitGenerationJob).toHaveBeenCalledTimes(1);
    await settleOnError(resumed);

    await press(resumed, 'Go home');

    expect(readInitialGenerationRequestId()).toBeNull();
    expect(todayCreateNewAction()).toBe('start-fresh');
  });

  it('retires the request id after a verdict on a job an older build saved without one', async () => {
    mockSubmitGenerationJob.mockResolvedValue({ jobId: 'job-1', devotionalId: 'devo-1' });
    mockPollJobStatus.mockResolvedValue({ status: 'processing' });
    const first = await renderScreen();
    expect(mockSubmitGenerationJob).toHaveBeenCalledTimes(1);
    await act(async () => { first.unmount(); });
    // The record as 1.1.18 saved it: no request id and no format stamp.
    const saved = readInflightGenerationJob()!;
    mmkvStorage.setItem(INFLIGHT_GENERATION_JOB_KEY, JSON.stringify({
      jobId: saved.jobId,
      devotionalId: saved.devotionalId,
      submittedAt: saved.submittedAt,
    }));
    expect(readInflightGenerationJob()).toEqual(expect.objectContaining({ savedByOlderBuild: true }));
    expect(readInitialGenerationRequestId()).not.toBeNull();

    mockPollJobStatus.mockResolvedValue({ status: 'failed', error: PROVIDER_TIMEOUT, canRetry: false });
    const resumed = await renderScreen();
    mounted.push(resumed);
    expect(mockSubmitGenerationJob).toHaveBeenCalledTimes(1);
    await settleOnError(resumed);

    await press(resumed, 'Go home');

    expect(readInitialGenerationRequestId()).toBeNull();
    expect(todayCreateNewAction()).toBe('start-fresh');
  });

  it('keeps the request id when the submission never got an answer', async () => {
    // The POST may have reached the server. The same id is what lets the next
    // submit find that job instead of writing a second series.
    mockSubmitGenerationJob.mockRejectedValue(new Error(EXPO_LOST_CONNECTION));

    const tree = await renderScreen();
    mounted.push(tree);
    const requestId = readInitialGenerationRequestId();
    expect(requestId).not.toBeNull();
    await act(async () => {
      jest.advanceTimersByTime(1000);
    });
    await flush();
    expect(mockSubmitGenerationJob).toHaveBeenCalledTimes(2);
    expect(hasPressable(tree, 'Change my answers')).toBe(false);

    await press(tree, 'Go home');

    expect(mockReplace).toHaveBeenCalledWith('/(tabs)/(today)');
    expect(readInitialGenerationRequestId()).toBe(requestId);
    expect(todayCreateNewAction()).toBe('resume-existing');
  });

  it('keeps the request id when the resubmit after a gone job never got an answer', async () => {
    mockPollJobStatus.mockRejectedValue(Object.assign(new Error('Job not found'), { status: 404 }));
    const tree = await renderSubmittedJob();
    const requestId = readInitialGenerationRequestId();

    // Try again submits fresh under the same request id, and that POST is
    // lost. The earlier verdict says nothing about what it created.
    mockSubmitGenerationJob.mockRejectedValue(new Error(EXPO_LOST_CONNECTION));
    await press(tree, 'Try again');
    expect(mockSubmitGenerationJob).toHaveBeenCalledTimes(2);
    expect(mockSubmitGenerationJob.mock.calls[1][0].requestId).toBe(requestId);
    expect(showsError(tree)).toBe(true);

    await press(tree, 'Go home');

    expect(readInitialGenerationRequestId()).toBe(requestId);
  });

  it('keeps a newer unanswered request id when an older failure push is opened and left', async () => {
    // A new series' POST is lost and the reader goes home. The kept id is
    // the only thing that can find a job the server may have made.
    mockSubmitGenerationJob.mockRejectedValue(new Error(EXPO_LOST_CONNECTION));
    const first = await renderScreen();
    const requestId = readInitialGenerationRequestId();
    expect(requestId).not.toBeNull();
    await act(async () => {
      jest.advanceTimersByTime(1000);
    });
    await flush();
    await press(first, 'Go home');
    await act(async () => {
      first.unmount();
    });
    expect(readInitialGenerationRequestId()).toBe(requestId);

    // iOS kept "We hit a snag" for an older series. Opening it polls that
    // job, which the server failed. Its verdict says nothing about the newer
    // request.
    mockSearchParams.jobId = 'job-old';
    mockSearchParams.devotionalId = 'devo-old';
    mockPollJobStatus.mockResolvedValue({ status: 'failed', error: 'The writer stumbled', canRetry: false });
    const second = await renderScreen();
    mounted.push(second);
    await settleOnError(second);
    expect(mockPollJobStatus).toHaveBeenCalledWith('job-old', expect.any(Number));

    await press(second, 'Go home');

    expect(mockSubmitGenerationJob).toHaveBeenCalledTimes(2);
    expect(readInitialGenerationRequestId()).toBe(requestId);
    expect(todayCreateNewAction()).toBe('resume-existing');
  });
});

describe('H10 generating auto-trial handoff', () => {
  it('routes a declined auto claim to series setup instead of the error card', async () => {
    const { createAutoTrialIntent } = jest.requireActual('../auto-trial-intent') as typeof import('../auto-trial-intent');
    createAutoTrialIntent(makeTrialIntent({ nowMs: Date.parse('2026-09-10T17:00:00.000Z') }));
    useUnfoldStore.setState({
      user: { ...user, hasCompletedOnboarding: true } as UserProfile,
    });
    mockSubmitGenerationJob.mockRejectedValue({ status: 409, code: 'switch_off', message: 'switch_off' });
    const tree = await renderScreen();
    mounted.push(tree);
    // submit rejection -> declined -> setUpSeries -> redirect spans several
    // microtask turns and a React effect flush; settle fully before asserting.
    // The hook races the profile push against PROFILE_PUSH_CAP_MS under fake
    // timers, so advance the clock until the redirect lands (bounded).
    for (let i = 0; i < 30 && mockReplace.mock.calls.length === 0; i += 1) {
      await act(async () => {
        jest.advanceTimersByTime(1_000);
        await Promise.resolve();
        await Promise.resolve();
      });
    }
    expect(mockReplace).toHaveBeenCalledWith({
      pathname: '/onboarding',
      params: { startAt: 'themeType', flow: 'newSeries' },
    });
    expect(tree.root.findAll((n) => (
      typeof n.props?.children === 'string' && n.props.children.includes('isn’t written yet')
    ))).toHaveLength(0);
  });

  it('keeps auto-trial on generating without the screen submit or a generation session write', async () => {
    const { createAutoTrialIntent } = jest.requireActual('../auto-trial-intent') as typeof import('../auto-trial-intent');
    createAutoTrialIntent(makeTrialIntent());
    const sessionBefore = useUnfoldStore.getState().generationSession;
    const tree = await renderScreen();
    mounted.push(tree);
    expect(mockReplace).not.toHaveBeenCalledWith(expect.objectContaining({ pathname: '/series-reveal' }));
    expect(useUnfoldStore.getState().generationSession).toEqual(sessionBefore);
  });

  it('ready copy on the auto path uses trial days, not profile length', async () => {
    const created = createAutoTrialIntent(makeTrialIntent());
    transitionAutoTrialIntent(
      'submitted',
      { jobId: 'job-ready', devotionalId: 'devo-ready' },
      { nowMs: 1_800_000_000_000 },
    );
    transitionAutoTrialIntent('landed', {}, { nowMs: 1_800_000_000_000 });
    mockSearchParams.autoTrialIntentId = created.intentId;

    const createdAt = '2026-09-08T17:00:00.000Z';
    const readySeries = {
      id: 'devo-ready',
      title: 'Trial Series',
      totalDays: 3,
      currentDay: 1,
      days: [{
        id: 'day-1',
        devotionalId: 'devo-ready',
        dayNumber: 1,
        title: 'Day 1',
        scriptureReference: 'Psalm 1:1',
        scriptureText: 'Blessed is the one',
        bodyText: 'Body',
        quotableLine: 'Line',
        isRead: false,
      }],
      createdAt,
      userContext: { name: '', aboutMe: '', currentSituation: '', emotionalState: '' },
      generationMode: 'progressive',
      seriesStartDate: createdAt,
      seriesArc: {
        totalDaysPlanned: 3,
        overarchingTheme: 'theme',
        narrativeShape: 'shape',
        dayHints: [],
        isOpenEnded: false,
        createdAt,
        seriesKind: 'auto_trial',
      },
    } as unknown as Devotional;

    useUnfoldStore.setState({
      user: { ...user, hasCompletedOnboarding: true, devotionalLength: 7 } as unknown as UserProfile,
      devotionals: [readySeries],
      currentDevotionalId: 'devo-ready',
      generationSession: { status: 'idle', devotionalId: null, totalDays: 7, generatedDayNumbers: [] },
    });

    const tree = await renderScreen();
    mounted.push(tree);
    await flush();

    const joined = (children: unknown): string => {
      if (typeof children === 'string' || typeof children === 'number') return String(children);
      if (Array.isArray(children)) return children.map(joined).join('');
      return '';
    };
    const labels = tree.root.findAll((node) => joined(node.props?.children) === 'Your 3-day series');
    expect(labels.length).toBeGreaterThan(0);
    expect(tree.root.findAll((node) => joined(node.props?.children) === 'Your 7-day series')).toHaveLength(0);
    expect(tree.root.findAll((node) => joined(node.props?.children) === 'Day 1: Day 1').length).toBeGreaterThan(0);
  });
});

describe('a series the sync pull landed before /generating resumed its job', () => {
  // A cold relaunch after the job finished: the app-start pull put the series
  // and day 1 in the store before this screen resumed the record.
  async function renderPullFirstCompletion(earlier: Devotional[] = []): Promise<Tree> {
    const createdAt = '2026-09-04T08:05:00.000Z';
    const day = {
      id: 'devo-1:1',
      devotionalId: 'devo-1',
      dayNumber: 1,
      title: 'Trust before understanding',
      scriptureReference: 'Psalm 56:3-4',
      scriptureText: 'When I am afraid, I put my trust in you.',
      bodyText: 'Body',
      quotableLine: 'Line',
      isRead: false,
    };
    useUnfoldStore.setState({
      devotionals: [{
        id: 'devo-1',
        title: 'Learning to Trust Again',
        totalDays: 3,
        currentDay: 1,
        days: [day],
        createdAt,
        seriesStartDate: createdAt,
        userContext: { name: '', aboutMe: '', currentSituation: '', emotionalState: '' },
        generationMode: 'progressive',
      } as Devotional, ...earlier],
      currentDevotionalId: null,
    });
    writeInflightGenerationJob({ jobId: 'job-1', devotionalId: 'devo-1', submittedAt: Date.now() - 30_000 });
    mockPollJobStatus.mockResolvedValue({
      status: 'complete',
      result: { devotionalId: 'devo-1', seriesTitle: 'Learning to Trust Again', totalDays: 3, devotionalDay: day },
    });

    const tree = await renderScreen();
    mounted.push(tree);
    expect(useUnfoldStore.getState().generationSession.status).toBe('complete');
    return tree;
  }

  const earlierSeries = (readDays: number): Devotional => ({
    id: 'devo-0',
    title: 'An earlier series',
    totalDays: 2,
    currentDay: 2,
    days: [1, 2].map((dayNumber) => ({ dayNumber, title: `Day ${dayNumber}`, isRead: dayNumber <= readDays })),
    createdAt: '2026-08-01T08:05:00.000Z',
    archivedAt: '2026-08-04T08:05:00.000Z',
  } as unknown as Devotional);
  const ready = (tree: Tree) => tree.root.findByType(SeriesReady).props;

  it('says the length of the series that landed, not the one last asked for', async () => {
    useUnfoldStore.setState({ user: { ...user, devotionalLength: 14 } as unknown as UserProfile });
    const { totalDays, firstDay } = ready(await renderPullFirstCompletion());

    expect(totalDays).toBe(3);
    expect(firstDay.title).toBe('Trust before understanding');
  });

  it.each([[0, true], [1, true], [2, false]])('explains the stars until every day of a series was read: %i of 2', async (readDays, explains) => {
    expect(ready(await renderPullFirstCompletion([earlierSeries(readDays)])).newToTheSky).toBe(explains);
  });

  it('makes the landed series current', async () => {
    await renderPullFirstCompletion();

    expect(useUnfoldStore.getState().currentDevotionalId).toBe('devo-1');
  });

  it('opens the landed series from Begin Day 1', async () => {
    const tree = await renderPullFirstCompletion();

    await press(tree, 'Begin Day 1');

    expect(mockReplace).toHaveBeenCalledWith({
      pathname: '/(tabs)/(today)/reading',
      params: { devotionalId: 'devo-1' },
    });
  });
});

describe('a finished job for a series deleted here', () => {
  const deletedResult = (devotionalId: string) => ({
    status: 'complete',
    result: { devotionalId, seriesTitle: 'Deleted', totalDays: 3, devotionalDay: { dayNumber: 1, title: 'Day one' } },
  });

  async function settlePoll() {
    await act(async () => { jest.advanceTimersByTime(3_000); });
    await flush();
  }

  // 2026-10-09 release audit round 8 review: the result was refused after the poll stopped, so the screen kept showing generation in progress.
  it('retires the job and its request and opens Today', async () => {
    resetDeletedSeriesForTesting();
    rememberDeletedSeries('devo-1', '2026-10-09T09:00:00.000Z');
    mockSubmitGenerationJob.mockResolvedValue({ jobId: 'job-1', devotionalId: 'devo-1' });
    mockPollJobStatus.mockResolvedValue(deletedResult('devo-1'));
    try {
      const tree = await renderScreen();
      mounted.push(tree);
      await settlePoll();

      expect(mockReplace).toHaveBeenCalledWith('/(tabs)/(today)');
      expect(readInflightGenerationJob()).toBeNull();
      expect(readInitialGenerationRequestId()).toBeNull();
      expect(useUnfoldStore.getState().generationSession.status).toBe('idle');
      expect(useUnfoldStore.getState().devotionals.some((d) => d.id === 'devo-1')).toBe(false);
    } finally {
      resetDeletedSeriesForTesting();
    }
  });

  // 2026-10-09 release audit round 8 review: the trial's refused result read as a lost connection, so the reveal kept polling a finished job.
  it('retires a trial job and opens Today', async () => {
    const created = createAutoTrialIntent(makeTrialIntent());
    transitionAutoTrialIntent('submitted', { jobId: 'job-trial', devotionalId: 'devo-trial' }, { nowMs: 1_800_000_000_000 });
    writeInflightGenerationJob({ jobId: 'job-trial', devotionalId: 'devo-trial', submittedAt: Date.now() - 30_000 });
    mockSearchParams.autoTrialIntentId = created.intentId;
    useUnfoldStore.setState({
      user: { ...user, hasCompletedOnboarding: true } as UserProfile,
      generationSession: { status: 'running', devotionalId: 'devo-trial', totalDays: 3, generatedDayNumbers: [] },
    });
    resetDeletedSeriesForTesting();
    rememberDeletedSeries('devo-trial', '2026-10-09T09:00:00.000Z');
    mockPollJobStatus.mockResolvedValue(deletedResult('devo-trial'));
    try {
      const tree = await renderScreen();
      mounted.push(tree);
      await settlePoll();

      expect(mockReplace).toHaveBeenCalledWith('/(tabs)/(today)');
      expect(readInflightGenerationJob()).toBeNull();
      expect(useUnfoldStore.getState().generationSession.status).toBe('idle');
      expect(useUnfoldStore.getState().devotionals.some((d) => d.id === 'devo-trial')).toBe(false);
      // Round 8 review again: a submitted intent reopened /generating on the deleted job at the next launch.
      expect(readAutoTrialIntent()).toMatchObject({ status: 'abandoned', abandonReason: 'series_deleted' });
    } finally {
      resetDeletedSeriesForTesting();
    }
  });

  // 2026-10-09 release audit round 8 review: the trial hook settled the trial
  // a second time without the undated guard and handed it Today.
  it('keeps an undated trial off Today beside a chosen series the phone holds', async () => {
    const created = createAutoTrialIntent(makeTrialIntent());
    transitionAutoTrialIntent('submitted', { jobId: 'job-trial', devotionalId: 'devo-trial' }, { nowMs: 1_800_000_000_000 });
    writeInflightGenerationJob({ jobId: 'job-trial', devotionalId: 'devo-trial', submittedAt: Date.now() - 30_000 });
    mockSearchParams.autoTrialIntentId = created.intentId;
    useUnfoldStore.setState({
      user: { ...user, hasCompletedOnboarding: true } as UserProfile,
      devotionals: [{
        id: 'held-series', title: 'Held', totalDays: 7, currentDay: 2, days: [], createdAt: '2026-10-05T08:00:00.000Z',
        updatedAt: '2026-10-05T08:00:00.000Z', generationMode: 'progressive',
      } as unknown as Devotional],
      currentDevotionalId: 'held-series',
      generationSession: { status: 'running', devotionalId: 'devo-trial', totalDays: 3, generatedDayNumbers: [] },
    });
    mockPollJobStatus.mockResolvedValue(deletedResult('devo-trial'));
    const tree = await renderScreen();
    mounted.push(tree);
    await settlePoll();

    expect(useUnfoldStore.getState().devotionals.some((d) => d.id === 'devo-trial')).toBe(true);
    expect(useUnfoldStore.getState().currentDevotionalId).not.toBe('devo-trial');
  });
});

async function renderPolling(devotionalLength: number): Promise<Tree> {
  useUnfoldStore.setState({ user: { ...user, devotionalLength } as UserProfile });
  mockSubmitGenerationJob.mockResolvedValue({ jobId: 'job-wait', devotionalId: 'devo-1' });
  mockPollJobStatus.mockResolvedValue({ status: 'processing' });
  const tree = await renderScreen();
  mounted.push(tree);
  return tree;
}

describe('honest wait line on /generating', () => {
  const TWO_MINUTES = 'About 2 minutes.';
  const THREE_MINUTES = 'About 3 minutes.';
  const THIRTY_DAYS = 'About 5 minutes.';
  const LONGER = 'About 5 minutes.';
  const LEAVE_NOTE = 'You’ll get a notification. You can leave.';

  async function renderWaiting(devotionalLength: number): Promise<Tree> {
    useUnfoldStore.setState({ user: { ...user, devotionalLength } as UserProfile });
    mockSubmitGenerationJob.mockReturnValue(new Promise(() => undefined));
    const tree = await renderScreen();
    mounted.push(tree);
    return tree;
  }

  function textNodes(tree: Tree, text: string) {
    return tree.root.findAllByType(Text).filter((node) => node.props.children === text);
  }

  it.each([
    [3, TWO_MINUTES],
    [7, TWO_MINUTES],
    [8, THREE_MINUTES],
    [14, THREE_MINUTES],
    [15, LONGER],
    [21, LONGER],
    [30, THIRTY_DAYS],
  ])('a %i-day series shows one fixed wait line', async (days, line) => {
    const tree = await renderWaiting(days);

    expect(textNodes(tree, line)).toHaveLength(1);
    expect(JSON.stringify(tree.toJSON())).not.toContain(LEAVE_NOTE);
  });

  it('keeps one wait line while the waiting messages step forward, then holds the last', async () => {
    // The screen draws the same lines for today's date and this install.
    const lines = generatingStatusLines(copyVariationFor(new Date()));
    const tree = await renderWaiting(7);
    expect(textNodes(tree, lines[0])).toHaveLength(1);

    await act(async () => {
      jest.advanceTimersByTime(3800);
    });
    await flush();

    expect(textNodes(tree, lines[1])).toHaveLength(1);
    expect(textNodes(tree, TWO_MINUTES)).toHaveLength(1);

    await act(async () => {
      jest.advanceTimersByTime(3800 * lines.length);
    });
    await flush();

    // No loop back to the first line: the last one holds.
    expect(textNodes(tree, lines[lines.length - 1])).toHaveLength(1);
    expect(textNodes(tree, lines[0])).toHaveLength(0);
  });

  it('holds the line while a dropped connection shows Reconnecting…, then shows the line it paused on', async () => {
    // The first submission loses its connection, and the screen submits
    // again. That attempt is held for five 3.8 s cycles behind 'Reconnecting…'.
    const lines = generatingStatusLines(copyVariationFor(new Date()));
    const held = deferred<{ jobId: string; devotionalId: string }>();
    mockSubmitGenerationJob
      .mockRejectedValueOnce(new Error(EXPO_LOST_CONNECTION))
      .mockReturnValueOnce(held.promise);
    mockPollJobStatus.mockReturnValue(new Promise(() => undefined));
    const tree = await renderWaiting(7);
    expect(textNodes(tree, RECONNECTING)).toHaveLength(1);

    await act(async () => {
      jest.advanceTimersByTime(3800 * 5);
    });
    await flush();
    expect(mockSubmitGenerationJob).toHaveBeenCalledTimes(2);
    expect(textNodes(tree, RECONNECTING)).toHaveLength(1);

    await act(async () => {
      held.resolve({ jobId: 'job-held', devotionalId: 'devo-held' });
    });
    await flush();
    // None of the five cycles moved the line while nobody could see it.
    expect(textNodes(tree, RECONNECTING)).toHaveLength(0);
    expect(textNodes(tree, lines[0])).toHaveLength(1);
  });

  it('starts the waiting lines over when Try again starts a new wait', async () => {
    const lines = generatingStatusLines(copyVariationFor(new Date()));
    let failFirstWait!: (error: Error) => void;
    mockSubmitGenerationJob.mockReturnValueOnce(new Promise((_resolve, reject) => {
      failFirstWait = reject;
    }));
    const tree = await renderWaiting(7);

    // A first wait long enough to reach the held last line, then a failure.
    await act(async () => {
      jest.advanceTimersByTime(3800 * lines.length);
    });
    await flush();
    expect(textNodes(tree, lines[lines.length - 1])).toHaveLength(1);
    await act(async () => {
      failFirstWait(new Error('Request rejected'));
    });
    await flush();

    mockAnimatedTextRenders.length = 0;
    await press(tree, 'Try again');
    expect(textNodes(tree, lines[0])).toHaveLength(1);
    expect(textNodes(tree, lines[lines.length - 1])).toHaveLength(0);
    // The retry's first frame is already the first line: the held last line
    // never renders again, not even for one frame before an effect.
    const retryLines = mockAnimatedTextRenders.filter((line) => lines.includes(line as string));
    expect(retryLines[0]).toBe(lines[0]);
    expect(retryLines).not.toContain(lines[lines.length - 1]);

    await act(async () => {
      jest.advanceTimersByTime(3800);
    });
    await flush();
    expect(textNodes(tree, lines[1])).toHaveLength(1);
  });

  it.each([
    [30, THIRTY_DAYS],
    [21, LONGER],
  ])('a %i-day series with notifications on says the reader can leave', async (days, line) => {
    mockAreNotificationsEnabled.mockResolvedValue(true);
    mockRegisterPushToken.mockResolvedValue('registered');
    const tree = await renderWaiting(days);

    expect(textNodes(tree, `${line} ${LEAVE_NOTE}`)).toHaveLength(1);
  });

  it('a long series with notifications off does not promise a notification', async () => {
    const tree = await renderWaiting(30);

    expect(textNodes(tree, THIRTY_DAYS)).toHaveLength(1);
    expect(JSON.stringify(tree.toJSON())).not.toContain(LEAVE_NOTE);
  });

  it('a long series whose token registration failed does not promise a notification', async () => {
    mockAreNotificationsEnabled.mockResolvedValue(true);
    mockRegisterPushToken.mockResolvedValue('failed');
    const tree = await renderWaiting(30);

    expect(textNodes(tree, THIRTY_DAYS)).toHaveLength(1);
    expect(JSON.stringify(tree.toJSON())).not.toContain(LEAVE_NOTE);
  });

  it('a 14-day series with notifications on keeps the short line', async () => {
    mockAreNotificationsEnabled.mockResolvedValue(true);
    mockRegisterPushToken.mockResolvedValue('registered');
    const tree = await renderWaiting(14);

    expect(textNodes(tree, THREE_MINUTES)).toHaveLength(1);
    expect(JSON.stringify(tree.toJSON())).not.toContain(LEAVE_NOTE);
  });

  describe('one notification promise at a time', () => {
    const joined = (children: unknown): string => {
      if (typeof children === 'string' || typeof children === 'number') return String(children);
      if (Array.isArray(children)) return children.map(joined).join('');
      return '';
    };

    function notificationPromises(tree: Tree): string[] {
      return tree.root.findAllByType(Text)
        .map((node) => joined(node.props.children))
        .filter((text) => /We\u2019ll notify you|You\u2019ll get a notification/.test(text));
    }

    async function renderAccepted(devotionalLength: number): Promise<Tree> {
      const tree = await renderPolling(devotionalLength);
      findPressable(tree, GO_HOME_LABEL);
      return tree;
    }

    beforeEach(() => {
      mockAreNotificationsEnabled.mockResolvedValue(true);
      mockRegisterPushToken.mockResolvedValue('registered');
    });

    it('a 30-day series says it once on the wait line before the job is accepted', async () => {
      const tree = await renderWaiting(30);

      expect(notificationPromises(tree)).toEqual([`${THIRTY_DAYS} ${LEAVE_NOTE}`]);
    });

    it('a 30-day series says it once on the wait line after the job is accepted', async () => {
      const tree = await renderAccepted(30);

      expect(notificationPromises(tree)).toEqual([`${THIRTY_DAYS} ${LEAVE_NOTE}`]);
      expect(textNodes(tree, 'We\u2019ll keep writing while you\u2019re away.')).toHaveLength(1);
    });

    it('a 7-day series keeps its one promise beside the exit', async () => {
      const tree = await renderAccepted(7);

      expect(notificationPromises(tree)).toEqual([
        'We\u2019ll keep writing while you\u2019re away.\nWe\u2019ll notify you when it\u2019s ready.',
      ]);
      expect(textNodes(tree, TWO_MINUTES)).toHaveLength(1);
    });
  });
});

describe('long-running copy on /generating follows the series length', () => {
  const LONG_RUNNING = 'Still writing';

  async function advancePolling(ms: number) {
    for (let elapsed = 0; elapsed < ms; elapsed += 5000) {
      await act(async () => {
        jest.advanceTimersByTime(5000);
      });
      await flush();
    }
  }

  it.each([
    [3, SHORT_SERIES_LONG_RUNNING_AFTER_MS],
    [30, LONG_SERIES_LONG_RUNNING_AFTER_MS],
  ])('softens a %i-day wait only at its long-running threshold', async (days, thresholdMs) => {
    const tree = await renderPolling(days);

    await advancePolling(thresholdMs - 30_000);
    expect(JSON.stringify(tree.toJSON())).not.toContain(LONG_RUNNING);

    await advancePolling(60_000);
    expect(JSON.stringify(tree.toJSON())).toContain(LONG_RUNNING);
  });

  it('softens a 3-day trial wait four minutes after the trial job is accepted', async () => {
    const nowMs = Date.now();
    const created = createAutoTrialIntent(makeTrialIntent({
      purchasedAt: new Date(nowMs).toISOString(),
      expiresAt: new Date(nowMs + 3 * 24 * 60 * 60_000).toISOString(),
      switchFetchedAt: new Date(nowMs).toISOString(),
      nowMs,
    }));
    mockSearchParams.autoTrialIntentId = created.intentId;
    useUnfoldStore.setState({ user: { ...user, hasCompletedOnboarding: true, devotionalLength: 30 } as UserProfile });
    mockSubmitGenerationJob.mockResolvedValue({ jobId: 'job-trial', devotionalId: 'devo-trial' });
    mockPollJobStatus.mockResolvedValue({ status: 'processing' });
    const tree = await renderScreen();
    mounted.push(tree);

    await advancePolling(SHORT_SERIES_LONG_RUNNING_AFTER_MS - 30_000);
    expect(readAutoTrialIntent()?.status).toBe('submitted');
    expect(JSON.stringify(tree.toJSON())).toContain('About 2 minutes.');
    expect(JSON.stringify(tree.toJSON())).not.toContain(LONG_RUNNING);

    await advancePolling(60_000);
    expect(JSON.stringify(tree.toJSON())).toContain(LONG_RUNNING);
  });
});
