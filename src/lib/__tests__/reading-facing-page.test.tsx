/* eslint-disable import/first */
/**
 * The facing page (DESIGN.md, accepted 2026-09-14). On a paired window the
 * reflection questions and the response sit beside the reading. This file
 * drives the production reader, DevotionalContent, and InlineReflectionJournal
 * through a window change and checks what a person would see.
 */
import React from 'react';

const renderer = require('react-test-renderer');
const { act } = renderer;

const DEVOTIONAL_ID = 'devo-facing-page';
const QUESTION = 'Where did you notice rest today?';
const SECOND_QUESTION = 'What would you set down tomorrow?';
const DRAFT = 'In the walk home, before the phone came out.';

// The day the reader opens. A test can open another day of the series.
const mockReaderParams: { devotionalId: string; dayNumber: string; focus?: string } = { devotionalId: 'devo-facing-page', dayNumber: '1' };
const mockPush = jest.fn();
const mockReplace = jest.fn();
let mockReducedMotion = true;
const mockWindow = { width: 390, height: 844, insetTop: 47, insetBottom: 34, insetLeft: 0, insetRight: 0 };

jest.mock('@/components/light/useLightSeen', () => ({ useLightSeen: () => false }));
jest.mock('@/hooks/useAdaptiveLayout', () => ({
  useAdaptiveLayout: () => jest.requireActual('@/lib/adaptive-layout').resolveAdaptiveLayout(mockWindow),
}));

jest.mock('expo-notifications', () => ({
  __esModule: true,
  setNotificationHandler: jest.fn(),
  addNotificationResponseReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
  getLastNotificationResponseAsync: jest.fn(async () => null),
  clearLastNotificationResponseAsync: jest.fn(async () => undefined),
  getPermissionsAsync: jest.fn(async () => ({ status: 'granted' })),
  requestPermissionsAsync: jest.fn(async () => ({ status: 'granted' })),
  scheduleNotificationAsync: jest.fn(async () => 'notif-id'),
  cancelScheduledNotificationAsync: jest.fn(async () => undefined),
  cancelAllScheduledNotificationsAsync: jest.fn(async () => undefined),
  getAllScheduledNotificationsAsync: jest.fn(async () => []),
  setNotificationCategoryAsync: jest.fn(async () => undefined),
  setNotificationChannelAsync: jest.fn(async () => undefined),
  AndroidImportance: { HIGH: 4, MAX: 5, DEFAULT: 3 },
  SchedulableTriggerInputTypes: { DAILY: 'daily', TIME_INTERVAL: 'time_interval', DATE: 'date' },
}));

jest.mock('expo-router', () => ({
  router: { replace: jest.fn(), push: jest.fn() },
  useRouter: () => ({
    canGoBack: () => true,
    replace: mockReplace,
    push: mockPush,
    back: jest.fn(),
    setParams: jest.fn(),
  }),
  useLocalSearchParams: () => mockReaderParams,
  useSegments: () => ['(tabs)', '(today)', 'reading'],
  useNavigation: () => ({ getState: () => ({ index: 1, routes: [] }), addListener: jest.fn(() => jest.fn()) }),
  useIsFocused: () => true,
  useFocusEffect: () => undefined,
}));

jest.mock('expo-device', () => ({ isDevice: false }));
jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { expoConfig: { extra: { eas: { projectId: 'test-project' }, buildProfile: 'development' } } },
}));
jest.mock('../api-config', () => ({
  PRIMARY_BACKEND_URL: 'https://example.test',
  getAuthHeaders: jest.fn(async () => ({ 'Content-Type': 'application/json' })),
}));
// Device storage, kept here so a test can start with none.
const mockMmkvValues = new Map<string, string>();
jest.mock('../mmkv-storage', () => {
  // Read when called, not when the factory runs, which is before this file's consts.
  return {
    mmkvStorage: {
      getItem: jest.fn((key: string) => mockMmkvValues.get(key) ?? null),
      setItem: jest.fn((key: string, value: string) => {
        mockMmkvValues.set(key, value);
      }),
      removeItem: jest.fn((key: string) => {
        mockMmkvValues.delete(key);
      }),
    },
    getDeviceId: jest.fn(() => 'test-device-id'),
    getSharedEncryptionKey: jest.fn(() => 'test-key'),
    isRecoverySession: jest.fn(() => false),
  };
});
jest.mock('../auto-trial-intent', () => ({
  readAutoTrialIntent: jest.fn(() => null),
  transitionAutoTrialIntent: jest.fn(),
}));
jest.mock('../logger', () => ({ logger: { log: jest.fn(), warn: jest.fn(), error: jest.fn() } }));
jest.mock('../bug-logger', () => ({ logBugError: jest.fn(), logBugEvent: jest.fn() }));
jest.mock('../analytics', () => ({ logEvent: jest.fn(), AnalyticsEvents: {} }));
jest.mock('../sentry', () => ({ addAppBreadcrumb: jest.fn() }));
jest.mock('@react-native-community/netinfo', () => ({
  __esModule: true,
  default: {
    fetch: jest.fn(async () => ({ isConnected: true, isInternetReachable: true })),
    addEventListener: jest.fn(() => jest.fn()),
  },
}));
jest.mock('react-native-keyboard-controller', () => ({
  KeyboardStickyView: require('react-native').View,
}));
jest.mock('react-native-gesture-handler', () => {
  const { View } = require('react-native');
  const chain = () => {
    const api: Record<string, unknown> = {};
    for (const method of ['hitSlop', 'activeOffsetX', 'enabled', 'onStart', 'onUpdate', 'onEnd', 'onFinalize']) {
      api[method] = () => api;
    }
    return api;
  };
  return { Gesture: { Pan: () => chain() }, GestureDetector: View };
});
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: require('react-native').View,
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(),
  notificationAsync: jest.fn(),
  selectionAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
}));
jest.mock('react-native-reanimated', () => {
  const { View, ScrollView } = require('react-native');
  const chain: Record<string, unknown> = {};
  chain.duration = () => chain;
  chain.delay = () => chain;
  chain.easing = () => chain;
  return {
    __esModule: true,
    default: { View, ScrollView, createAnimatedComponent: (component: unknown) => component },
    FadeIn: chain,
    FadeOut: chain,
    FadeInDown: chain,
    LayoutAnimationConfig: function LayoutAnimationConfig({ children }: { children: React.ReactNode }) {
      return children;
    },
    SlideInDown: chain,
    SlideOutDown: chain,
    Easing: { cubic: 'cubic', ease: 'ease', out: () => 'out', in: () => 'in', inOut: () => 'inOut', bezier: () => 'bezier' },
    useSharedValue: (value: unknown) => ({ value }),
    useAnimatedStyle: () => ({}),
    useAnimatedProps: (factory: () => unknown) => factory(),
    cancelAnimation: jest.fn(),
    useAnimatedScrollHandler: () => ({}),
    withTiming: (value: unknown) => value,
    withRepeat: (value: unknown) => value,
    withSequence: (value: unknown) => value,
    withSpring: (value: unknown) => value,
    withDelay: (_delay: number, value: unknown) => value,
    runOnJS: (fn: (...args: unknown[]) => void) => fn,
    useReducedMotion: () => mockReducedMotion,
  };
});
jest.mock('@/lib/theme', () => ({
  useTheme: () => ({
    isDark: true,
    colors: new Proxy({}, { get: (_target, prop) => (typeof prop === 'string' ? '#888888' : undefined) }),
  }),
}));
jest.mock('@/components/icons', () => new Proxy({}, { get: () => () => null }));
jest.mock('@/components/ui/Toast', () => ({ Toast: () => null }));
// The overlay's last props, so a test can read the completion it was given.
type MockCelebrationProps = { visible?: boolean; type?: 'day' | 'series'; ordinal?: number; nextStep?: { detail: string } };
let mockCelebrationProps: MockCelebrationProps | null = null;
jest.mock('@/components/CompletionCelebration', () => ({
  CompletionCelebration: (props: MockCelebrationProps) => {
    mockCelebrationProps = props;
    return null;
  },
}));
jest.mock('@/components/reading/StudyMethodSheet', () => ({ StudyMethodSheet: () => null }));
let mockMoreProps: { visible: boolean; onPrayer: () => void } | null = null;
jest.mock('@/components/reading/MoreFromThisDaySheet', () => ({
  MoreFromThisDaySheet: (props: typeof mockMoreProps) => { mockMoreProps = props; return null; },
}));
jest.mock('@/components/reading/ReaderOutlineSheet', () => ({ ReaderOutlineSheet: () => null }));
jest.mock('@/components/ScriptureTapSheet', () => ({ ScriptureTapSheet: () => null }));
jest.mock('@/components/reading/DevotionalReaderPreferencesSheet', () => ({
  DevotionalReaderPreferencesSheet: () => null,
}));
jest.mock('@/components/PremiumFeatureSheet', () => ({ PremiumFeatureSheet: () => null }));
jest.mock('@/components/ambient/AmbientMusicEntry', () => ({ AmbientMusicEntry: () => null }));
jest.mock('@/components/reading/DevotionalWebView', () => ({ DevotionalWebView: () => null }));
jest.mock('@/lib/bible-api', () => ({
  fetchVerse: jest.fn(async () => null),
  fetchVerseLocal: jest.fn(async () => null),
}));
jest.mock('@/hooks/useAutoHide', () => ({ useAutoHide: () => undefined }));
jest.mock('@/hooks/usePremiumAccessPolicy', () => ({ usePremiumAccessPolicy: () => 'granted' }));
jest.mock('@/hooks/useCrossTabBack', () => ({ useCrossTabBack: () => ({ handleBack: jest.fn() }) }));
jest.mock('@/hooks/useGeneratedDayWatch', () => ({
  useGeneratedDayWatch: () => ({
    state: { status: 'idle' },
    checkAgain: jest.fn(async () => undefined),
    retry: jest.fn(async () => undefined),
  }),
}));
jest.mock('@/lib/widget-bridge', () => ({
  syncWidgets: jest.fn(),
}));
jest.mock('@/lib/day-completion-cue', () => ({ emitDayCompletionCueAfterSave: jest.fn() }));
jest.mock('@/lib/ambient-audio-feature', () => ({ isAmbientAudioEnabled: () => false }));
jest.mock('@/lib/qa-tools', () => ({ isQaToolsEnabled: () => false }));
jest.mock('@/lib/useReadingFont', () => ({
  useReadingFont: () => ({ body: 'Body', bodyItalic: 'BodyItalic', display: 'Display', displayItalic: 'DisplayItalic' }),
}));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: require('react-native').View }));
jest.mock('expo-blur', () => ({ BlurView: require('react-native').View }));
jest.mock('expo-file-system/legacy', () => ({
  documentDirectory: 'file:///documents/',
  cacheDirectory: 'file:///cache/',
  deleteAsync: jest.fn(async () => undefined),
  readDirectoryAsync: jest.fn(async () => []),
  getInfoAsync: jest.fn(async () => ({ exists: false })),
  makeDirectoryAsync: jest.fn(async () => undefined),
  downloadAsync: jest.fn(async () => ({ status: 200 })),
  createDownloadResumable: jest.fn(() => ({ downloadAsync: jest.fn(async () => ({ status: 200 })) })),
}));
jest.mock('expo-file-system', () => ({ File: jest.fn(), Paths: { cache: '' }, Directory: jest.fn() }));
jest.mock('expo-store-review', () => ({
  isAvailableAsync: jest.fn(async () => false),
  requestReview: jest.fn(async () => undefined),
}));
jest.mock('expo-application', () => ({ nativeApplicationVersion: '1.0.0', nativeBuildVersion: '1' }));
jest.mock('expo-widgets', () => ({
  createWidget: jest.fn(() => () => null),
}));
jest.mock('expo/fetch', () => ({ fetch: jest.fn() }));
jest.mock('expo-sqlite', () => ({ openDatabaseAsync: jest.fn(async () => ({})) }));
jest.mock('expo-asset', () => ({ Asset: { fromModule: jest.fn(() => ({ downloadAsync: jest.fn() })) } }));
jest.mock('@expo/ui/swift-ui', () => new Proxy({}, { get: () => () => null }));
jest.mock('react-native-purchases', () => ({
  __esModule: true,
  default: {
    getCustomerInfo: jest.fn(async () => ({ entitlements: { active: {} } })),
    addCustomerInfoUpdateListener: jest.fn(),
  },
}));

import type { CheckIn, Devotional, UserProfile } from '@/lib/store';
import { DarkColors } from '@/constants/colors';
import { ACT_OUTCOME_NOTES, actOutcomeNote, completionCopy, completionVariation } from '@/constants/daily-copy';
import { OnboardingCelebration } from '@/components/onboarding/OnboardingCelebration';
import { copySeed } from '@/lib/copy-variation';
import { withOnboardingFirstReadingArc } from '@/lib/auto-trial-series';
import { landFirstDays } from '@/lib/first-days-landing';
import { FIRST_DAYS_KEY, writeFirstDays } from '@/lib/first-days-record';
const { ReadingScreen } = require('@/app/(tabs)/(today)/reading');
const { useUnfoldStore } = require('@/lib/store') as typeof import('@/lib/store');
const { DevotionalContent } = require('@/components/reading/DevotionalContent');
const { FacingPanes } = require('@/components/ui/FacingPanes');
const { PressScale } = require('@/components/ui/PressScale');
const { InlineReflectionJournal } = require('@/components/reading/InlineReflectionJournal');

type Node = {
  type: unknown;
  props: Record<string, unknown>;
  parent: Node | null;
  children: Array<Node | string>;
  findAllByProps: (props: Record<string, unknown>) => Node[];
  findByType: (type: unknown) => Node;
  findAllByType: (type: unknown) => Node[];
};
type ReaderTree = { root: Node; update: (element: React.ReactElement) => void; unmount: () => void };

const PHONE = { width: 390, height: 844, insetTop: 47, insetBottom: 34, insetLeft: 0, insetRight: 0 };
const DUO_OPEN = { width: 951, height: 669, insetTop: 24, insetBottom: 20, insetLeft: 0, insetRight: 0 };
const IPAD_UPRIGHT = { width: 834, height: 1210, insetTop: 24, insetBottom: 20, insetLeft: 0, insetRight: 0 };
const DUO_UPRIGHT = { width: 669, height: 951, insetTop: 24, insetBottom: 20, insetLeft: 0, insetRight: 0 };

function seedReader(dayOverrides: Record<string, unknown> = {}) {
  useUnfoldStore.setState({
    user: { name: 'Ada', fontSize: 'medium', isPremium: true, hasCompletedOnboarding: true } as unknown as UserProfile,
    devotionals: [{
      id: DEVOTIONAL_ID,
      title: 'Rest',
      totalDays: 7,
      currentDay: 1,
      createdAt: '2026-09-20T12:00:00.000Z',
      days: [{
        id: `${DEVOTIONAL_ID}-1`,
        devotionalId: DEVOTIONAL_ID,
        dayNumber: 1,
        title: 'Room to breathe',
        scriptureReference: 'Matthew 11:28',
        scriptureText: 'Come to me.',
        bodyText: 'Body',
        quotableLine: 'Quote',
        closingPrayer: 'Teach me to rest in you.',
        isRead: false,
        reflectionQuestions: [QUESTION, SECOND_QUESTION],
        ...dayOverrides,
      }],
    } as unknown as Devotional],
    currentDevotionalId: DEVOTIONAL_ID,
    journalEntries: [],
    checkIns: [],
    bookmarks: [],
    highlights: [],
  });
}

function responseInputs(root: Node, question = QUESTION) {
  return root.findAllByProps({ accessibilityLabel: `Your response to: ${question}` })
    .filter((node) => typeof node.type === 'string' && typeof node.props.onChangeText === 'function');
}

function isHiddenFromAccessibility(node: Node) {
  for (let current: Node | null = node; current; current = current.parent) {
    if (current.props.accessibilityElementsHidden === true) return true;
  }
  return false;
}

function stayButtons(root: Node, subject: 'prayer' | 'passage' = 'prayer') {
  return root.findAllByProps({ accessibilityHint: `Opens this ${subject} on its own, full screen` })
    .filter((node) => typeof node.props.onPress === 'function');
}

/** The pane slots FacingPanes renders, in order: first, gutter, second. */
function paneSlots(root: Node) {
  let container = root.findByType(FacingPanes);
  for (;;) {
    const nodes = container.children.filter((child): child is Node => typeof child !== 'string');
    if (nodes.length !== 1) return nodes;
    container = nodes[0];
  }
}

function tapQuestion(root: Node, number: number, question: string) {
  const [card] = root.findAllByProps({ accessibilityLabel: `Reflection question ${number}: ${question}` })
    .filter((node) => typeof node.props.onPress === 'function');
  act(() => {
    (card.props.onPress as () => void)();
  });
}

function isInsideFacingPage(root: Node, input: Node) {
  return root.findAllByProps({ testID: 'reflection-facing-page' })
    .some((page) => page.findAllByProps({ accessibilityLabel: input.props.accessibilityLabel }).includes(input));
}

async function renderAt(window: typeof PHONE): Promise<ReaderTree> {
  Object.assign(mockWindow, window);
  let tree: ReaderTree;
  await act(async () => {
    tree = renderer.create(<ReadingScreen />);
  });
  return tree!;
}

async function resizeTo(tree: ReaderTree, window: typeof PHONE) {
  Object.assign(mockWindow, window);
  await act(async () => {
    tree.update(<ReadingScreen />);
  });
}

describe('reader facing page', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    Reflect.deleteProperty(mockWindow, 'fontScale');
    useUnfoldStore.getState().reset();
    seedReader();
  });

  afterEach(() => {
    useUnfoldStore.getState().reset();
  });

  it('keeps reflection inline on a phone', async () => {
    const tree = await renderAt(PHONE);
    expect(tree.root.findAllByProps({ testID: 'reflection-facing-page' })).toHaveLength(0);
    expect(tree.root.findAllByProps({ testID: 'reading-reflection-section' }).length).toBeGreaterThan(0);
    expect(responseInputs(tree.root)).toHaveLength(1);
    act(() => tree.unmount());
  });

  it.each([
    ['iPhone Duo', DUO_UPRIGHT],
    ['iPad', IPAD_UPRIGHT],
  ])('is one page on an upright %s, with the reflection after the reading', async (_label, window) => {
    const tree = await renderAt(window);
    expect(tree.root.findByType(FacingPanes).props.panes).toBeNull();
    expect(tree.root.findAllByProps({ testID: 'reflection-facing-page' })).toHaveLength(0);
    expect(tree.root.findAllByProps({ testID: 'reading-reflection-section' }).length).toBeGreaterThan(0);
    act(() => tree.unmount());
  });

  it('is one page sideways too when the reader wants that', async () => {
    useUnfoldStore.getState().setReadingPages('sideways', 'one');
    const tree = await renderAt(DUO_OPEN);
    expect(tree.root.findByType(FacingPanes).props.panes).toBeNull();
    expect(tree.root.findAllByProps({ testID: 'reading-reflection-section' }).length).toBeGreaterThan(0);
    act(() => tree.unmount());
  });

  it.each([
    ['open', DUO_OPEN],
    ['upright, as chosen', DUO_UPRIGHT],
  ])('moves the one reflection journal to the facing page on a Duo %s', async (_label, window) => {
    useUnfoldStore.getState().setReadingPages('upright', 'reading-first');
    const tree = await renderAt(window);
    expect(tree.root.findAllByProps({ testID: 'reading-reflection-section' })).toHaveLength(0);
    const inputs = responseInputs(tree.root);
    expect(inputs).toHaveLength(1);
    expect(isInsideFacingPage(tree.root, inputs[0])).toBe(true);
    act(() => tree.unmount());
  });

  it('reflows the reading once when pairing starts and once when it ends', async () => {
    const tree = await renderAt(PHONE);
    const generation = () => tree.root.findByType(DevotionalContent).props.layoutGeneration as number;
    const start = generation();
    await resizeTo(tree, DUO_OPEN);
    expect(generation()).toBe(start + 1);
    await resizeTo(tree, PHONE);
    expect(generation()).toBe(start + 2);
    act(() => tree.unmount());
  });

  it('carries an unsaved draft across opening and closing the device', async () => {
    // An earlier answer is saved, so the incoming journal starts from the store.
    const store = useUnfoldStore.getState();
    const entryId = store.addJournalEntry({ devotionalId: DEVOTIONAL_ID, dayNumber: 1, content: '' });
    store.updateQuestionResponse(entryId, QUESTION, 'In the walk home.');
    const tree = await renderAt(PHONE);
    const phoneInput = responseInputs(tree.root)[0] as unknown as { props: { onFocus?: () => void; onChangeText: (text: string) => void } };
    act(() => {
      phoneInput.props.onFocus?.();
      phoneInput.props.onChangeText(DRAFT);
    });

    await resizeTo(tree, DUO_OPEN);
    const facingInputs = responseInputs(tree.root);
    expect(facingInputs).toHaveLength(1);
    expect(isInsideFacingPage(tree.root, facingInputs[0])).toBe(true);
    expect(facingInputs[0].props.value).toBe(DRAFT);
    expect(
      useUnfoldStore.getState().getJournalEntry(DEVOTIONAL_ID, 1)?.questionResponses?.[0]?.response,
    ).toBe(DRAFT);

    await resizeTo(tree, PHONE);
    const inlineInputs = responseInputs(tree.root);
    expect(inlineInputs).toHaveLength(1);
    expect(isInsideFacingPage(tree.root, inlineInputs[0])).toBe(false);
    expect(inlineInputs[0].props.value).toBe(DRAFT);
    act(() => tree.unmount());
  });

  it('keeps words typed on the facing page when the device closes before they save', async () => {
    const tree = await renderAt(DUO_OPEN);
    const facingInput = responseInputs(tree.root)[0] as unknown as { props: { onFocus?: () => void; onChangeText: (text: string) => void } };
    expect(isInsideFacingPage(tree.root, facingInput as never)).toBe(true);
    act(() => {
      facingInput.props.onFocus?.();
      facingInput.props.onChangeText(DRAFT);
    });

    await resizeTo(tree, PHONE);
    const inlineInputs = responseInputs(tree.root);
    expect(inlineInputs).toHaveLength(1);
    expect(isInsideFacingPage(tree.root, inlineInputs[0])).toBe(false);
    expect(inlineInputs[0].props.value).toBe(DRAFT);
    expect(
      useUnfoldStore.getState().getJournalEntry(DEVOTIONAL_ID, 1)?.questionResponses?.[0]?.response,
    ).toBe(DRAFT);
    act(() => tree.unmount());
  });

  it('opens the prayer session for the day being read, from More from this day', async () => {
    const tree = await renderAt(DUO_OPEN);
    expect(stayButtons(tree.root)).toHaveLength(0);
    act(() => mockMoreProps?.onPrayer());
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/stay',
      params: { devotionalId: DEVOTIONAL_ID, dayNumber: '1', focus: 'prayer' },
    });
    act(() => tree.unmount());
  });

  it('opens the passage session for the day being read', async () => {
    const tree = await renderAt(PHONE);
    const [stay] = stayButtons(tree.root, 'passage');
    act(() => {
      (stay.props.onPress as () => void)();
    });
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/stay',
      params: { devotionalId: DEVOTIONAL_ID, dayNumber: '1', focus: 'passage' },
    });
    act(() => tree.unmount());
  });

  it('pairs a day without questions on a wide window and keeps the header in the first pane', async () => {
    seedReader({ reflectionQuestions: undefined });
    const tree = await renderAt(DUO_OPEN);
    expect(tree.root.findByType(FacingPanes).props.panes).toMatchObject({ axis: 'row' });
    expect(tree.root.findByType(DevotionalContent).props.reflectionPlacement).toBe('inline');

    const slots = paneSlots(tree.root);
    expect(slots).toHaveLength(3);
    const [first, , second] = slots;
    expect(first.findAllByProps({ testID: 'reader-header' }).length).toBeGreaterThan(0);
    expect(second.findAllByProps({ testID: 'reflection-facing-page' }).length).toBeGreaterThan(0);
    expect(second.findAllByProps({ testID: 'reflection-facing-epigraph' }).length).toBeGreaterThan(0);
    expect(tree.root.findAllByType(InlineReflectionJournal)).toHaveLength(0);
    act(() => tree.unmount());
  });

  it('keeps a stacked column unpaired for a day without questions', async () => {
    seedReader({ reflectionQuestions: undefined });
    useUnfoldStore.getState().setReadingPages('upright', 'reading-first');
    const tree = await renderAt(DUO_UPRIGHT);
    expect(tree.root.findByType(FacingPanes).props.panes).toBeNull();
    act(() => tree.unmount());
  });
});

describe('reader continuity across a pane change', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    Reflect.deleteProperty(mockWindow, 'fontScale');
    useUnfoldStore.getState().reset();
    seedReader();
  });

  afterEach(() => {
    jest.restoreAllMocks();
    mockReducedMotion = true;
    useUnfoldStore.getState().reset();
  });

  it('plays the question entrance once and not again on a pane handoff', async () => {
    const { LayoutAnimationConfig } = require('react-native-reanimated');
    const tree = await renderAt(PHONE);
    expect(tree.root.findAllByType(LayoutAnimationConfig)).toHaveLength(0);

    await resizeTo(tree, DUO_OPEN);
    expect(tree.root.findAllByType(InlineReflectionJournal)).toHaveLength(1);
    const [page] = tree.root.findAllByProps({ testID: 'reflection-facing-page' });
    const [config] = page.findAllByType(LayoutAnimationConfig);
    expect(config.props.skipEntering).toBe(true);
    act(() => tree.unmount());
  });

  it('reopens the question the person had open, after a stop on the page that shows only the first', async () => {
    const tree = await renderAt(DUO_OPEN);
    tapQuestion(tree.root, 2, SECOND_QUESTION);
    expect(responseInputs(tree.root, SECOND_QUESTION)).toHaveLength(1);

    await resizeTo(tree, PHONE);
    expect(responseInputs(tree.root)).toHaveLength(1);
    expect(responseInputs(tree.root, SECOND_QUESTION)).toHaveLength(0);

    await resizeTo(tree, DUO_OPEN);
    const facing = responseInputs(tree.root, SECOND_QUESTION);
    expect(facing).toHaveLength(1);
    expect(isInsideFacingPage(tree.root, facing[0])).toBe(true);
    expect(responseInputs(tree.root)).toHaveLength(0);
    act(() => tree.unmount());
  });

  it.each([
    ['moves the desk with the keyboard', false],
    ['moves the desk without animation under Reduce Motion', true],
  ])('%s', async (_label, reducedMotion) => {
    mockReducedMotion = reducedMotion;
    const { Keyboard, LayoutAnimation } = require('react-native');
    const configureNext = jest.spyOn(LayoutAnimation, 'configureNext').mockImplementation(() => undefined);
    const keyboardListeners = new Map<string, (event: unknown) => void>();
    jest.spyOn(Keyboard, 'addListener').mockImplementation(((event: string, listener: (event: unknown) => void) => {
      keyboardListeners.set(event, listener);
      return { remove: jest.fn() };
    }) as never);
    useUnfoldStore.getState().setReadingPages('upright', 'reading-first');
    const tree = await renderAt(DUO_UPRIGHT);
    const input = responseInputs(tree.root)[0] as unknown as { props: { onFocus: () => void } };
    act(() => {
      input.props.onFocus();
    });
    configureNext.mockClear();
    act(() => {
      keyboardListeners.get('keyboardWillShow')?.({ duration: 250, easing: 'keyboard', endCoordinates: { height: 400 } });
    });
    const expected = reducedMotion
      ? []
      : [[{ duration: 250, update: { duration: 250, type: 'keyboard' } }]];
    expect(configureNext.mock.calls).toEqual(expected);

    act(() => {
      keyboardListeners.get('keyboardWillHide')?.({ duration: 250, easing: 'keyboard', endCoordinates: { height: 0 } });
    });
    expect(configureNext).toHaveBeenCalledTimes(reducedMotion ? 0 : 2);
    act(() => tree.unmount());
  });

  it('keeps the header in a tall window while the keyboard raises the desk', async () => {
    const keyboardListeners = new Map<string, (event: { endCoordinates: { height: number } }) => void>();
    const { Keyboard } = require('react-native');
    jest.spyOn(Keyboard, 'addListener').mockImplementation(((event: string, listener: (event: { endCoordinates: { height: number } }) => void) => {
      keyboardListeners.set(event, listener);
      return { remove: jest.fn() };
    }) as never);
    useUnfoldStore.getState().setReadingPages('upright', 'reading-first');
    const tree = await renderAt(DUO_UPRIGHT);
    const [header] = tree.root.findAllByProps({ testID: 'reader-header' });
    act(() => {
      (header.props.onLayout as (event: unknown) => void)({ nativeEvent: { layout: { x: 0, y: 0, width: 669, height: 64 } } });
    });
    const input = responseInputs(tree.root)[0] as unknown as { props: { onFocus: () => void } };
    act(() => {
      input.props.onFocus();
      keyboardListeners.get('keyboardWillShow')?.({ endCoordinates: { height: 400 } });
    });

    const readerPane = tree.root.findByType(DevotionalContent);
    expect(isHiddenFromAccessibility(readerPane)).toBe(true);
    const [back] = tree.root.findAllByProps({ accessibilityLabel: 'Go back' })
      .filter((node) => typeof node.props.onPress === 'function');
    expect(isHiddenFromAccessibility(back)).toBe(false);
    // The first pane keeps exactly the header and the progress line.
    expect(tree.root.findByType(FacingPanes).props.panes).toMatchObject({ axis: 'column', first: 66, gutter: 0 });

    act(() => {
      keyboardListeners.get('keyboardWillHide')?.({ endCoordinates: { height: 0 } });
    });
    expect(isHiddenFromAccessibility(tree.root.findByType(DevotionalContent))).toBe(false);
    act(() => tree.unmount());
  });

  it('leaves the pages alone when the keyboard opens under a reflection on top', async () => {
    const keyboardListeners = new Map<string, (event: unknown) => void>();
    const { Keyboard } = require('react-native');
    jest.spyOn(Keyboard, 'addListener').mockImplementation(((event: string, listener: (event: unknown) => void) => {
      keyboardListeners.set(event, listener);
      return { remove: jest.fn() };
    }) as never);
    useUnfoldStore.getState().setReadingPages('upright', 'reading-second');
    const tree = await renderAt(DUO_UPRIGHT);
    const before = tree.root.findByType(FacingPanes).props.panes;
    const input = responseInputs(tree.root)[0] as unknown as { props: { onFocus: () => void } };
    act(() => {
      input.props.onFocus();
      keyboardListeners.get('keyboardWillShow')?.({ endCoordinates: { height: 400 } });
    });
    expect(tree.root.findByType(FacingPanes).props.panes).toEqual(before);
    expect(isHiddenFromAccessibility(tree.root.findByType(DevotionalContent))).toBe(false);
    act(() => tree.unmount());
  });

  it('trades sides without starting either page over, and keeps the way back at the top left', async () => {
    const tree = await renderAt(DUO_OPEN);
    const reading = tree.root.findByType(DevotionalContent);
    const backs = () => tree.root.findAllByProps({ accessibilityLabel: 'Go back' })
      .filter((node) => typeof node.props.onPress === 'function' && node.type === PressScale);
    const input = responseInputs(tree.root)[0] as unknown as { props: { onFocus?: () => void; onChangeText: (text: string) => void } };
    act(() => {
      input.props.onFocus?.();
      input.props.onChangeText(DRAFT);
    });
    const slotOf = (node: Node) => paneSlots(tree.root).findIndex((slot) => slot.findAllByType(PressScale).includes(node));
    expect(backs()).toHaveLength(1);
    expect(slotOf(backs()[0])).toBe(0);

    await act(async () => {
      useUnfoldStore.getState().setReadingPages('sideways', 'reading-second');
    });
    expect(tree.root.findByType(FacingPanes).props.panes).toMatchObject({ axis: 'row', swapped: true });
    expect(tree.root.findByType(DevotionalContent)).toBe(reading);
    expect(responseInputs(tree.root)[0].props.value).toBe(DRAFT);
    expect(backs()).toHaveLength(1);
    expect(slotOf(backs()[0])).toBe(2);
    act(() => tree.unmount());
  });

  it('stands the writing toolbar at the foot of a reflection on top, until a keyboard is on the screen', async () => {
    useUnfoldStore.getState().setReadingPages('upright', 'reading-second');
    const tree = await renderAt(DUO_UPRIGHT);
    const input = responseInputs(tree.root)[0] as unknown as { props: { onFocus: () => void } };
    act(() => input.props.onFocus());
    const panes = tree.root.findByType(FacingPanes).props.panes as { first: number; gutter: number };
    const [toolbar] = tree.root.findAllByProps({ testID: 'reflection-keyboard-toolbar' });
    expect(toolbar.props.offset).toEqual({ closed: -(panes.first + panes.gutter), opened: 0 });
    act(() => tree.unmount());
  });

  it.each([
    ['', {}],
    [', on a day that ends in its act', { act: 'Text one person.' }],
  ])('keeps an answer to a later question in view when the device is turned upright%s', async (_label, day) => {
    seedReader(day);
    const tree = await renderAt(DUO_OPEN);
    tapQuestion(tree.root, 2, SECOND_QUESTION);
    const input = responseInputs(tree.root, SECOND_QUESTION)[0] as unknown as { props: { onFocus?: () => void; onChangeText: (text: string) => void } };
    act(() => {
      input.props.onFocus?.();
      input.props.onChangeText(DRAFT);
    });

    await resizeTo(tree, DUO_UPRIGHT);
    const upright = responseInputs(tree.root, SECOND_QUESTION);
    expect(upright).toHaveLength(1);
    expect(isInsideFacingPage(tree.root, upright[0])).toBe(false);
    expect(upright[0].props.value).toBe(DRAFT);
    // Clearing the answer keeps the field that is being written in.
    act(() => (upright[0].props.onChangeText as (text: string) => void)(''));
    expect(responseInputs(tree.root, SECOND_QUESTION)).toHaveLength(1);
    act(() => tree.unmount());
  });

  describe('when the list of questions changes under words that are not saved yet', () => {
    const typed = 'In the walk home, and again at dinner.';
    type Field = { props: { value: string; onFocus?: () => void; onChangeText: (text: string) => void } };
    const first = (tree: ReaderTree) => responseInputs(tree.root)[0] as unknown as Field;
    const saved = () => useUnfoldStore.getState().getJournalEntry(DEVOTIONAL_ID, 1)?.questionResponses
      ?.find((row) => row.question === QUESTION)?.response;
    const write = (tree: ReaderTree, text: string) => act(() => {
      first(tree).props.onFocus?.();
      first(tree).props.onChangeText(text);
    });
    const answer = (question: string, response: string) => {
      const store = useUnfoldStore.getState();
      const id = store.getJournalEntry(DEVOTIONAL_ID, 1)?.id ?? store.addJournalEntry({ devotionalId: DEVOTIONAL_ID, dayNumber: 1, content: '' });
      store.updateQuestionResponse(id, question, response);
    };

    it('keeps them on closing the device, and writes on from them', async () => {
      answer(QUESTION, 'In the walk home');
      answer(SECOND_QUESTION, 'The phone.');
      const tree = await renderAt(DUO_UPRIGHT);
      expect(responseInputs(tree.root)).toHaveLength(1);
      write(tree, typed);
      await resizeTo(tree, PHONE);
      expect(first(tree).props.value).toBe(typed);
      write(tree, `${typed}!`);
      await act(async () => tree.unmount());
      expect(saved()).toBe(`${typed}!`);
    });

    it('keeps them when another device brings an answer to a later question', async () => {
      answer(QUESTION, 'In the walk home');
      const tree = await renderAt(DUO_UPRIGHT);
      write(tree, typed);
      await act(async () => answer(SECOND_QUESTION, 'The phone.'));
      expect(tree.root.findAllByProps({ accessibilityLabel: `Reflection question 2: ${SECOND_QUESTION}` }).length).toBeGreaterThan(0);
      expect(first(tree).props.value).toBe(typed);
      write(tree, `${typed}!`);
      await act(async () => tree.unmount());
      expect(saved()).toBe(`${typed}!`);
    });

    it('counts one question once the device is closed on the second', async () => {
      answer(SECOND_QUESTION, 'The phone.');
      const tree = await renderAt(DUO_UPRIGHT);
      tapQuestion(tree.root, 2, SECOND_QUESTION);
      await resizeTo(tree, PHONE);
      act(() => first(tree).props.onFocus?.());
      const [toolbar] = tree.root.findAllByProps({ testID: 'reflection-keyboard-toolbar' });
      expect(toolbar.findAllByProps({ questionIndex: 0, questionCount: 1 })).toHaveLength(1);
      act(() => tree.unmount());
    });
  });

  it('keeps words typed on the facing page when the reader chooses one page', async () => {
    const tree = await renderAt(DUO_OPEN);
    const input = responseInputs(tree.root)[0] as unknown as { props: { onFocus?: () => void; onChangeText: (text: string) => void } };
    act(() => {
      input.props.onFocus?.();
      input.props.onChangeText(DRAFT);
    });
    await act(async () => {
      useUnfoldStore.getState().setReadingPages('sideways', 'one');
    });
    const inline = responseInputs(tree.root);
    expect(inline).toHaveLength(1);
    expect(isInsideFacingPage(tree.root, inline[0])).toBe(false);
    expect(inline[0].props.value).toBe(DRAFT);
    act(() => tree.unmount());
  });
});

describe('reader next step after a finished day', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    Object.assign(mockWindow, PHONE);
    useUnfoldStore.getState().reset();
    mockMmkvValues.clear();
  });

  afterEach(() => {
    useUnfoldStore.getState().reset();
    mockReaderParams.dayNumber = '1';
    delete mockReaderParams.focus;
  });

  /** Opens a day of the series, finishes it, and returns what the overlay was given. */
  async function finishDay(dayNumber: number) {
    mockReaderParams.dayNumber = String(dayNumber);
    const tree = await renderAt(PHONE);
    const [complete] = tree.root.findAllByProps({ testID: 'reading-complete-day' })
      .filter((node) => typeof node.props.onPress === 'function');
    await act(async () => {
      (complete.props.onPress as () => void)();
    });
    return { tree, shown: { ...mockCelebrationProps } };
  }

  function returnLinks(root: Node) {
    return root.findAllByProps({ testID: 'reading-completed-return' })
      .filter((node) => typeof node.props.onPress === 'function');
  }

  function textOf(node: Node): string {
    return node.children.map((child) => (typeof child === 'string' ? child : textOf(child))).join('');
  }

  it('ends in the prayer: Amen finishes the day, and More holds the rest', async () => {
    seedReader({ act: 'Send one honest line to a friend.', carryLine: 'Take heart.', crossReferences: [{ reference: 'Isaiah 40:31', text: 'Hope' }] });
    const { tree, shown } = await finishDay(1);
    expect(shown).toMatchObject({ visible: true, title: 'Day 1 is finished.', message: 'Take heart.' });
    expect(useUnfoldStore.getState().devotionals[0].days[0].isRead).toBe(true);
    // A finished day asks for nothing: no field, no act, and no related passages.
    expect(responseInputs(tree.root)).toHaveLength(0);
    expect(tree.root.findAllByProps({ testID: 'reading-act-section' })).toHaveLength(0);
    expect(tree.root.findAllByProps({ accessibilityLabel: 'Open Isaiah 40:31 in scripture view' })).toHaveLength(0);
    act(() => tree.unmount());
  });

  it('keeps the reader’s words above the prayer', async () => {
    seedReader();
    const tree = await renderAt(PHONE);
    act(() => {
      const store = useUnfoldStore.getState();
      const id = store.addJournalEntry({ devotionalId: DEVOTIONAL_ID, dayNumber: 1, content: '' });
      store.updateQuestionResponse(id!, QUESTION, 'I am tired of waiting.');
    });
    expect(textOf(tree.root.findAllByProps({ testID: 'reading-own-words' })[0])).toContain('“I am tired of waiting.”');
    const [complete] = tree.root.findAllByProps({ testID: 'reading-complete-day' })
      .filter((node) => typeof node.props.onPress === 'function');
    await act(async () => { (complete.props.onPress as () => void)(); });
    expect(responseInputs(tree.root)).toHaveLength(1);
    // Clearing the answer on the finished day leaves the field in place.
    act(() => {
      const store = useUnfoldStore.getState();
      store.updateQuestionResponse(store.getJournalEntry(DEVOTIONAL_ID, 1)!.id, QUESTION, '');
    });
    expect(responseInputs(tree.root)).toHaveLength(1);
    act(() => tree.unmount());
  });

  it('keeps crisis help on a hard day, before and after Amen, beside an answer too', async () => {
    seedReader();
    act(() => useUnfoldStore.setState({ checkIns: [{ id: 'c', moodLabel: 'Struggling', mood: 1, createdAt: new Date().toISOString() }] as unknown as CheckIn[] }));
    const help = (tree: ReaderTree) => tree.root.findAllByProps({ testID: 'reading-help-now' }).length > 0;
    const tree = await renderAt(PHONE);
    expect(help(tree)).toBe(true);
    act(() => {
      const store = useUnfoldStore.getState();
      store.updateQuestionResponse(store.addJournalEntry({ devotionalId: DEVOTIONAL_ID, dayNumber: 1, content: '' })!, QUESTION, 'Tired.');
    });
    const [complete] = tree.root.findAllByProps({ testID: 'reading-complete-day' })
      .filter((node) => typeof node.props.onPress === 'function');
    await act(async () => { (complete.props.onPress as () => void)(); });
    expect(responseInputs(tree.root)).toHaveLength(1);
    expect(help(tree)).toBe(true);
    act(() => tree.unmount());
  });

  it('keeps words typed a moment before Amen', async () => {
    seedReader();
    const tree = await renderAt(PHONE);
    act(() => { (responseInputs(tree.root)[0].props.onChangeText as (text: string) => void)('Still waiting.'); });
    const [complete] = tree.root.findAllByProps({ testID: 'reading-complete-day' })
      .filter((node) => typeof node.props.onPress === 'function');
    await act(async () => { (complete.props.onPress as () => void)(); });
    const saved = useUnfoldStore.getState().getJournalEntry(DEVOTIONAL_ID, 1)?.questionResponses;
    expect(saved).toEqual([expect.objectContaining({ question: QUESTION, response: 'Still waiting.' })]);
    expect(responseInputs(tree.root)[0].props.value).toBe('Still waiting.');
    act(() => tree.unmount());
  });

  it('offers a return to Today on a finished day', async () => {
    seedReader({ isRead: true });
    const tree = await renderAt(PHONE);

    const [link] = returnLinks(tree.root);
    expect(textOf(link)).toBe('Return to Today');
    act(() => {
      (link.props.onPress as () => void)();
    });
    expect(mockReplace).toHaveBeenCalledWith('/(tabs)/(today)');
    act(() => tree.unmount());
  });

  it('returns to Study when the reader was opened there', async () => {
    seedReader({ isRead: true });
    let tree: ReaderTree;
    await act(async () => {
      tree = renderer.create(<ReadingScreen hostTab="(study)" />);
    });

    const [link] = returnLinks(tree!.root);
    expect(textOf(link)).toBe('Return to Devotional');
    act(() => {
      (link.props.onPress as () => void)();
    });
    expect(mockReplace).toHaveBeenCalledWith('/(tabs)/(study)');
    act(() => tree!.unmount());
  });

  it('places a completion among every reading finished before it, across series and days', async () => {
    // Three readings in another series: two days ago, yesterday, and a
    // minute ago. The overlay draws its copy by that place, not by the day.
    seedReader();
    const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
    const earlier = (dayNumber: number, readAt: string) => ({
      id: `earlier-series-${dayNumber}`, devotionalId: 'earlier-series', dayNumber, title: `Day ${dayNumber}`, isRead: true, readAt,
    });
    useUnfoldStore.setState((state) => ({
      devotionals: [...state.devotionals, {
        id: 'earlier-series',
        title: 'Earlier',
        totalDays: 7,
        currentDay: 4,
        createdAt: '2026-09-01T12:00:00.000Z',
        days: [earlier(1, minutesAgo(2 * 24 * 60)), earlier(2, minutesAgo(24 * 60)), earlier(3, minutesAgo(1))],
      } as unknown as Devotional],
    }));
    const tree = await renderAt(PHONE);
    const [complete] = tree.root.findAllByProps({ testID: 'reading-complete-day' })
      .filter((node) => typeof node.props.onPress === 'function');
    await act(async () => {
      (complete.props.onPress as () => void)();
    });

    expect(mockCelebrationProps?.visible).toBe(true);
    expect(mockCelebrationProps?.ordinal).toBe(3);
    // A later render of the same overlay keeps its place.
    await resizeTo(tree, PHONE);
    expect(mockCelebrationProps?.ordinal).toBe(3);
    act(() => tree.unmount());
  });

  /** Day 1 and Day 2 of the series, and a one-reading series read yesterday. */
  function seedWithFirstReading(dayOverrides: Record<string, unknown> = {}) {
    seedReader(dayOverrides);
    const yesterday = new Date(Date.now() - 24 * 60 * 60_000).toISOString();
    const series = useUnfoldStore.getState().devotionals[0];
    useUnfoldStore.setState({
      devotionals: [
        { ...series, days: [...series.days, { ...series.days[0], id: `${DEVOTIONAL_ID}-2`, dayNumber: 2, title: 'Room to rest' }] },
        {
          id: 'first-reading',
          title: 'Your first reading',
          totalDays: 1,
          currentDay: 1,
          createdAt: '2026-09-01T12:00:00.000Z',
          days: [{ id: 'first-reading-1', devotionalId: 'first-reading', dayNumber: 1, title: 'A first day', isRead: true, readAt: yesterday }],
        } as unknown as Devotional,
      ],
    });
  }

  /** The next day: Day 1 reads as finished yesterday. */
  function moveDayOneToYesterday() {
    const yesterday = new Date(Date.now() - 24 * 60 * 60_000).toISOString();
    useUnfoldStore.setState((state) => ({
      devotionals: state.devotionals.map((row) => ({
        ...row,
        days: row.days.map((day) => (day.dayNumber === 1 ? { ...day, readAt: yesterday } : day)),
      })),
    }));
  }

  function stringsIn(node: Node): string[] {
    return node.children.flatMap((child) => (typeof child === 'string' ? [child] : stringsIn(child)));
  }

  /** The note under the open day's act, once the act is marked done. */
  function actNoteIn(root: Node): string | undefined {
    const notes: readonly string[] = ACT_OUTCOME_NOTES.done;
    return root.findAllByProps({ testID: 'reading-act-section' })
      .flatMap(stringsIn)
      .find((text) => notes.includes(text));
  }

  /** Taps "I did it" under the open day's act, and returns the note shown. */
  async function markActDone(tree: ReaderTree) {
    const [done] = tree.root.findAllByProps({ accessibilityLabel: 'I did it' })
      .filter((node) => typeof node.props.onPress === 'function');
    await act(async () => {
      (done.props.onPress as () => void)();
    });
    return actNoteIn(tree.root);
  }

  it('keeps two completions apart when a one-reading series is deleted between them', async () => {
    seedWithFirstReading();
    const first = await finishDay(1);
    act(() => first.tree.unmount());

    act(() => useUnfoldStore.getState().removeDevotional('first-reading'));
    moveDayOneToYesterday();
    const second = await finishDay(2);

    // The history alone now holds one reading before Day 2, the place Day 1's
    // overlay took. The device's mark moves the second overlay on.
    expect(first.shown.ordinal).toBe(1);
    expect(second.shown.ordinal).toBe(2);
    const copyFor = (ordinal = 0) => completionCopy('day', completionVariation(copySeed(), ordinal));
    expect(copyFor(second.shown.ordinal).title).not.toBe(copyFor(first.shown.ordinal).title);
    expect(copyFor(second.shown.ordinal).message).not.toBe(copyFor(first.shown.ordinal).message);
    // A later render of the second overlay keeps its place.
    await resizeTo(second.tree, PHONE);
    expect(mockCelebrationProps?.ordinal).toBe(2);
    act(() => second.tree.unmount());
  });

  it('keeps two act notes apart when a one-reading series is deleted between them', async () => {
    // The act's reminder opens the day at its act.
    mockReaderParams.focus = 'act';
    seedWithFirstReading({ act: 'Send one honest line to a friend.' });
    const noteAt = (ordinal = 0) => actOutcomeNote('done', completionVariation(copySeed(), ordinal));
    const first = await finishDay(1);
    const firstNote = await markActDone(first.tree);
    // The note draws at the place its overlay took.
    expect(firstNote).toBe(noteAt(first.shown.ordinal));
    act(() => first.tree.unmount());

    act(() => useUnfoldStore.getState().removeDevotional('first-reading'));
    moveDayOneToYesterday();
    // Day 1, opened again after the delete, keeps the note it showed.
    mockReaderParams.dayNumber = '1';
    const dayOne = await renderAt(PHONE);
    expect(actNoteIn(dayOne.root)).toBe(firstNote);
    act(() => dayOne.unmount());

    // By the history alone, Day 2's note would take Day 1's place and words.
    const second = await finishDay(2);
    const secondNote = await markActDone(second.tree);
    expect(secondNote).toBe(noteAt(second.shown.ordinal));
    expect(secondNote).not.toBe(firstNote);
    act(() => second.tree.unmount());
  });

  it('keeps two act notes apart when the next day is finished on another device after a delete', async () => {
    // The act's reminder opens the day at its act.
    mockReaderParams.focus = 'act';
    seedWithFirstReading({ act: 'Send one honest line to a friend.' });
    const noteAt = (ordinal = 0) => actOutcomeNote('done', completionVariation(copySeed(), ordinal));
    // 1. Day 1 is finished here, and its act marked.
    const first = await finishDay(1);
    const firstNote = await markActDone(first.tree);
    expect(firstNote).toBe(noteAt(first.shown.ordinal));
    act(() => first.tree.unmount());

    // 2. The one-reading series before it is deleted.
    act(() => useUnfoldStore.getState().removeDevotional('first-reading'));
    moveDayOneToYesterday();
    // 3. Day 2 is finished on another device, and its read syncs here.
    const readElsewhere = new Date(Date.now() - 60_000).toISOString();
    useUnfoldStore.setState((state) => ({
      devotionals: state.devotionals.map((row) => ({
        ...row,
        days: row.days.map((day) => (day.dayNumber === 2 ? { ...day, isRead: true, readAt: readElsewhere } : day)),
      })),
    }));

    // 4. Its act is marked here. By the history alone its note would take
    // Day 1's order and words.
    mockReaderParams.dayNumber = '2';
    const dayTwo = await renderAt(PHONE);
    const secondNote = await markActDone(dayTwo);
    expect(secondNote).toBe(noteAt((first.shown.ordinal ?? 0) + 1));
    expect(secondNote).not.toBe(firstNote);
    act(() => dayTwo.unmount());
  });

  it('keeps the first reader overlay apart from the onboarding one when the first reading is deleted between them', async () => {
    seedWithFirstReading();
    const onboardingOverlay = () => (
      <OnboardingCelebration colors={DarkColors} onContinue={jest.fn()} firstReadingId="first-reading" />
    );
    let onboarding: ReaderTree;
    await act(async () => {
      onboarding = renderer.create(onboardingOverlay());
    });
    const onboardingShown = { ...mockCelebrationProps };
    // A later render of the onboarding overlay keeps its place.
    await act(async () => {
      onboarding.update(onboardingOverlay());
    });
    expect(mockCelebrationProps?.ordinal).toBe(onboardingShown.ordinal);
    act(() => onboarding.unmount());

    act(() => useUnfoldStore.getState().removeDevotional('first-reading'));
    const first = await finishDay(1);

    // With the first reading gone the history holds no reading before Day 1,
    // the place the onboarding overlay took. The device's mark moves it on.
    expect(onboardingShown.ordinal).toBe(0);
    expect(first.shown.ordinal).toBe(1);
    const titleAt = (ordinal = 0) => completionCopy('day', completionVariation(copySeed(), ordinal)).title;
    expect(titleAt(first.shown.ordinal)).not.toBe(titleAt(onboardingShown.ordinal));
    act(() => first.tree.unmount());
  });

  it('shows no return before the day is finished', async () => {
    seedReader();
    const tree = await renderAt(PHONE);
    expect(returnLinks(tree.root)).toHaveLength(0);
    act(() => tree.unmount());
  });
});

describe('the reader when the setup reading becomes day one', () => {
  const answer = (tree: ReaderTree, text: string) => act(() => {
    (responseInputs(tree.root)[0].props.onChangeText as (text: string) => void)(text);
  });

  beforeEach(() => {
    jest.clearAllMocks();
    useUnfoldStore.getState().reset();
    seedReader({ isRead: true, readAt: '2026-09-20T21:00:00.000Z' });
    useUnfoldStore.setState((state) => ({
      devotionals: state.devotionals.map((row) => ({
        ...row, totalDays: 1, seriesArc: withOnboardingFirstReadingArc(undefined, row.createdAt),
      })),
    }));
    // A finished day keeps its questions only where one was answered.
    const store = useUnfoldStore.getState();
    store.updateQuestionResponse(store.addJournalEntry({ devotionalId: DEVOTIONAL_ID, dayNumber: 1, content: '' }), QUESTION, 'Before.');
    writeFirstDays({ status: 'writing', requestId: 'r', readingId: DEVOTIONAL_ID, askedAt: 0, failures: 0 });
  });

  afterEach(() => {
    mockReaderParams.dayNumber = '1';
    mockMmkvValues.delete(FIRST_DAYS_KEY);
    useUnfoldStore.getState().reset();
  });

  const land = () => landFirstDays({
    devotionalId: 'series-1',
    devotionalDay: useUnfoldStore.getState().devotionals[0].days[0],
    seriesTitle: 'Rest',
    totalDays: 3,
    arc: {
      totalDaysPlanned: 3, overarchingTheme: 'Rest', narrativeShape: 'arc', dayHints: [], isOpenEnded: false,
      createdAt: '2026-09-20T12:00:00.000Z', seriesKind: 'first_days',
    },
  }, DEVOTIONAL_ID);

  it('opens day one, not today, from an old link to the setup reading', async () => {
    Object.assign(mockReaderParams, { dayNumber: undefined });
    act(() => {
      land();
      useUnfoldStore.setState((state) => ({
        devotionals: state.devotionals.map((row) => ({
          ...row, days: [...row.days, { ...row.days[0], dayNumber: 2, title: 'The second day', isRead: false, readAt: undefined }],
        })),
      }));
    });
    const tree = await renderAt(PHONE);
    expect(tree.root.findAllByProps({ accessibilityLabel: 'Day 1 of 3' }).length).toBeGreaterThan(0);
    act(() => tree.unmount());
  });

  it.each([['names the day', '1'], ['names no day', undefined]])(
    'saves the next answer on day one of the new series when the link %s',
    async (_label, dayNumber) => {
      Object.assign(mockReaderParams, { dayNumber });
      const tree = await renderAt(PHONE);
      await act(async () => { land(); });
      expect(responseInputs(tree.root)[0].props.value).toBe('Before.');
      answer(tree, DRAFT);
      act(() => tree.unmount());

      expect(useUnfoldStore.getState().journalEntries).toEqual([expect.objectContaining({
        devotionalId: 'series-1',
        dayNumber: 1,
        questionResponses: [expect.objectContaining({ question: QUESTION, response: DRAFT })],
      })]);
    },
  );
});
