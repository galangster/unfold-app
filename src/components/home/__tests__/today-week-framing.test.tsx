/**
 * Weekly chapters on Today (spec r2 rows 8-16, APP-1). A chaptered series
 * frames the day by its week; a legacy series renders exactly as before (R6).
 */
/* eslint-disable @typescript-eslint/no-require-imports, import/first */
import React from 'react';
import { StyleSheet } from 'react-native';
import { fireEvent, render, type RenderResult } from '@testing-library/react-native';

jest.mock('@/components/FeelingDoor', () => ({ FeelingDoor: () => 'FeelingDoor' }));
jest.mock('react-native-reanimated', () => {
  const { View, Text } = require('react-native');
  const chain: Record<string, unknown> = {};
  chain.duration = () => chain;
  chain.delay = () => chain;
  chain.easing = () => chain;
  return {
    __esModule: true,
    default: { View, Text, createAnimatedComponent: (component: unknown) => component },
    Extrapolation: { CLAMP: 'clamp' },
    FadeIn: chain,
    FadeOut: chain,
    interpolate: (_value: number, _input: number[], output: number[]) => output[output.length - 1],
    interpolateColor: (_value: number, _input: number[], output: string[]) => output[output.length - 1],
    runOnJS: (fn: (...args: unknown[]) => unknown) => fn,
    useAnimatedProps: (factory: () => unknown) => factory(),
    useAnimatedStyle: (factory: () => unknown) => factory(),
    useReducedMotion: () => true,
    useSharedValue: (value: unknown) => require('react').useRef({ value }).current,
    withDelay: (_delay: unknown, value: unknown) => value,
    withRepeat: (value: unknown) => value,
    cancelAnimation: jest.fn(),
    withTiming: (value: unknown) => value,
    Easing: { cubic: jest.fn(), bezier: jest.fn(), out: jest.fn(), in: jest.fn(), inOut: jest.fn() },
  };
});
jest.mock('react-native-svg', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  const Stub = (props: { children?: React.ReactNode }) => ReactLib.createElement(View, null, props.children);
  return { __esModule: true, default: Stub, Path: Stub };
});
jest.mock('expo-blur', () => ({ BlurView: () => null }));
jest.mock('phosphor-react-native', () => ({ CheckIcon: () => null, PlusIcon: () => null }));
jest.mock('expo-router', () => ({
  useFocusEffect: (callback: () => void | (() => void)) => {
    require('react').useEffect(callback, []);
  },
}));
jest.mock('@/components/journal/CrisisHelp', () => ({ CrisisHelp: 'CrisisHelp' }));
jest.mock('../RecommendedSeriesCard', () => ({ RecommendedSeriesCard: () => null }));
jest.mock('@/components/ui', () => ({ alpha: (color: string, opacity: number) => `${color}:${opacity}` }));
jest.mock('@/lib/theme', () => ({
  useTheme: () => ({
    isDark: true,
    colors: {
      background: '#0a0a0a', backgroundElevated: '#181614', text: '#f5f0e8', textMuted: '#b9ad9e',
      textSubtle: '#8c8176', inputBackground: '#111111', border: '#2c2823', accent: '#c8a55c',
    },
  }),
}));
jest.mock('@/hooks/useSideRail', () => ({ useSideRail: () => null }));
jest.mock('@/hooks/useAppForegrounded', () => ({ useAppForegrounded: () => true }));
jest.mock('@/hooks/useAccessibility', () => ({
  useAccessibleAnimation: () => ({ reducedMotion: true, entering: (a: unknown) => a, exiting: (a: unknown) => a }),
}));
jest.mock('@/lib/store', () => ({
  useUnfoldStore: (selector: (state: { journalEntries: never[]; getJournalEntry: () => undefined }) => unknown) =>
    selector({ journalEntries: [], getJournalEntry: () => undefined }),
}));

const mockLand = jest.fn();
jest.mock('@/components/light/DaySky', () => ({ DaySky: ({ children }: { children?: React.ReactNode }) => children ?? null }));
jest.mock('@/components/light/DayLand', () => ({ DayLand: (props: object) => { mockLand(props); return null; } }));

import { DevotionalCard } from '../DevotionalCard';
import { landFor } from '@/lib/day-lands';
import { computeDevotionalState, type ComputeInput, type DevotionalCardState } from '../compute-devotional-state';
import type { Devotional, DevotionalDay } from '@/lib/store';
import { readSeriesWeeks } from '@/lib/series-weeks';
import { makeChapteredArc } from '@/lib/__tests__/fixtures/chaptered-arc';

const noop = () => {};
const SERIES = 'Synthetic Series';
const WEEKS = readSeriesWeeks(makeChapteredArc(['planned', 'planned', 'outline', 'outline']))!;

function day(dayNumber: number, overrides: Partial<DevotionalDay> = {}): DevotionalDay {
  return {
    dayNumber,
    title: `Synthetic Day ${dayNumber}`,
    scriptureReference: 'Psalm 1:1',
    scriptureText: 'Synthetic scripture.',
    bodyText: 'Synthetic body.',
    quotableLine: 'A synthetic line.',
    isRead: false,
    isRevealed: true,
    ...overrides,
  };
}

const common = { seriesTitle: SERIES, progress: 32, daysCompleted: 9, totalDays: 28, onContinue: noop, onCreateNew: noop };

function unread(weeks: typeof WEEKS | null = WEEKS): DevotionalCardState {
  return { type: 'unread', dayData: day(10), dayLabel: 'Today', ...common, ...(weeks ? { weeks } : {}) };
}

function completeToday(weeks: typeof WEEKS | null = WEEKS): DevotionalCardState {
  return {
    type: 'complete-today', dayData: day(10, { isRead: true }), dayLabel: 'Today', ...common,
    onReflect: noop, reflectionStatus: 'complete', freeWriteDraft: '', onSaveFreeWrite: noop,
    ...(weeks ? { weeks } : {}),
  };
}

function tomorrowLocked(weeks: typeof WEEKS | null = WEEKS): DevotionalCardState {
  return {
    type: 'tomorrow-locked', devotionalId: 'dev-synthetic', dayData: day(8), dayLabel: 'Tomorrow', ...common,
    daysCompleted: 7, tomorrowTeaser: null, completedDayData: day(7, { isRead: true }),
    onReflect: noop, onSaveFreeWrite: noop, ...(weeks ? { weeks } : {}),
  };
}

function revealReady(weeks: typeof WEEKS | null = WEEKS): DevotionalCardState {
  return {
    type: 'reveal-ready', dayData: day(10, { isRevealed: false }), dayLabel: 'Today', seriesTitle: SERIES,
    dayNumber: 10, totalDays: 28, onReveal: noop, ...(weeks ? { weeks } : {}),
  };
}

/** Every rendered string and prop, labels included. */
function allText(screen: RenderResult): string {
  return JSON.stringify(screen.toJSON());
}

describe('Space held for a reading that is not open yet', () => {
  // What each view ends up with, since a later style can undo an earlier one.
  const tallest = (screen: RenderResult) => Math.max(...screen.UNSAFE_root
    .findAll(node => typeof node.type === 'string')
    .map(node => Number(StyleSheet.flatten(node.props.style)?.minHeight ?? 0)));

  it.each([revealReady(), unread()])('fills the page Today shows for $type', state => {
    expect(tallest(render(<DevotionalCard state={state} availableWidth={402} pageHeight={690} />))).toBe(690);
  });

  it.each([revealReady(), unread()])('keeps room for the sky and the words on a short page for $type', state => {
    expect(tallest(render(<DevotionalCard state={state} availableWidth={382} pageHeight={300} />))).toBe(410);
  });
});

describe('The day under the title (rows 8-12)', () => {
  it('frames an unread day by its week', () => {
    const screen = render(<DevotionalCard state={unread()} />);
    expect(screen.getByText('Week 2 · Day 3 of 7')).toBeTruthy();
    expect(screen.queryByText(/Day 10 of 28/)).toBeNull();
  });

  it('frames a reveal-ready day by its week', () => {
    const screen = render(<DevotionalCard state={revealReady()} />);
    expect(screen.getByText('Week 2 · Day 3 of 7')).toBeTruthy();
    expect(screen.getByLabelText(`Reveal day 3. ${SERIES}, Week 2, day 3 of 7`)).toBeTruthy();
  });

  it('offers a day that has been open for a while, and never counts it as missed', () => {
    const screen = render(<DevotionalCard state={Object.assign(unread(null), { dayLabel: 'Overdue' })} />);
    expect(screen.getByText('Day 10 is still here.')).toBeTruthy();
    expect(screen.queryByText(/overdue|missed/i)).toBeNull();
  });

  it('never caps the week line with a line limit (row 16)', () => {
    const screen = render(<DevotionalCard state={revealReady()} />);
    expect(screen.getByText('Week 2 · Day 3 of 7').props.numberOfLines).toBeUndefined();
  });
});

describe('The land under the sky', () => {
  beforeEach(() => mockLand.mockClear());

  it('is the one the last sun came up over, also when a missed day was read last', () => {
    render(<DevotionalCard state={tomorrowLocked(null)} seriesId="dev-synthetic" readDays={[1, 3, 4, 2]} />);
    expect(mockLand).toHaveBeenLastCalledWith(expect.objectContaining({ name: landFor('dev-synthetic', 2), still: true }));
  });

  it('waits in the dark while there is a reading to do', () => {
    render(<DevotionalCard state={unread(null)} seriesId="dev-synthetic" readDays={[1, 2]} />);
    expect(mockLand).not.toHaveBeenCalled();
  });
});

describe('Once the day is read', () => {
  it('keeps the line to carry and names tomorrow', () => {
    const screen = render(<DevotionalCard state={tomorrowLocked()} />);
    expect(screen.getByText('A synthetic line.')).toBeTruthy();
    expect(screen.getByLabelText('Tomorrow. Synthetic Day 8')).toBeTruthy();
  });

  it('keeps the title when the day has no line', () => {
    const state = Object.assign(completeToday(), { dayData: day(10, { isRead: true, quotableLine: '' }) });
    expect(render(<DevotionalCard state={state} />).getByText('Synthetic Day 10.')).toBeTruthy();
  });
});

describe('The sky and VoiceOver (rows 14 and 15)', () => {
  const sky = (state: DevotionalCardState) => render(<DevotionalCard state={state} />).getByTestId('today-sky').props;

  it('says how far the series is, with the week', () => {
    expect(sky(unread()).accessibilityLabel).toBe('9 of 28 days complete. Week 2 of 4.');
    expect(sky(unread(null)).accessibilityLabel).toBe('9 of 28 days complete.');
  });

  it('takes the week from the days read, not from tomorrow (tomorrow-locked)', () => {
    expect(sky(tomorrowLocked()).accessibilityLabel).toBe('7 of 28 days complete. Week 1 of 4.');
  });

  it('reads the button as "Week 2, day 3 of 7"', () => {
    const screen = render(<DevotionalCard state={unread()} />);
    expect(screen.getByLabelText(`Read day 3. ${SERIES}, Week 2, day 3 of 7.`)).toBeTruthy();
  });

  it('never shows reader-facing "chapter" (R3)', () => {
    for (const state of [unread(), completeToday(), tomorrowLocked(), revealReady()]) {
      expect(allText(render(<DevotionalCard state={state} />))).not.toMatch(/chapter/i);
    }
  });

  it('names the day plainly in a series without weeks (R6)', () => {
    const screen = render(<DevotionalCard state={unread(null)} />);
    expect(screen.getByText('Day 10 of 28')).toBeTruthy();
    expect(screen.getByLabelText(`Read day 10. ${SERIES}, day 10 of 28.`)).toBeTruthy();
  });
});

describe('paused series (row 12)', () => {
  it('says which series is paused and keeps its days', () => {
    const screen = render(<DevotionalCard state={{
      type: 'premium-paused', seriesTitle: SERIES, daysCompleted: 9, nextDay: 10, totalDays: 28, onOpenBible: noop, onRenewPremium: noop,
    }} />);
    expect(screen.getByText(`${SERIES} is paused while Premium is inactive.`)).toBeTruthy();
    expect(screen.getByLabelText('9 of 28 days complete.')).toBeTruthy();
  });
});

describe('computeDevotionalState carries the weeks', () => {
  function devotional(arc: Devotional['seriesArc']): Devotional {
    return {
      id: 'dev-synthetic', title: SERIES, totalDays: 28, currentDay: 10, days: [day(10)],
      createdAt: '2026-10-20T00:00:00Z', generationMode: 'progressive', seriesArc: arc,
      userContext: { name: 'Synthetic', aboutMe: '', currentSituation: '', emotionalState: '' },
    };
  }
  const input = (arc: Devotional['seriesArc']): ComputeInput => ({
    currentDevotional: devotional(arc), currentDayData: day(10), hasReadToday: false, dayLabel: 'Today',
    isJourneyComplete: false, isPreparing: false, premiumPolicy: 'granted', daysCompleted: 9, totalDays: 28,
    progress: 32, tomorrowTeaser: null, onContinue: noop, onCreateNew: noop, onOpenBible: noop,
    onRenewPremium: noop, onReveal: noop, 
  });

  it('attaches the weeks for a chaptered arc and leaves a legacy state as it was', () => {
    const chaptered = computeDevotionalState(input(makeChapteredArc()));
    expect(chaptered.type).toBe('unread');
    expect(chaptered.type === 'unread' && chaptered.weeks?.weeks).toHaveLength(4);
    const { planning: _planning, ...legacyArc } = makeChapteredArc();
    void _planning;
    const legacy = computeDevotionalState(input(legacyArc));
    expect('weeks' in legacy).toBe(false);
  });
});

describe('The day a reader comes back', () => {
  const back = (away: 'days' | 'weeks' | 'months') => ({ away, onLookBack: jest.fn(), onBeginNew: jest.fn() });
  const read = [1, 2, 3, 4, 5, 6, 7, 8, 9];
  const show = (state: DevotionalCardState, given: ReturnType<typeof back> | null, readDays: number[] = read) =>
    render(<DevotionalCard state={state} readDays={readDays} totalDays={28} back={given} availableWidth={393} />);

  it.each([unread(null), revealReady(null)])('says the day is where they left it for $type', state => {
    expect(show(state, back('days')).getByText('Day 10, right where you left it.')).toBeTruthy();
    expect(show(state, null).queryByText(/right where you left it/)).toBeNull();
  });

  it('never says a first day was left', () => {
    const first = Object.assign(unread(null), { dayData: day(1), daysCompleted: 0 });
    expect(show(first, back('weeks'), []).queryByText(/right where you left it/)).toBeNull();
    expect(show(first, back('weeks'), []).queryByText(/Look back/)).toBeNull();
  });

  it.each([unread(null), revealReady(null)])('offers the last day after weeks, and something new after months, for $type', state => {
    const few = show(state, back('days'));
    expect([few.queryByText(/Look back/), few.queryByText('Begin something new')]).toEqual([null, null]);
    const weeks = back('weeks');
    fireEvent.press(show(state, weeks).getByText('Look back at day 9'));
    expect(weeks.onLookBack).toHaveBeenCalledWith(9);
    const months = back('months');
    const screen = show(state, months);
    expect(screen.getByText('Look back at day 9')).toBeTruthy();
    fireEvent.press(screen.getByText('Begin something new'));
    expect(months.onBeginNew).toHaveBeenCalledTimes(1);
  });

  it('says nothing about it once the day is read', () => {
    const screen = show(completeToday(null), back('months'));
    expect(screen.queryByText(/right where you left it|Look back|Begin something new/)).toBeNull();
  });
});
