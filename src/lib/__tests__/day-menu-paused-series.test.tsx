import React from 'react';
import { Dimensions, ScrollView, StyleSheet } from 'react-native';
import { fireEvent, render } from '@testing-library/react-native';
import { dayY, planDayRoad, roadX } from '../day-road';
import { canonicalGeneratedDayId } from '../devotional-canonical-days';
import type { Devotional, DevotionalDay } from '../store';
import { DayMenuScreen } from '@/app/(tabs)/(today)/day-menu';

let mockDevotionals: Devotional[] = [];
let mockCurrentDevotionalId: string | null = null;
const mockBack = jest.fn();
const mockNow = new Date(2026, 8, 27, 12, 0, 0);

jest.mock('expo-router', () => ({
  useRouter: () => ({ dismissTo: jest.fn(), canDismiss: () => true, dismiss: mockBack }),
  useLocalSearchParams: () => ({ devotionalId: 'series-1', currentDay: '1' }),
}));
jest.mock('@/lib/store', () => ({
  useUnfoldStore: (selector: (state: unknown) => unknown) =>
    selector({ devotionals: mockDevotionals, currentDevotionalId: mockCurrentDevotionalId }),
}));
jest.mock('@/lib/theme', () => ({
  useTheme: () => ({ colors: jest.requireActual('@/constants/colors').Colors, isDark: false }),
}));
jest.mock('@/hooks/useCalendarNow', () => ({ useCalendarNow: () => mockNow }));
jest.mock('@/hooks/useAdaptiveLayout', () => ({ useAdaptiveLayout: () => ({ sheetMaxWidth: 560 }) }));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(),
  notificationAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: 'light' },
  NotificationFeedbackType: { Warning: 'warning' },
}));
jest.mock('react-native-reanimated', () => {
  const { Text, View } = jest.requireActual('react-native');
  return {
    __esModule: true,
    default: { Text, View },
    Easing: { bezier: () => (value: number) => value, out: jest.fn(), in: jest.fn(), inOut: jest.fn(), cubic: jest.fn() },
    useReducedMotion: () => true,
    useSharedValue: (value: number) => ({ value }),
    useAnimatedStyle: (style: () => unknown) => style(),
    withTiming: (value: number) => value,
    withSequence: (...values: number[]) => values[values.length - 1],
  };
});

const pausedIso = new Date(2026, 8, 12, 9, 0, 0).toISOString();

function day(dayNumber: number, overrides: Partial<DevotionalDay> = {}): DevotionalDay {
  return {
    id: canonicalGeneratedDayId('series-1', dayNumber),
    devotionalId: 'series-1',
    dayNumber,
    title: `Day ${dayNumber} title`,
    scriptureReference: 'Psalm 46:10',
    scriptureText: 'Scripture',
    bodyText: 'Body',
    quotableLine: 'Be still.',
    isRead: false,
    reflectionQuestions: [],
    ...overrides,
  };
}

// Day 1 was read before the series stopped. Days 2 to 4 have no content.
const series = {
  id: 'series-1',
  title: 'Ordinary Hours',
  totalDays: 4,
  currentDay: 2,
  createdAt: pausedIso,
  updatedAt: pausedIso,
  generationMode: 'progressive',
  seriesStartDate: pausedIso,
  userContext: { name: '', aboutMe: '', currentSituation: '', emotionalState: '' },
  days: [day(1, { isRead: true, readAt: pausedIso })],
} as Devotional;

beforeEach(() => {
  jest.useFakeTimers({ now: mockNow });
  mockDevotionals = [series];
});

afterEach(() => {
  jest.useRealTimers();
});

it('keeps the next day of the current series in preparation', () => {
  mockCurrentDevotionalId = 'series-1';
  const view = render(<DayMenuScreen />);

  expect(view.getByText('Being prepared…')).toBeTruthy();
  // Day 2 keeps its own row; days 3 and 4 share one.
  expect(view.getAllByText('Unlocks as you continue your reading')).toHaveLength(2);
  expect(view.getByText('Days 3 to 4')).toBeTruthy();
});

it('puts the unwritten days at the end of the series in one row', () => {
  mockCurrentDevotionalId = 'series-1';
  mockDevotionals = [{ ...series, totalDays: 28, seriesStartDate: mockNow.toISOString() } as Devotional];
  const view = render(<DayMenuScreen />);

  expect(view.queryByText('Coming soon')).toBeNull();
  expect(view.getByLabelText(/^Days \d+ to 28\. Unlocks as you continue your reading$/)).toBeTruthy();
});

it('marks the missing days of a paused series not prepared, with no unlock promise', () => {
  mockCurrentDevotionalId = 'series-2';
  const view = render(<DayMenuScreen />);

  expect(view.queryByText('Being prepared…')).toBeNull();
  expect(view.queryByText('Coming soon')).toBeNull();
  expect(view.getAllByText('Not prepared')).toHaveLength(3);
  expect(view.queryByText('Unlocks as you continue your reading')).toBeNull();
  expect(view.getByText('Day 1 title')).toBeTruthy();
});

it('closes from its own button, without picking a day', () => {
  mockCurrentDevotionalId = 'series-1';
  const view = render(<DayMenuScreen />);
  fireEvent.press(view.getByLabelText('Close day list'));
  expect(mockBack).toHaveBeenCalledTimes(1);
});

it('says each day in one breath: its number, title, whether it is read, and when it opens', () => {
  mockCurrentDevotionalId = 'series-1';
  const view = render(<DayMenuScreen />);
  expect(view.getByRole('button', { name: 'Day 1, Day 1 title, read, you are here' })).toBeTruthy();
  expect(view.getByRole('button', { name: 'Day 2, Being prepared…, Unlocks as you continue your reading' })).toBeTruthy();
});

it('stands every title beside its own light, from the last day down', () => {
  mockCurrentDevotionalId = 'series-2';
  const view = render(<DayMenuScreen />);
  const road = StyleSheet.flatten(view.getByTestId('day-road-days').props.style);
  const rows = view.getAllByRole('button', { name: /^Day \d/ });
  expect(rows.map((row) => Number(row.props.accessibilityLabel.match(/\d+/)[0]))).toEqual([4, 3, 2, 1]);
  // Four rows, no stretch for unwritten days: the same plan the road is drawn from.
  const plan = planDayRoad({ days: 4, unwritten: 0, room: road.height, scale: Math.min(Dimensions.get('window').fontScale, 1.8) });
  let top = road.paddingTop;
  rows.forEach((row, index) => {
    const style = StyleSheet.flatten(row.props.style);
    const day = 4 - index;
    expect(top + style.height / 2).toBe(dayY(plan, day));
    // The words follow the road at one distance.
    expect(style.paddingLeft - roadX((day - 1) * plan.row)).toBeCloseTo(38);
    top += style.height;
  });
});

it('goes to the day being read until a finger scrolls, and never pulls the page back after that', () => {
  const scrollTo = jest.spyOn(ScrollView.prototype as unknown as { scrollTo: () => void }, 'scrollTo').mockImplementation(() => {});
  const grow = (totalDays: number) => { mockDevotionals = [{ ...series, totalDays, days: [...series.days, day(2), day(3)] } as Devotional]; };
  mockCurrentDevotionalId = 'series-1';
  const view = render(<DayMenuScreen />);
  const firstOffset = view.getByTestId('day-road').props.contentOffset;
  scrollTo.mockClear();
  grow(30);
  view.rerender(<DayMenuScreen />);
  expect(scrollTo).toHaveBeenCalled();
  scrollTo.mockClear();
  fireEvent(view.getByTestId('day-road'), 'scrollBeginDrag');
  grow(60);
  view.rerender(<DayMenuScreen />);
  expect(scrollTo).not.toHaveBeenCalled();
  expect(view.getByTestId('day-road').props.contentOffset).toBe(firstOffset);
  scrollTo.mockRestore();
});
