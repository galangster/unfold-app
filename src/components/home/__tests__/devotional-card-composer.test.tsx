/* eslint-disable @typescript-eslint/no-require-imports, import/first */
import React from 'react';

const renderer = require('react-test-renderer');
const { act } = renderer;

type AnimationChain = {
  duration: jest.Mock<AnimationChain, unknown[]>;
  delay: jest.Mock<AnimationChain, unknown[]>;
  easing: jest.Mock<AnimationChain, unknown[]>;
};

const animationChain = {} as AnimationChain;
animationChain.duration = jest.fn(() => animationChain);
animationChain.delay = jest.fn(() => animationChain);
animationChain.easing = jest.fn(() => animationChain);

jest.mock('react-native-reanimated', () => {
  const { View, Text } = require('react-native');
  return {
    __esModule: true,
    default: { View, Text, createAnimatedComponent: (component: unknown) => component },
    Extrapolation: { CLAMP: 'clamp' },
    FadeIn: animationChain,
    FadeOut: animationChain,
    interpolate: (value: number, input: number[], output: number[]) => {
      if (value <= input[0]) return output[0];
      if (value >= input[input.length - 1]) return output[output.length - 1];
      for (let index = 0; index < input.length - 1; index += 1) {
        if (value >= input[index] && value <= input[index + 1]) {
          const progress = (value - input[index]) / (input[index + 1] - input[index]);
          return output[index] + progress * (output[index + 1] - output[index]);
        }
      }
      return output[0];
    },
    interpolateColor: (_value: number, _input: number[], output: string[]) => output[output.length - 1],
    runOnJS: (fn: (...args: unknown[]) => unknown) => fn,
    useAnimatedProps: (factory: () => unknown) => factory(),
    useAnimatedStyle: (factory: () => unknown) => factory(),
    useReducedMotion: () => false,
    useSharedValue: (value: unknown) => require('react').useRef({ value }).current,
    withDelay: (_delay: unknown, value: unknown) => value,
    withRepeat: jest.fn((value: unknown) => value),
    cancelAnimation: jest.fn(),
    withTiming: jest.fn((value: unknown, _config?: unknown, callback?: (finished: boolean) => void) => {
      callback?.(true);
      return value;
    }),
    Easing: {
      cubic: jest.fn(),
      bezier: jest.fn(() => 'ease-bezier'),
      out: jest.fn(() => 'ease-out'),
      in: jest.fn(() => 'ease-in'),
      inOut: jest.fn(() => 'ease-in-out'),
    },
  };
});

jest.mock('react-native-svg', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  const Stub = (props: { children?: React.ReactNode }) => ReactLib.createElement(View, props, props.children);
  return { __esModule: true, default: Stub, Path: Stub };
});

jest.mock('expo-blur', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  const stats = { mounts: 0, renders: 0 };
  function BlurView({ children, ...props }: any) {
    stats.renders += 1;
    const isFirstMount = ReactLib.useRef(true);
    if (isFirstMount.current) {
      isFirstMount.current = false;
      stats.mounts += 1;
    }
    return <View {...props}>{children}</View>;
  }
  BlurView.stats = stats;
  return { BlurView };
});

jest.mock('phosphor-react-native', () => ({
  CheckIcon: () => null,
  PlusIcon: () => null,
}));

jest.mock('expo-router', () => ({
  useFocusEffect: (callback: () => void | (() => void)) => {
    const ReactActual = require('react');
    ReactActual.useEffect(callback, []);
  },
}));

// Cuts off the whole empty/journey-complete subtree (store, api-config,
// qa-tools, expo-haptics, expo-router's useRouter). The journey-complete tests
// render the card's fallback to stand in for a recommendation that failed.
let mockRecommendationFailed = false;
jest.mock('@/components/journal/CrisisHelp', () => ({ CrisisHelp: 'CrisisHelp' }));
jest.mock('../RecommendedSeriesCard', () => ({
  RecommendedSeriesCard: ({ renderFallback }: { renderFallback?: () => React.ReactNode }) =>
    (mockRecommendationFailed && renderFallback ? renderFallback() : null),
}));

jest.mock('@/components/ui', () => ({
  alpha: (color: string, opacity: number) => `${color}:${opacity}`,
}));

const mockTestColors = {
  background: '#0a0a0a',
  backgroundElevated: '#181614',
  text: '#f5f0e8',
  textMuted: '#b9ad9e',
  textSubtle: '#8c8176',
  inputBackground: '#111111',
  border: '#2c2823',
  accent: '#c8a55c',
};

jest.mock('@/lib/theme', () => ({
  useTheme: () => ({
    isDark: true,
    colors: mockTestColors,
  }),
}));

let mockAppForegrounded = true;
let mockReducedMotion = false;
jest.mock('@/hooks/useSideRail', () => ({ useSideRail: () => null }));
jest.mock('@/hooks/useAppForegrounded', () => ({ useAppForegrounded: () => mockAppForegrounded }));

jest.mock('@/hooks/useAccessibility', () => ({
  useAccessibleAnimation: () => ({
    reducedMotion: mockReducedMotion,
    entering: (anim: any) => anim,
    exiting: (anim: any) => anim,
  }),
}));

// The tomorrow-locked composer reads the completed day's journal entry from
// the store itself (the Today screen keys its reflect props on tomorrow's day).
type MockStoreState = {
  journalEntries: JournalEntry[];
  getJournalEntry: (devotionalId: string, dayNumber: number) => JournalEntry | undefined;
};
const mockStoreState: MockStoreState = {
  journalEntries: [],
  getJournalEntry: (devotionalId, dayNumber) =>
    mockStoreState.journalEntries.find((entry) => entry.devotionalId === devotionalId && entry.dayNumber === dayNumber),
};

const mockFlushStore = jest.fn();
jest.mock('@/lib/store', () => ({
  flushUnfoldStorePersist: () => mockFlushStore(),
  useUnfoldStore: (selector: (state: typeof mockStoreState) => unknown) => selector(mockStoreState),
}));

import { DevotionalCard, AnimatedProgressBar } from '../DevotionalCard';
import { HeroGround } from '../HeroGround';
import { PageMark } from '@/components/motion/PageMark';
import { clearTodayProgressHistory, getTodayProgressHistory } from '@/lib/today-progress-session';
import {
  beginLocalResetSession,
  endLocalResetSession,
  resetSyncSessionFenceForTesting,
} from '@/lib/sync-session-fence';
import type { DevotionalCardState } from '../compute-devotional-state';
import type { DevotionalDay, JournalEntry } from '@/lib/store';

// ─── Fixtures ───────────────────────────────────────────────────

const noop = () => {};

function makeDayData(overrides: Partial<DevotionalDay> = {}): DevotionalDay {
  return {
    dayNumber: 3,
    title: 'Walking by Faith',
    scriptureReference: 'Hebrews 11:1',
    scriptureText: 'Now faith is the substance of things hoped for...',
    bodyText: 'Today we explore what it means to walk by faith.',
    quotableLine: 'Faith is not the absence of doubt.',
    isRead: true,
    ...overrides,
  };
}

function makeCompleteTodayState(
  overrides: Partial<Extract<DevotionalCardState, { type: 'complete-today' }>> = {},
): Extract<DevotionalCardState, { type: 'complete-today' }> {
  return {
    type: 'complete-today',
    dayData: makeDayData(),
    dayLabel: 'Today',
    seriesTitle: 'Faith Foundations',
    progress: 28.6,
    daysCompleted: 3,
    totalDays: 7,
    onContinue: noop,
    onReflect: noop,
    onCreateNew: noop,
    reflectionStatus: 'empty',
    freeWriteDraft: '',
    onSaveFreeWrite: noop,
    ...overrides,
  };
}

function makeTomorrowLockedState(
  overrides: Partial<Extract<DevotionalCardState, { type: 'tomorrow-locked' }>> = {},
): Extract<DevotionalCardState, { type: 'tomorrow-locked' }> {
  return {
    type: 'tomorrow-locked',
    devotionalId: 'dev-1',
    dayData: makeDayData({ dayNumber: 4, isRead: false }),
    dayLabel: 'Tomorrow',
    seriesTitle: 'Faith Foundations',
    progress: 42.9,
    daysCompleted: 3,
    totalDays: 7,
    tomorrowTeaser: null,
    completedDayData: null,
    onContinue: noop,
    onReflect: noop,
    onCreateNew: noop,
    onSaveFreeWrite: noop,
    ...overrides,
  };
}

function makeRevealReadyState(
  overrides: Partial<Extract<DevotionalCardState, { type: 'reveal-ready' }>> = {},
): Extract<DevotionalCardState, { type: 'reveal-ready' }> {
  return {
    type: 'reveal-ready',
    dayData: makeDayData({
      dayNumber: 4,
      title: 'The Next Thread',
      scriptureReference: 'Hebrews 12:1',
      isRead: false,
      isRevealed: false,
    }),
    dayLabel: 'Today',
    seriesTitle: 'Faith Foundations',
    dayNumber: 4,
    totalDays: 7,
    onReveal: noop,
    ...overrides,
  };
}

function makeJournalEntry(overrides: Partial<JournalEntry> = {}): JournalEntry {
  return {
    id: 'dev-1:1',
    devotionalId: 'dev-1',
    dayNumber: 1,
    content: '',
    createdAt: '2026-09-04T09:00:00Z',
    updatedAt: '2026-09-04T09:00:00Z',
    ...overrides,
  };
}

function renderInAct(element: React.ReactElement) {
  let tree: any;
  act(() => {
    tree = renderer.create(element);
  });
  return tree;
}

function findByLabel(tree: any, label: string) {
  return tree.root.findAll(
    (node: any) => node.props.accessibilityLabel === label && typeof node.props.onPress === 'function',
  );
}

// ─── Tests ──────────────────────────────────────────────────────

describe('DevotionalCard journey-complete next steps', () => {
  afterEach(() => {
    mockRecommendationFailed = false;
  });

  function journeyCompleteState(onCreateNew = jest.fn()): DevotionalCardState {
    return {
      type: 'journey-complete',
      seriesTitle: 'Your First Devotional',
      subtitle: 'Synthetic First Reading is complete. Prepare your next study now or tomorrow, then return for tomorrow’s reading.',
      onCreateNew,
    };
  }

  it('leaves the next step to the recommendation instead of a second Create series button', () => {
    const tree = renderInAct(<DevotionalCard state={journeyCompleteState()} />);
    expect(findByLabel(tree, 'Create a new devotional series')).toHaveLength(0);
    expect(textContent(tree.root)).not.toContain('Create series');
    act(() => tree.unmount());
  });

  it('keeps Create series as the one next step when no recommendation can show', () => {
    mockRecommendationFailed = true;
    const onCreateNew = jest.fn();
    const tree = renderInAct(<DevotionalCard state={journeyCompleteState(onCreateNew)} />);
    expect(textContent(tree.root).match(/Create series/g)).toHaveLength(1);
    act(() => findByLabel(tree, 'Create a new devotional series')[0].props.onPress());
    expect(onCreateNew).toHaveBeenCalledTimes(1);
    act(() => tree.unmount());
  });
});

describe('DevotionalCard composer integration', () => {
  it('opens the same next reading without assigning it to yesterday', () => {
    const onReveal = jest.fn();
    const state = makeRevealReadyState({ dayLabel: 'Overdue', onReveal });
    const tree = renderInAct(<DevotionalCard state={state} />);
    const copy = textContent(tree.root);
    expect(copy).not.toContain('Your next reading is ready.');
    expect(copy).not.toContain(state.dayData.scriptureReference);
    expect(tree.root.findAllByProps({ testID: 'reading-page-mark' })).toHaveLength(0);
    expect(copy).toContain('Reveal your devotional');
    expect(copy).not.toMatch(/yesterday|catch up|still waiting/i);
    act(() => { findByLabel(tree, `Reveal ${state.seriesTitle}, day ${state.dayNumber}`)[0].props.onPress(); });
    expect(onReveal).toHaveBeenCalledTimes(1);
    act(() => tree.unmount());
  });

  it('continues an already-revealed earlier reading without calling it yesterday', () => {
    const onContinue = jest.fn();
    const state: DevotionalCardState = {
      ...makeCompleteTodayState(), type: 'unread', dayLabel: 'Overdue',
      dayData: makeDayData({ dayNumber: 5, isRead: false, isRevealed: true }),
      ctaText: 'Keep Going', onContinue,
    };
    const tree = renderInAct(<DevotionalCard state={state} />);
    const copy = textContent(tree.root);
    expect(copy).toContain('Ready to read');
    expect(copy).not.toMatch(/yesterday|still waiting/i);
    act(() => tree.root.findAllByProps({ testID: 'home-devotional-cta' })[0].props.onPress());
    expect(onContinue).toHaveBeenCalledWith(5);
    act(() => tree.unmount());
  });

  beforeEach(() => {
    mockStoreState.journalEntries = [];
  });

  it('renders the inline composer (not the CTA pill) when reflectionStatus is empty, prefilled with the draft', () => {
    const state = makeCompleteTodayState({ reflectionStatus: 'empty', freeWriteDraft: 'A quiet start.' });
    const tree = renderInAct(<DevotionalCard state={state} />);

    const composer = tree.root.findByProps({ testID: 'home-reflect-composer' });
    expect(composer).toBeTruthy();
    expect(composer.props.value).toBe('A quiet start.');
    // The crisis check reads what the reader wrote here too.
    expect(tree.root.findByType('CrisisHelp').props.words).toBe('A quiet start.');
    expect(tree.root.findAll((node: any) => node.props.testID === 'home-devotional-cta')).toHaveLength(0);
  });

  it('renders the CTA pill with Read Again (not the composer) when reflectionStatus is complete', () => {
    const state = makeCompleteTodayState({ reflectionStatus: 'complete', freeWriteDraft: 'Finished thoughts.' });
    const tree = renderInAct(<DevotionalCard state={state} />);

    const cta = tree.root.findByProps({ testID: 'home-devotional-cta' });
    expect(cta).toBeTruthy();
    expect(
      tree.root.findAll(
        (node: any) => node.type === 'Text' && node.children?.includes('Read Again'),
      ).length,
    ).toBeGreaterThan(0);
    expect(tree.root.findAll((node: any) => node.props.testID === 'home-reflect-composer')).toHaveLength(0);
  });

  it('shows "Finish your reflection" link text when reflectionStatus is started', () => {
    const state = makeCompleteTodayState({ reflectionStatus: 'started', freeWriteDraft: 'Halfway there.' });
    const tree = renderInAct(<DevotionalCard state={state} />);

    expect(tree.root.findByProps({ testID: 'home-reflect-composer' })).toBeTruthy();
    expect(
      tree.root.findAll(
        (node: any) => node.type === 'Text' && textContent(node).includes('Finish your reflection'),
      ).length,
    ).toBeGreaterThan(0);
  });

  it('renders the "Reflect on today\'s reading" link for tomorrow-locked and calls onReflect with Math.max(1, daysCompleted)', () => {
    const onReflect = jest.fn();
    const state = makeTomorrowLockedState({ daysCompleted: 5, onReflect });
    const tree = renderInAct(<DevotionalCard state={state} />);

    const matches = findByLabel(tree, "Reflect on today's reading");
    expect(matches.length).toBeGreaterThan(0);

    act(() => {
      matches[0].props.onPress();
    });

    expect(onReflect).toHaveBeenCalledWith(5);
  });

  it('keeps the actions on the hero ground while the art shows', () => {
    const tree = renderInAct(<DevotionalCard state={makeTomorrowLockedState({ daysCompleted: 5 })} ambienceVisible />);

    const ground = tree.root.findByType(HeroGround);
    const onGround = (label: string) => ground.findAll((node: any) => node.props.accessibilityLabel === label).length > 0;

    expect(onGround("Reflect on today's reading")).toBe(true);
    expect(ground.findAll((node: any) => node.props.testID === 'home-devotional-cta').length).toBeGreaterThan(0);
  });

  it('renders the reflect link with daysCompleted=0 clamped to 1 via Math.max(1, daysCompleted)', () => {
    const onReflect = jest.fn();
    const state = makeTomorrowLockedState({ daysCompleted: 0, onReflect });
    const tree = renderInAct(<DevotionalCard state={state} />);

    const matches = findByLabel(tree, "Reflect on today's reading");
    act(() => {
      matches[0].props.onPress();
    });

    expect(onReflect).toHaveBeenCalledWith(1);
  });

  // ─── Day 1 of a multi-day series, finished today (Jordan, item 10) ────

  it('renders the composer for tomorrow-locked when a day was completed today, and saves to that day', () => {
    jest.useFakeTimers();
    const onSaveFreeWrite = jest.fn();
    const onReflect = jest.fn();
    const onContinue = jest.fn();
    const state = makeTomorrowLockedState({
      dayData: makeDayData({ dayNumber: 2, isRead: false }),
      daysCompleted: 1,
      totalDays: 7,
      completedDayData: makeDayData({ dayNumber: 1, isRead: true, readAt: '2026-09-04T08:00:00Z' }),
      onSaveFreeWrite,
      onReflect,
      onContinue,
    });
    const tree = renderInAct(<DevotionalCard state={state} />);

    const composer = tree.root.findByProps({ testID: 'home-reflect-composer' });
    expect(composer.props.value).toBe('');
    expect(tree.root.findAll((node: any) => node.props.testID === 'home-devotional-cta')).toHaveLength(0);
    expect(findByLabel(tree, "Reflect on today's reading")).toHaveLength(0);

    act(() => {
      composer.props.onChangeText('Day one stayed with me.');
    });
    act(() => {
      jest.advanceTimersByTime(2100);
    });
    expect(onSaveFreeWrite).toHaveBeenCalledWith(1, 'Day one stayed with me.');

    act(() => {
      findByLabel(tree, 'Open full reflection')[0].props.onPress();
    });
    expect(onReflect).toHaveBeenCalledWith(1);

    act(() => {
      findByLabel(tree, "Read today's devotional again")[0].props.onPress();
    });
    expect(onContinue).toHaveBeenCalledWith(1);

    jest.useRealTimers();
  });

  it('says when the words are saved, and saves them when the app leaves the screen', () => {
    jest.useFakeTimers();
    const { AppState } = require('react-native');
    const listeners: ((state: string) => void)[] = [];
    const originalListen = AppState.addEventListener;
    AppState.addEventListener = (_: string, fn: (state: string) => void) => {
      listeners.push(fn);
      return { remove: () => {} };
    };
    const onSaveFreeWrite = jest.fn();
    const tree = renderInAct(
      <DevotionalCard state={makeCompleteTodayState({ reflectionStatus: 'empty', freeWriteDraft: '', onSaveFreeWrite })} />,
    );
    const field = () => tree.root.findByProps({ testID: 'home-reflect-composer' });
    const line = () => textContent(tree.root.findAllByProps({ testID: 'home-reflect-save-line' })[0]);

    expect(tree.root.findAllByProps({ testID: 'home-reflect-save-line' })).toHaveLength(0);
    act(() => field().props.onFocus());
    expect(line()).toBe('Saves to your Journal as you write');

    act(() => field().props.onChangeText('Be still.'));
    expect(line()).toBe('Saves to your Journal as you write');
    act(() => { jest.advanceTimersByTime(900); });
    expect(line()).toBe('Saved to Journal');

    act(() => field().props.onChangeText('Be still. I needed'));
    mockFlushStore.mockClear();
    act(() => listeners.forEach((fn) => fn('background')));
    expect(onSaveFreeWrite).toHaveBeenLastCalledWith(expect.anything(), 'Be still. I needed');
    expect(mockFlushStore).toHaveBeenCalledTimes(1);
    expect(line()).toBe('Saved to Journal');

    act(() => tree.unmount());
    AppState.addEventListener = originalListen;
    jest.useRealTimers();
  });

  it("prefills the tomorrow-locked composer from the completed day's journal entry, not tomorrow's", () => {
    mockStoreState.journalEntries = [
      makeJournalEntry({ dayNumber: 1, content: 'Written after day one.' }),
      makeJournalEntry({ id: 'dev-1:2', dayNumber: 2, content: 'Stray entry on tomorrow.' }),
    ];
    const state = makeTomorrowLockedState({
      dayData: makeDayData({ dayNumber: 2, isRead: false }),
      daysCompleted: 1,
      completedDayData: makeDayData({ dayNumber: 1, isRead: true, readAt: '2026-09-04T08:00:00Z' }),
    });
    const tree = renderInAct(<DevotionalCard state={state} />);

    const composer = tree.root.findByProps({ testID: 'home-reflect-composer' });
    expect(composer.props.value).toBe('Written after day one.');
    expect(findByLabel(tree, 'Finish your reflection').length).toBeGreaterThan(0);
  });

  it("hides the tomorrow-locked composer once the completed day's reflection is complete", () => {
    mockStoreState.journalEntries = [
      makeJournalEntry({
        dayNumber: 1,
        content: 'Done.',
        questionResponses: [
          { question: 'Q1', response: 'A1' },
          { question: 'Q2', response: 'A2' },
        ],
      }),
    ];
    const onReflect = jest.fn();
    const state = makeTomorrowLockedState({
      dayData: makeDayData({ dayNumber: 2, isRead: false }),
      daysCompleted: 1,
      completedDayData: makeDayData({
        dayNumber: 1,
        isRead: true,
        readAt: '2026-09-04T08:00:00Z',
        reflectionQuestions: ['Q1', 'Q2'],
      }),
      onReflect,
    });
    const tree = renderInAct(<DevotionalCard state={state} />);

    expect(tree.root.findAll((node: any) => node.props.testID === 'home-reflect-composer')).toHaveLength(0);
    expect(tree.root.findByProps({ testID: 'home-devotional-cta' })).toBeTruthy();
    const reflectLinks = findByLabel(tree, "Reflect on today's reading");
    expect(reflectLinks.length).toBeGreaterThan(0);
    act(() => {
      reflectLinks[0].props.onPress();
    });
    expect(onReflect).toHaveBeenCalledWith(1);
  });

  it('keeps the CTA pill and reflect link when tomorrow-locked carries no completed day', () => {
    const state = makeTomorrowLockedState({ completedDayData: null, daysCompleted: 3 });
    const tree = renderInAct(<DevotionalCard state={state} />);

    expect(tree.root.findAll((node: any) => node.props.testID === 'home-reflect-composer')).toHaveLength(0);
    expect(tree.root.findByProps({ testID: 'home-devotional-cta' })).toBeTruthy();
    expect(findByLabel(tree, "Reflect on today's reading").length).toBeGreaterThan(0);
  });

  it('autosaves the typed draft after the debounce/maxWait window elapses', () => {
    jest.useFakeTimers();
    const onSaveFreeWrite = jest.fn();
    const state = makeCompleteTodayState({
      reflectionStatus: 'empty',
      freeWriteDraft: '',
      onSaveFreeWrite,
      dayData: makeDayData({ dayNumber: 3 }),
    });
    const tree = renderInAct(<DevotionalCard state={state} />);

    const composer = tree.root.findByProps({ testID: 'home-reflect-composer' });
    act(() => {
      composer.props.onChangeText('What stayed with me today.');
    });

    act(() => {
      jest.advanceTimersByTime(2100);
    });

    expect(onSaveFreeWrite).toHaveBeenCalledWith(3, 'What stayed with me today.');

    jest.useRealTimers();
  });
});

describe('DevotionalCard completed-day hold while editing', () => {
  beforeEach(() => {
    mockStoreState.journalEntries = [];
    resetSyncSessionFenceForTesting();
  });

  afterEach(() => {
    resetSyncSessionFenceForTesting();
  });

  it('keeps the Day 3 composer when focused as calendar-eligible Day 4 becomes reveal-ready', () => {
    jest.useFakeTimers();
    const onSaveFreeWrite = jest.fn();
    const onReflect = jest.fn();
    const day3 = makeCompleteTodayState({
      reflectionStatus: 'empty',
      freeWriteDraft: 'Day 3 still with me.',
      onSaveFreeWrite,
      onReflect,
      dayData: makeDayData({ dayNumber: 3, title: 'Walking by Faith', isRead: true }),
    });
    const tree = renderInAct(
      <DevotionalCard state={day3} seriesId="series-faith" progressIdentity="account-a" />,
    );

    const composer = tree.root.findByProps({ testID: 'home-reflect-composer' });
    act(() => {
      composer.props.onFocus();
      composer.props.onChangeText('Day 3 still with me. More to say.');
    });

    act(() => {
      tree.update(
        <DevotionalCard
          state={makeRevealReadyState()}
          seriesId="series-faith"
          progressIdentity="account-a"
        />,
      );
    });

    const heldComposer = tree.root.findByProps({ testID: 'home-reflect-composer' });
    expect(heldComposer.props.value).toBe('Day 3 still with me. More to say.');
    expect(
      tree.root.findAll((node: any) => node.type === 'Text' && textContent(node).includes('Walking by Faith')).length,
    ).toBeGreaterThan(0);
    expect(
      tree.root.findAll((node: any) => node.type === 'Text' && textContent(node).includes('Reveal your devotional')).length,
    ).toBe(0);

    act(() => {
      jest.advanceTimersByTime(2100);
    });
    expect(onSaveFreeWrite).toHaveBeenCalledWith(3, 'Day 3 still with me. More to say.');

    act(() => {
      findByLabel(tree, 'Open full reflection')[0].props.onPress();
    });
    expect(onReflect).toHaveBeenCalledWith(3);

    jest.useRealTimers();
  });

  it.each([
    ['today', makeCompleteTodayState({ dayData: makeDayData({ dayNumber: 3 }) })],
    ['tomorrow-locked', makeTomorrowLockedState({ completedDayData: makeDayData({ dayNumber: 3 }) })],
  ])('takes in words saved elsewhere while the %s field is held for editing', (_name, state) => {
    const card = () => <DevotionalCard state={{ ...state }} seriesId="dev-1" progressIdentity="account-a" />;
    mockStoreState.journalEntries = [makeJournalEntry({ dayNumber: 3, content: 'Mine.' })];
    const tree = renderInAct(card());
    const field = () => tree.root.findByProps({ testID: 'home-reflect-composer' });
    act(() => { field().props.onFocus(); });
    mockStoreState.journalEntries = [makeJournalEntry({ dayNumber: 3, content: 'Mine. From the iPad.' })];
    act(() => { tree.update(card()); });
    expect(field().props.value).toBe('Mine. From the iPad.');
    act(() => { tree.unmount(); });
    mockStoreState.journalEntries = [];
  });

  it('keeps words saved elsewhere when they finish the reflection and take the field away', () => {
    jest.useFakeTimers();
    const onSaveFreeWrite = jest.fn();
    const state = makeTomorrowLockedState({
      completedDayData: makeDayData({ dayNumber: 3, reflectionQuestions: ['What stood out?'] }),
      onSaveFreeWrite,
    });
    const card = () => <DevotionalCard state={{ ...state }} seriesId="dev-1" progressIdentity="account-a" />;
    mockStoreState.journalEntries = [makeJournalEntry({ dayNumber: 3, content: 'Mine.' })];
    const tree = renderInAct(card());
    const field = () => tree.root.findByProps({ testID: 'home-reflect-composer' });
    act(() => { field().props.onFocus(); field().props.onChangeText('Mine. Typing'); });
    mockStoreState.journalEntries = [makeJournalEntry({
      dayNumber: 3,
      content: 'Mine. From the iPad.',
      questionResponses: [{ question: 'What stood out?', response: 'Hope' }],
    })];
    act(() => { tree.update(card()); });
    expect(onSaveFreeWrite).toHaveBeenCalledTimes(1);
    expect(onSaveFreeWrite.mock.calls[0][1]).toContain('Typing');
    expect(onSaveFreeWrite.mock.calls[0][1]).toContain('From the iPad.');
    act(() => { tree.unmount(); });
    mockStoreState.journalEntries = [];
    jest.useRealTimers();
  });

  it('defers same-day save presentation until blur without replacing in-flight typing', () => {
    const onSaveFreeWrite = jest.fn();
    const tree = renderInAct(
      <DevotionalCard
        state={makeCompleteTodayState({
          reflectionStatus: 'empty',
          freeWriteDraft: '',
          onSaveFreeWrite,
          dayData: makeDayData({ dayNumber: 3 }),
        })}
        seriesId="series-faith"
        progressIdentity="account-a"
      />,
    );

    const composer = tree.root.findByProps({ testID: 'home-reflect-composer' });
    act(() => {
      composer.props.onFocus();
      composer.props.onChangeText('Typed before the store echoed the save.');
    });

    act(() => {
      tree.update(
        <DevotionalCard
          state={makeCompleteTodayState({
            reflectionStatus: 'started',
            freeWriteDraft: 'Saved echo from the store.',
            onSaveFreeWrite,
            dayData: makeDayData({ dayNumber: 3 }),
          })}
          seriesId="series-faith"
          progressIdentity="account-a"
        />,
      );
    });

    expect(tree.root.findByProps({ testID: 'home-reflect-composer' }).props.value).toBe(
      'Typed before the store echoed the save.',
    );
    act(() => {
      tree.root.findByProps({ testID: 'home-reflect-composer' }).props.onBlur();
    });
    expect(onSaveFreeWrite).toHaveBeenCalledTimes(1);
    expect(onSaveFreeWrite).toHaveBeenCalledWith(
      3,
      'Typed before the store echoed the save.',
    );
    expect(
      tree.root.findAll(
        (node: any) => node.type === 'Text' && textContent(node).includes('Finish your reflection'),
      ).length,
    ).toBeGreaterThan(0);
  });

  it('shows reveal-ready after blur ends the held Day 3 edit', () => {
    const tree = renderInAct(
      <DevotionalCard
        state={makeCompleteTodayState({ dayData: makeDayData({ dayNumber: 3 }) })}
        seriesId="series-faith"
        progressIdentity="account-a"
      />,
    );

    act(() => {
      tree.root.findByProps({ testID: 'home-reflect-composer' }).props.onFocus();
    });
    act(() => {
      tree.update(
        <DevotionalCard
          state={makeRevealReadyState()}
          seriesId="series-faith"
          progressIdentity="account-a"
        />,
      );
    });
    expect(tree.root.findAll((node: any) => node.props.testID === 'home-reflect-composer').length).toBeGreaterThan(0);

    act(() => {
      tree.root.findByProps({ testID: 'home-reflect-composer' }).props.onBlur();
    });

    expect(tree.root.findAll((node: any) => node.props.testID === 'home-reflect-composer')).toHaveLength(0);
    expect(
      tree.root.findAll((node: any) => node.type === 'Text' && textContent(node).includes('Reveal your devotional')).length,
    ).toBeGreaterThan(0);
  });

  it('shows reveal-ready when Today loses screen focus during a held Day 3 edit', () => {
    const tree = renderInAct(
      <DevotionalCard
        state={makeCompleteTodayState({ dayData: makeDayData({ dayNumber: 3 }) })}
        seriesId="series-faith"
        progressIdentity="account-a"
      />,
    );

    act(() => {
      tree.root.findByProps({ testID: 'home-reflect-composer' }).props.onFocus();
    });
    act(() => {
      tree.update(
        <DevotionalCard
          state={makeRevealReadyState()}
          seriesId="series-faith"
          progressIdentity="account-a"
        />,
      );
    });
    expect(tree.root.findAll((node: any) => node.props.testID === 'home-reflect-composer').length).toBeGreaterThan(0);

    act(() => {
      tree.update(
        <DevotionalCard
          state={makeRevealReadyState()}
          seriesId="series-faith"
          progressIdentity="account-a"
          screenFocused={false}
        />,
      );
    });

    expect(tree.root.findAll((node: any) => node.props.testID === 'home-reflect-composer')).toHaveLength(0);
    expect(
      tree.root.findAll((node: any) => node.type === 'Text' && textContent(node).includes('Reveal your devotional')).length,
    ).toBeGreaterThan(0);
  });

  it('does not keep a held Day 3 draft after the series identity changes', () => {
    const onSaveFreeWrite = jest.fn();
    const tree = renderInAct(
      <DevotionalCard
        state={makeCompleteTodayState({
          freeWriteDraft: 'First series draft.',
          onSaveFreeWrite,
          dayData: makeDayData({ dayNumber: 3 }),
        })}
        seriesId="series-faith"
        progressIdentity="account-a"
      />,
    );

    act(() => {
      const composer = tree.root.findByProps({ testID: 'home-reflect-composer' });
      composer.props.onFocus();
      composer.props.onChangeText('First series draft. Still typing.');
    });
    act(() => {
      tree.update(
        <DevotionalCard
          state={makeRevealReadyState({ seriesTitle: 'New Mercy' })}
          seriesId="series-mercy"
          progressIdentity="account-a"
        />,
      );
    });

    expect(tree.root.findAll((node: any) => node.props.testID === 'home-reflect-composer')).toHaveLength(0);
    expect(
      tree.root.findAll((node: any) => node.type === 'Text' && textContent(node).includes('Reveal your devotional')).length,
    ).toBeGreaterThan(0);
    expect(JSON.stringify(tree.toJSON())).not.toContain('First series draft. Still typing.');
    expect(onSaveFreeWrite).toHaveBeenCalledTimes(1);
    expect(onSaveFreeWrite).toHaveBeenCalledWith(
      3,
      'First series draft. Still typing.',
    );
  });

  it('does not keep an old account draft after identity replacement', () => {
    const tree = renderInAct(
      <DevotionalCard
        state={makeCompleteTodayState({
          freeWriteDraft: 'Account A draft.',
          dayData: makeDayData({ dayNumber: 3 }),
        })}
        seriesId="series-faith"
        progressIdentity="account-a"
      />,
    );

    act(() => {
      const composer = tree.root.findByProps({ testID: 'home-reflect-composer' });
      composer.props.onFocus();
      composer.props.onChangeText('Account A draft. Private words.');
    });
    act(() => {
      tree.update(
        <DevotionalCard
          state={makeCompleteTodayState({
            freeWriteDraft: 'Account B empty start.',
            dayData: makeDayData({ dayNumber: 3, title: 'Other Ground' }),
            seriesTitle: 'Other Ground Series',
          })}
          seriesId="series-other"
          progressIdentity="account-b"
        />,
      );
    });

    const nextComposer = tree.root.findByProps({ testID: 'home-reflect-composer' });
    expect(nextComposer.props.value).toBe('Account B empty start.');
    expect(nextComposer.props.value).not.toContain('Private words.');
  });

  it('does not flush an old account draft after a completed account reset', () => {
    jest.useFakeTimers();
    const onSaveAccountA = jest.fn();
    const onSaveAccountB = jest.fn();
    const tree = renderInAct(
      <DevotionalCard
        state={makeCompleteTodayState({
          freeWriteDraft: 'Account A draft.',
          onSaveFreeWrite: onSaveAccountA,
          dayData: makeDayData({ dayNumber: 3 }),
        })}
        seriesId="series-faith"
        progressIdentity="account-a"
      />,
    );

    act(() => {
      const composer = tree.root.findByProps({ testID: 'home-reflect-composer' });
      composer.props.onFocus();
      composer.props.onChangeText('Account A draft. Pending private words.');
    });

    const resetToken = beginLocalResetSession();
    endLocalResetSession(resetToken);
    act(() => {
      tree.update(
        <DevotionalCard
          state={makeCompleteTodayState({
            freeWriteDraft: '',
            onSaveFreeWrite: onSaveAccountB,
            dayData: makeDayData({ dayNumber: 1, title: 'A New Start' }),
          })}
          seriesId="series-new"
          progressIdentity="account-b"
        />,
      );
      jest.runOnlyPendingTimers();
    });

    expect(onSaveAccountA).not.toHaveBeenCalled();
    expect(onSaveAccountB).not.toHaveBeenCalled();
    jest.useRealTimers();
  });

  it('flushes a focused draft when Today exits without changing card state', () => {
    jest.useFakeTimers();
    const onSaveFreeWrite = jest.fn();
    const state = makeCompleteTodayState({
      freeWriteDraft: '',
      onSaveFreeWrite,
      dayData: makeDayData({ dayNumber: 3 }),
    });
    const tree = renderInAct(
      <DevotionalCard
        state={state}
        seriesId="series-faith"
        progressIdentity="account-a"
      />,
    );

    act(() => {
      const composer = tree.root.findByProps({ testID: 'home-reflect-composer' });
      composer.props.onFocus();
      composer.props.onChangeText('Save this before Today exits.');
    });
    act(() => {
      tree.update(
        <DevotionalCard
          state={state}
          seriesId="series-faith"
          progressIdentity="account-a"
          screenFocused={false}
        />,
      );
    });

    expect(onSaveFreeWrite).toHaveBeenCalledTimes(1);
    expect(onSaveFreeWrite).toHaveBeenCalledWith(3, 'Save this before Today exits.');
    act(() => {
      jest.runOnlyPendingTimers();
    });
    expect(onSaveFreeWrite).toHaveBeenCalledTimes(1);
    jest.useRealTimers();
  });

  it('keeps a focused tomorrow-locked reflection on its completed day when that day becomes reveal-ready', () => {
    jest.useFakeTimers();
    const onSaveFreeWrite = jest.fn();
    const tomorrowLocked = makeTomorrowLockedState({
      devotionalId: 'dev-1',
      daysCompleted: 3,
      completedDayData: makeDayData({ dayNumber: 3, isRead: true }),
      dayData: makeDayData({ dayNumber: 4, isRead: false }),
      onSaveFreeWrite,
    });
    const tree = renderInAct(
      <DevotionalCard
        state={tomorrowLocked}
        seriesId="series-faith"
        progressIdentity="account-a"
      />,
    );

    act(() => {
      const composer = tree.root.findByProps({ testID: 'home-reflect-composer' });
      composer.props.onFocus();
      composer.props.onChangeText('A Day 3 thought at midnight.');
    });
    act(() => {
      tree.update(
        <DevotionalCard
          state={makeRevealReadyState()}
          seriesId="series-faith"
          progressIdentity="account-a"
        />,
      );
      jest.advanceTimersByTime(2100);
    });

    expect(tree.root.findByProps({ testID: 'home-reflect-composer' }).props.value).toBe(
      'A Day 3 thought at midnight.',
    );
    expect(onSaveFreeWrite).toHaveBeenCalledWith(3, 'A Day 3 thought at midnight.');

    act(() => {
      tree.root.findByProps({ testID: 'home-reflect-composer' }).props.onBlur();
    });
    expect(tree.root.findAll((node: any) => node.props.testID === 'home-reflect-composer')).toHaveLength(0);
    expect(
      tree.root.findAll((node: any) => node.type === 'Text' && textContent(node).includes('Reveal your devotional')).length,
    ).toBeGreaterThan(0);
    jest.useRealTimers();
  });

  it('does not suppress reveal-ready when the Day 3 composer was never focused', () => {
    const tree = renderInAct(
      <DevotionalCard
        state={makeCompleteTodayState({ dayData: makeDayData({ dayNumber: 3 }) })}
        seriesId="series-faith"
        progressIdentity="account-a"
      />,
    );

    act(() => {
      tree.update(
        <DevotionalCard
          state={makeRevealReadyState()}
          seriesId="series-faith"
          progressIdentity="account-a"
        />,
      );
    });

    expect(tree.root.findAll((node: any) => node.props.testID === 'home-reflect-composer')).toHaveLength(0);
    expect(
      tree.root.findAll((node: any) => node.type === 'Text' && textContent(node).includes('Reveal your devotional')).length,
    ).toBeGreaterThan(0);
  });
});

describe('DevotionalCard pending-initial-resume', () => {
  it('offers Continue without forcing another navigation', () => {
    const onResume = jest.fn();
    const tree = renderInAct(
      <DevotionalCard
        state={{ type: 'pending-initial-resume', onResume }}
      />,
    );

    expect(tree.root.findByProps({ testID: 'home-pending-initial-resume' })).toBeTruthy();
    act(() => {
      findByLabel(tree, 'Continue')[0].props.onPress();
    });
    expect(onResume).toHaveBeenCalledTimes(1);
  });

  it('keeps a readable series visible and offers a nonblocking resume', () => {
    const onResume = jest.fn();
    const tree = renderInAct(
      <DevotionalCard
        state={{
          type: 'unread',
          dayData: makeDayData(),
          dayLabel: 'Today',
          seriesTitle: 'Faith Foundations',
          progress: 0,
          daysCompleted: 0,
          totalDays: 7,
          onContinue: noop,
          onCreateNew: noop,
          ctaText: 'Begin Your Journey',
        }}
        nonblockingResume={{ onResume }}
      />,
    );

    expect(tree.root.findByProps({ testID: 'home-pending-initial-resume-inline' })).toBeTruthy();
    expect(tree.root.findAll((node: { props?: { testID?: string } }) => (
      node.props?.testID === 'home-pending-initial-resume'
    ))).toHaveLength(0);
    act(() => {
      tree.root.findByProps({ testID: 'home-pending-initial-resume-inline' }).props.onPress();
    });
    expect(onResume).toHaveBeenCalledTimes(1);
  });
});

describe('DevotionalCard first-series-failed', () => {
  it('shows the failure copy and routes Try again / Not now to the state callbacks', () => {
    const onTryAgain = jest.fn();
    const onDismiss = jest.fn();
    const tree = renderInAct(
      <DevotionalCard
        state={{ type: 'first-series-failed', message: 'We couldn’t reach the writing service.', onTryAgain, onDismiss }}
      />,
    );

    expect(tree.root.findByProps({ testID: 'home-first-series-failed' })).toBeTruthy();
    expect(
      tree.root.findAll(
        (node: any) => node.type === 'Text' && textContent(node).includes('We couldn’t reach the writing service.'),
      ).length,
    ).toBeGreaterThan(0);

    act(() => {
      findByLabel(tree, 'Try again')[0].props.onPress();
    });
    expect(onTryAgain).toHaveBeenCalledTimes(1);

    act(() => {
      findByLabel(tree, 'Not now')[0].props.onPress();
    });
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});

describe('DevotionalCard preparing activity', () => {
  const state: Extract<DevotionalCardState, { type: 'preparing' }> = {
    type: 'preparing', progress: 0, seriesTitle: 'your devotional', dayNumber: 1, activity: 'active', onCreateNew: noop,
  };

  afterEach(() => {
    mockAppForegrounded = true;
    mockReducedMotion = false;
  });

  it('shows activity without a paper icon or an almost-ready promise', () => {
    const tree = renderInAct(<DevotionalCard state={state} />);
    expect(tree.root.findAllByType(PageMark)).toHaveLength(0);
    expect(tree.root.findAll((node: any) => typeof node.type === 'string' && node.props.testID === 'generation-pulse')).toHaveLength(1);
    expect(textContent(tree.root)).toContain('Writing your first devotional.');
    expect(textContent(tree.root)).not.toContain('almost ready');
    expect(textContent(tree.root)).not.toContain('· Preparing');
  });

  it.each(['hidden', 'background', 'reduced-motion'])('keeps the activity still when %s', (condition) => {
    mockAppForegrounded = condition !== 'background';
    mockReducedMotion = condition === 'reduced-motion';
    const { withRepeat } = require('react-native-reanimated');
    withRepeat.mockClear();
    const tree = renderInAct(<DevotionalCard state={state} screenFocused={condition !== 'hidden'} />);
    expect(withRepeat).not.toHaveBeenCalled();
    expect(textContent(tree.root)).toContain('Writing your first devotional.');
  });

  it('cancels the active pulse when Today loses focus', () => {
    const { withRepeat, cancelAnimation } = require('react-native-reanimated');
    withRepeat.mockClear();
    const tree = renderInAct(<DevotionalCard state={state} />);
    expect(withRepeat).toHaveBeenCalled();
    const cancellations = cancelAnimation.mock.calls.length;
    withRepeat.mockClear();
    act(() => tree.update(<DevotionalCard state={state} screenFocused={false} />));
    expect(cancelAnimation.mock.calls.length).toBeGreaterThan(cancellations);
    expect(withRepeat).not.toHaveBeenCalled();
  });
});

describe('DevotionalCard daily recovery', () => {
  const baseState: Extract<DevotionalCardState, { type: 'preparing' }> = {
    type: 'preparing',
    progress: 0,
    seriesTitle: 'Faith Foundations',
    dayNumber: 2,
    activity: 'active',
    onCreateNew: noop,
  };

  it.each(['idle', 'unknown'] as const)('keeps an %s missing day neutral and still', (activity) => {
    const { withRepeat } = require('react-native-reanimated');
    withRepeat.mockClear();
    const tree = renderInAct(
      <DevotionalCard state={{ ...baseState, activity, recovery: activity === 'idle' ? {
        status: 'idle',
        onCheckAgain: jest.fn(async () => undefined),
        onRetry: jest.fn(async () => undefined),
      } : undefined }} />,
    );

    expect(textContent(tree.root)).toContain('Day 2 isn’t available yet.');
    expect(textContent(tree.root)).not.toContain('Writing Day 2.');
    expect(withRepeat).not.toHaveBeenCalled();
    expect(tree.root.findByProps({ testID: 'home-preparing-state' }).props.accessibilityState).toEqual({ busy: false });
  });

  it('shows a safe failed-job message and routes Try again to the job retry', () => {
    const onRetry = jest.fn(async () => undefined);
    const tree = renderInAct(
      <DevotionalCard
        state={{
          ...baseState,
          recovery: {
            status: 'failed',
            jobId: 'job-1',
            canRetry: true,
            failureKind: 'job',
            onCheckAgain: jest.fn(async () => undefined),
            onRetry,
          },
        }}
      />,
    );

    expect(tree.root.findAll((node: any) => textContent(node).includes('Your series is safe.')).length).toBeGreaterThan(0);
    act(() => findByLabel(tree, 'Try again')[0].props.onPress());
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('opens reading options instead of asking a read-only series to prepare another day', () => {
    const onCheckAgain = jest.fn();
    const onRetry = jest.fn();
    const onOpenReadingOptions = jest.fn();
    const tree = renderInAct(
      <DevotionalCard state={{ ...baseState, activity: 'unknown', dayNumber: 3, recovery: {
        status: 'blocked', reason: 'series-read-only', onCheckAgain, onRetry, onOpenReadingOptions,
      } }} />,
    );
    expect(textContent(tree.root)).toContain('Day 3');
    expect(textContent(tree.root)).not.toContain('Open Today');
    expect(findByLabel(tree, 'Check again')).toHaveLength(0);
    expect(findByLabel(tree, 'Try again')).toHaveLength(0);
    const button = findByLabel(tree, 'Open reading options')[0];
    expect(button.props.accessibilityHint).toContain('Day 3');
    act(() => button.props.onPress());
    expect(onOpenReadingOptions).toHaveBeenCalledTimes(1);
    expect(onCheckAgain).not.toHaveBeenCalled();
    expect(onRetry).not.toHaveBeenCalled();
  });

  it('offers Check again without retry copy when the server exhausted retries', () => {
    const tree = renderInAct(
      <DevotionalCard
        state={{
          ...baseState,
          recovery: {
            status: 'failed',
            jobId: 'job-1',
            canRetry: false,
            failureKind: 'job',
            onCheckAgain: jest.fn(async () => undefined),
            onRetry: jest.fn(async () => undefined),
          },
        }}
      />,
    );

    expect(findByLabel(tree, 'Check again').length).toBeGreaterThan(0);
    expect(tree.root.findAll((node: any) => textContent(node).includes('Try this reading again'))).toHaveLength(0);
  });

  it('says when a day the server will not retry is tried again, and keeps Check again to find it', () => {
    const onCheckAgain = jest.fn(async () => undefined);
    const tree = renderInAct(
      <DevotionalCard
        state={{
          ...baseState,
          recovery: {
            status: 'failed',
            jobId: 'job-1',
            canRetry: false,
            failureKind: 'job',
            retriesExhausted: true,
            onCheckAgain,
            onRetry: jest.fn(async () => undefined),
          },
        }}
      />,
    );

    expect(tree.root.findAll((node: any) => textContent(node).includes('We couldn’t prepare Day 2.')).length).toBeGreaterThan(0);
    expect(tree.root.findAll((node: any) => textContent(node).includes('We’ll try this reading again tomorrow.')).length)
      .toBeGreaterThan(0);
    act(() => findByLabel(tree, 'Check again')[0].props.onPress());
    expect(onCheckAgain).toHaveBeenCalledTimes(1);
  });

  it('keeps Check again visible with disabled and busy feedback while checking', () => {
    const tree = renderInAct(
      <DevotionalCard
        state={{
          ...baseState,
          recovery: {
            status: 'checking',
            operation: 'discover',
            onCheckAgain: jest.fn(async () => undefined),
            onRetry: jest.fn(async () => undefined),
          },
        }}
      />,
    );

    const button = findByLabel(tree, 'Checking...').find((node: any) => node.props.accessibilityState);
    expect(button.props.disabled).toBe(true);
    expect(button.props.accessibilityState).toEqual({ disabled: true, busy: true });
    expect(tree.root.findAllByType(require('react-native').ActivityIndicator)).toHaveLength(1);
    expect(tree.root.findAll((node: any) => textContent(node).includes('Looking for Day 2.')).length).toBeGreaterThan(0);
  });

  it('labels an active job as preparing without claiming it is almost ready', () => {
    const tree = renderInAct(
      <DevotionalCard
        state={{
          ...baseState,
          recovery: {
            status: 'running',
            jobId: 'job-1',
            onCheckAgain: jest.fn(async () => undefined),
            onRetry: jest.fn(async () => undefined),
          },
        }}
      />,
    );

    expect(tree.root.findAll((node: any) => textContent(node).includes('Preparing Day 2.')).length).toBeGreaterThan(0);
    expect(tree.root.findAll((node: any) => textContent(node).includes('almost ready')).length).toBe(0);
  });

  it.each([
    {
      recovery: { status: 'blocked' as const, reason: 'day-not-ready' as const },
      title: 'Day 2 isn’t available yet.',
    },
    {
      recovery: { status: 'blocked' as const, reason: 'read-sync-pending' as const },
      title: 'Saving your last reading.',
    },
    {
      recovery: { status: 'service-error' as const },
      title: 'We couldn’t check Day 2.',
    },
  ])('shows $title as a server response with a check-again action', ({ recovery, title }) => {
    const tree = renderInAct(
      <DevotionalCard
        state={{
          ...baseState,
          recovery: {
            ...recovery,
            onCheckAgain: jest.fn(async () => undefined),
            onRetry: jest.fn(async () => undefined),
          },
        }}
      />,
    );

    expect(tree.root.findAll((node: any) => textContent(node).includes(title)).length).toBeGreaterThan(0);
    expect(tree.root.findAll((node: any) => textContent(node).includes('lost connection'))).toHaveLength(0);
    expect(findByLabel(tree, 'Check again').length).toBeGreaterThan(0);
  });
});

describe('DevotionalCard meaningful motion', () => {
  beforeEach(() => {
    clearTodayProgressHistory();
  });

  it('plays a newly earned delta once when Home becomes visible, then remains still', () => {
    const timing = jest.requireMock('react-native-reanimated').withTiming;
    const tree = renderInAct(<AnimatedProgressBar progress={43} seriesKey="series-a" colors={mockTestColors} />);
    timing.mockClear();
    act(() => tree.update(<AnimatedProgressBar progress={57} seriesKey="series-a" colors={mockTestColors} active={false} />));
    expect(timing).not.toHaveBeenCalled();
    act(() => tree.update(<AnimatedProgressBar progress={57} seriesKey="series-a" colors={mockTestColors} />));
    expect(timing).toHaveBeenCalledTimes(1);
    expect(timing).toHaveBeenCalledWith(0.57, expect.objectContaining({ duration: 250 }));
    timing.mockClear();
    act(() => tree.update(<AnimatedProgressBar progress={57} seriesKey="series-a" colors={mockTestColors} active={false} />));
    act(() => tree.update(<AnimatedProgressBar progress={57} seriesKey="series-a" colors={mockTestColors} />));
    expect(timing).not.toHaveBeenCalled();
    act(() => tree.update(<AnimatedProgressBar progress={86} seriesKey="series-b" colors={mockTestColors} />));
    expect(timing).not.toHaveBeenCalled();
    act(() => tree.unmount());
  });

  function makeUnreadState(
    overrides: Partial<Extract<DevotionalCardState, { type: 'unread' }>> = {},
  ): Extract<DevotionalCardState, { type: 'unread' }> {
    return {
      type: 'unread',
      dayData: makeDayData({ isRead: false }),
      dayLabel: 'Today',
      seriesTitle: 'Faith Foundations',
      progress: 42.9,
      daysCompleted: 3,
      totalDays: 7,
      onContinue: noop,
      onCreateNew: noop,
      ctaText: 'Continue Reading',
      ...overrides,
    };
  }

  it('shows current progress immediately on an initial ready mount without a page-mark entrance', () => {
    const tree = renderInAct(<DevotionalCard state={makeUnreadState()} />);

    expect(tree.root.findByProps({ testID: 'devotional-progress-bar' }).props.accessibilityValue).toEqual({
      min: 0,
      max: 100,
      now: 43,
    });
    expect(tree.root.findAllByType(PageMark)).toHaveLength(0);
  });

  it('keeps an earned delta when completion ambience remounts the progress bar', () => {
    const timing = jest.requireMock('react-native-reanimated').withTiming;
    const tree = renderInAct(<DevotionalCard state={makeUnreadState({ progress: 43 })} />);
    act(() => tree.update(<DevotionalCard state={makeUnreadState({ progress: 43 })} screenFocused={false} />));
    act(() => tree.update(<DevotionalCard state={makeUnreadState({ progress: 57 })} screenFocused={false} ambienceVisible />));
    timing.mockClear();

    act(() => tree.update(<DevotionalCard state={makeUnreadState({ progress: 57 })} ambienceVisible />));
    expect(timing).toHaveBeenCalledWith(0.57, expect.objectContaining({ duration: 250 }));
    timing.mockClear();
    act(() => tree.update(<DevotionalCard state={makeUnreadState({ progress: 57 })} screenFocused={false} ambienceVisible />));
    act(() => tree.update(<DevotionalCard state={makeUnreadState({ progress: 57 })} ambienceVisible />));
    expect(timing).not.toHaveBeenCalled();
    act(() => tree.unmount());
  });

  it('snaps the first cached session entry and after identity or series change', () => {
    const timing = jest.requireMock('react-native-reanimated').withTiming;
    const first = getTodayProgressHistory('device-1', 'series-a');
    const tree = renderInAct(
      <AnimatedProgressBar progress={43} seriesKey="series-a" colors={mockTestColors} historyRef={first} />,
    );
    expect(timing).not.toHaveBeenCalled();
    act(() => tree.unmount());

    const sameValue = getTodayProgressHistory('device-1', 'series-a');
    const replay = renderInAct(
      <AnimatedProgressBar progress={43} seriesKey="series-a" colors={mockTestColors} historyRef={sameValue} />,
    );
    expect(timing).not.toHaveBeenCalled();
    act(() => replay.unmount());

    const otherIdentity = getTodayProgressHistory('device-2', 'series-a');
    const remounted = renderInAct(
      <AnimatedProgressBar progress={57} seriesKey="series-a" colors={mockTestColors} historyRef={otherIdentity} />,
    );
    expect(timing).not.toHaveBeenCalled();
    act(() => remounted.unmount());

    const otherSeries = getTodayProgressHistory('device-2', 'series-b');
    const changed = renderInAct(
      <AnimatedProgressBar progress={86} seriesKey="series-b" colors={mockTestColors} historyRef={otherSeries} />,
    );
    expect(timing).not.toHaveBeenCalled();
    act(() => changed.unmount());
  });

  it('keeps a pending current-session earned delta after Home remounts', () => {
    const timing = jest.requireMock('react-native-reanimated').withTiming;
    const history = getTodayProgressHistory('device-1', 'series-a');
    const tree = renderInAct(
      <AnimatedProgressBar progress={43} seriesKey="series-a" colors={mockTestColors} historyRef={history} />,
    );
    timing.mockClear();
    act(() => tree.unmount());

    const remounted = renderInAct(
      <AnimatedProgressBar
        progress={57}
        seriesKey="series-a"
        colors={mockTestColors}
        active={false}
        historyRef={history}
      />,
    );
    expect(timing).not.toHaveBeenCalled();
    act(() => remounted.update(
      <AnimatedProgressBar progress={57} seriesKey="series-a" colors={mockTestColors} historyRef={history} />,
    ));
    expect(timing).toHaveBeenCalledTimes(1);
    expect(timing).toHaveBeenCalledWith(0.57, expect.objectContaining({ duration: 250 }));
    act(() => remounted.unmount());
  });

  it('wires retained session history through a DevotionalCard remount', () => {
    const timing = jest.requireMock('react-native-reanimated').withTiming;
    const tree = renderInAct(
      <DevotionalCard
        state={makeUnreadState({ progress: 43 })}
        seriesId="series-a"
        progressIdentity="device-1"
      />,
    );
    timing.mockClear();
    act(() => tree.unmount());

    const remounted = renderInAct(
      <DevotionalCard
        state={makeUnreadState({ progress: 57 })}
        seriesId="series-a"
        progressIdentity="device-1"
        screenFocused={false}
      />,
    );
    expect(timing).not.toHaveBeenCalled();
    act(() => remounted.update(
      <DevotionalCard
        state={makeUnreadState({ progress: 57 })}
        seriesId="series-a"
        progressIdentity="device-1"
      />,
    ));
    expect(timing).toHaveBeenCalledWith(0.57, expect.objectContaining({ duration: 250 }));
    act(() => remounted.unmount());
  });

  it('marks a live preparing-to-ready transition without changing the settled progress value', () => {
    let tree: any;
    act(() => {
      tree = renderer.create(
        <DevotionalCard
          state={{
            type: 'preparing',
            progress: 0.4,
            seriesTitle: 'Faith Foundations',
            dayNumber: 4,
            activity: 'active',
            onCreateNew: noop,
          }}
        />,
      );
    });
    expect(tree.root.findAllByType(PageMark)).toHaveLength(0);

    act(() => {
      tree.update(<DevotionalCard state={makeUnreadState({ progress: 42.9, dayData: makeDayData({ dayNumber: 4, isRead: false }) })} />);
    });

    expect(tree.root.findAllByType(PageMark)).toHaveLength(0);
    expect(tree.root.findByProps({ testID: 'devotional-progress-bar' }).props.accessibilityValue.now).toBe(43);
  });
});

describe('DevotionalCard reveal-ready blur host', () => {
  const originalOS = require('react-native').Platform.OS;

  afterEach(() => {
    Object.defineProperty(require('react-native').Platform, 'OS', {
      configurable: true,
      value: originalOS,
    });
  });

  it('keeps BlurView mounts bounded when reveal-ready layout dimensions change', () => {
    Object.defineProperty(require('react-native').Platform, 'OS', {
      configurable: true,
      value: 'ios',
    });

    const blurStats = require('expo-blur').BlurView.stats as { mounts: number; renders: number };
    blurStats.mounts = 0;
    blurStats.renders = 0;

    const dimensions = jest.spyOn(jest.requireActual('react-native'), 'useWindowDimensions');
    dimensions.mockReturnValue({ width: 390, height: 844, scale: 3, fontScale: 1 });

    const tree = renderInAct(
      <DevotionalCard
        state={makeRevealReadyState()}
        seriesId="series-faith"
      />,
    );

    expect(
      tree.root.findAll((node: any) => node.type === 'Text' && textContent(node).includes('Reveal your devotional')).length,
    ).toBeGreaterThan(0);
    expect(tree.root.findAll((node: any) => typeof node.type === 'string' && node.props?.testID === 'glass-surface-blur')).toHaveLength(1);

    const mountsAfterFirst = blurStats.mounts;
    expect(mountsAfterFirst).toBe(1);
    expect(blurStats.renders).toBeLessThan(5);

    dimensions.mockReturnValue({ width: 844, height: 390, scale: 3, fontScale: 1 });
    act(() => {
      tree.update(
        <DevotionalCard
          state={makeRevealReadyState()}
          seriesId="series-faith"
        />,
      );
    });

    expect(blurStats.mounts).toBe(mountsAfterFirst);
    expect(blurStats.renders).toBeLessThan(8);
    expect(tree.root.findAll((node: any) => typeof node.type === 'string' && node.props?.testID === 'glass-surface-blur')).toHaveLength(1);

    dimensions.mockRestore();
  });
});

function textContent(node: any): string {
  return node.children
    .map((child: any) => (typeof child === 'string' ? child : textContent(child)))
    .join('');
}
