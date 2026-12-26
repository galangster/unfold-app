/** The end of a day, when the series' sky is known: the words around the star, and the ways on. */
import React from 'react';
import { AccessibilityInfo, Dimensions } from 'react-native';
import { act, fireEvent, render } from '@testing-library/react-native';
import { CompletionCelebration } from '../CompletionCelebration';
import { Daybreak } from '@/constants/light';
import { LANDS, answersTouch, landFor } from '@/lib/day-lands';
import type { Rippling } from '@/components/light/useRipples';
import { skyFigureFor } from '@/lib/sky-figures';

const mockScene = jest.fn();
jest.mock('@/components/light/DayFinish', () => ({ DayFinish: (props: object) => { mockScene(props); return null; } }));
const mockSound = jest.fn();
jest.mock('@/hooks/useFinishSound', () => ({ useFinishSound: (...args: unknown[]) => mockSound(...args) }));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ isDark: true, colors: { background: '#0a0a0a', text: '#fff', textMuted: '#999', accent: '#c8a55c' } }) }));
let mockReduced = false;
let mockInsets = { top: 50, bottom: 30, left: 0, right: 0 };
let mockScreenReader = false;
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ reducedMotion: mockReduced }) }));
jest.mock('@/hooks/useScreenReaderEnabled', () => ({ useScreenReaderEnabled: () => mockScreenReader }));
jest.mock('@/hooks/useSideRail', () => ({ useTabBarContentHeight: () => 56 }));
jest.mock('@/components/ui/Button', () => ({
  Button: ({ label, onPress }: { label: string; onPress: () => void }) => {
    const { Text } = require('react-native');
    return <Text accessibilityRole="button" onPress={onPress}>{label}</Text>;
  },
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => mockInsets }));
jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: { View: require('react-native').View },
  useSharedValue: (value: number) => require('react').useRef({ value }).current,
  useAnimatedStyle: () => ({}),
  interpolate: () => 1,
  ReduceMotion: { Never: 'never' },
  withTiming: (value: number) => value,
  Easing: { bezier: () => (value: number) => value, out: (value: unknown) => value, in: (value: unknown) => value, inOut: (value: unknown) => value, cubic: 'cubic' },
}));

const primary = jest.fn();
const secondary = jest.fn();
const nextStep = { primaryLabel: 'Return to Today', onPrimary: primary, secondaryLabel: 'More from this day', onSecondary: secondary };
const sky = { seriesId: 'synthetic', day: 2, kept: [true, true, false], streak: 4, ahead: { label: 'Tomorrow', title: 'The faithful close.' } };
const finish = (over: object = {}) => (
  <CompletionCelebration visible type="day" title="Day 2 is finished." message="Go slowly." sky={sky} nextStep={nextStep} onDismiss={jest.fn()} {...over} />
);
const day = (over: object = {}) => render(finish(over));
/** Until the buttons can be seen they can't be pressed. */
const arrive = () => act(() => { jest.advanceTimersByTime(Daybreak.over); });
const scene = () => mockScene.mock.lastCall![0];

beforeEach(() => { mockInsets = { top: 50, bottom: 30, left: 0, right: 0 }; mockReduced = false; mockScreenReader = false; jest.useFakeTimers(); jest.clearAllMocks(); });
afterEach(() => jest.useRealTimers());

it('gives the line to carry, says what was finished, and names tomorrow', () => {
  const screen = day();
  expect(screen.getByText('Go slowly.')).toBeTruthy();
  expect(screen.getByText('Day 2 is finished. 4 days in a row.')).toBeTruthy();
  expect(screen.getByText('Tomorrow')).toBeTruthy();
  expect(screen.getByText('The faithful close.')).toBeTruthy();
  expect(scene()).toMatchObject({ day: 1, last: false, kept: [true, true, false], hurried: false, land: landFor('synthetic', 2) });
});

it('leads with the finished day when there is no line, and says it once', () => {
  const screen = day({ message: '', sky: { ...sky, streak: 1, ahead: null } });
  expect(screen.getAllByText(/Day 2 is finished/)).toHaveLength(1);
  expect(screen.queryByText('Tomorrow')).toBeNull();
  expect(screen.queryByText(/in a row/)).toBeNull();
});

it('stands over the words beside a rail, and still reaches both edges', () => {
  mockInsets = { top: 30, bottom: 0, left: 0, right: 84 };
  day();
  const { frame, column } = scene();
  const { width } = Dimensions.get('window');
  expect(column).toBe(width - 84);
  expect(frame.x + frame.width / 2).toBe(column / 2);
  expect(frame.x).toBeLessThanOrEqual(0);
  expect(frame.x + frame.width).toBe(width);
});

it('goes to the end of the scene at a tap', () => {
  const screen = day();
  fireEvent.press(screen.getByTestId('finish-page'));
  expect(scene().hurried).toBe(true);
  expect(primary).not.toHaveBeenCalled();
});

it('tells what the stars drew once a series is finished', () => {
  const figure = skyFigureFor('synthetic');
  const screen = day({ type: 'series', title: 'You finished the whole series.', sky: { ...sky, day: 3, kept: [true, true, true], ahead: null } });
  expect(screen.getByText('You finished the whole series.')).toBeTruthy();
  expect(screen.getByText(`${figure.name}.`)).toBeTruthy();
  expect(screen.getByText(figure.reference)).toBeTruthy();
  expect(scene()).toMatchObject({ day: 2, last: true });
});

it('settles when the star is in its place', () => {
  day();
  act(() => { jest.advanceTimersByTime(Daybreak.words); });
  expect(scene().settled).toBe(false);
  act(() => { jest.advanceTimersByTime(Daybreak.lands - Daybreak.words); });
  expect(scene().settled).toBe(true);
});

it('leaves by a button that can be seen, and only once', () => {
  const screen = day();
  fireEvent.press(screen.getByText('Return to Today'));
  expect(primary).not.toHaveBeenCalled();
  arrive();
  fireEvent.press(screen.getByText('Return to Today'));
  fireEvent.press(screen.getByText('More from this day'));
  expect(primary).toHaveBeenCalledTimes(1);
  expect(secondary).not.toHaveBeenCalled();
});

it('keeps the finished week and what the next one brings', () => {
  const screen = day({
    week: { title: 'Week 1 complete', line: '1 of 4 weeks · 7 of 28 days', spokenLine: '1 of 4 weeks, 7 of 28 days' },
    nextStep: { ...nextStep, title: 'Week 2 · Synthetic Week Two begins tomorrow' },
  });
  expect(screen.getByText('Week 1 complete')).toBeTruthy();
  expect(screen.getByLabelText('1 of 4 weeks, 7 of 28 days')).toBeTruthy();
  expect(screen.getByText('Week 2 · Synthetic Week Two begins tomorrow')).toBeTruthy();
  expect(screen.queryByText('Tomorrow')).toBeNull();
});

it('does not name a picture that still has a day missing', () => {
  const screen = day({ type: 'series', title: 'You finished the whole series.', sky: { ...sky, day: 3, kept: [true, false, true], ahead: null } });
  expect(screen.queryByText('Your days drew')).toBeNull();
  expect(scene().last).toBe(false);
});

it('opens on the end of the scene for VoiceOver, and starts it on the headline', () => {
  mockScreenReader = true;
  const focus = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent').mockImplementation(() => {});
  const screen = day();
  expect(scene().hurried).toBe(true);
  expect(focus).not.toHaveBeenCalled();
  arrive();
  arrive();
  expect(focus).toHaveBeenCalledWith(expect.anything(), 'focus');
  expect(screen.getByLabelText('Go slowly.').props.accessibilityRole).toBe('header');
  expect(screen.UNSAFE_root.findAll((node) => node.props.accessibilityViewIsModal === true).length).toBeGreaterThan(0);
  focus.mockRestore();
});

it('is over from the start under Reduce Motion', () => {
  mockReduced = true;
  const screen = day();
  expect(scene().settled).toBe(true);
  fireEvent.press(screen.getByText('Return to Today'));
  expect(primary).toHaveBeenCalledTimes(1);
});

it('can be left at once when Reduce Motion is turned on, and does not play again when it is turned off', () => {
  const screen = day();
  expect(scene().hurried).toBe(false);
  mockReduced = true;
  screen.rerender(finish());
  expect(scene()).toMatchObject({ hurried: true, settled: true });
  fireEvent.press(screen.getByText('Return to Today'));
  expect(primary).toHaveBeenCalledTimes(1);
  mockReduced = false;
  screen.rerender(finish());
  expect(scene()).toMatchObject({ hurried: true, settled: true });
});

it('has nothing left to skip once it is over', () => {
  const screen = day();
  arrive();
  fireEvent.press(screen.getByTestId('finish-page'));
  expect(scene().hurried).toBe(false);
});

it('takes a tap where the buttons will be as a tap on the page', () => {
  const screen = day();
  fireEvent.press(screen.getByTestId('finish-actions'));
  expect(scene().hurried).toBe(true);
});

it('does not play again when the screen reader is turned off', () => {
  mockScreenReader = true;
  const screen = day();
  arrive();
  mockScreenReader = false;
  screen.rerender(finish());
  expect(scene().hurried).toBe(true);
});

it('does not play again when a missing day syncs in', () => {
  const missing = { type: 'series' as const, sky: { ...sky, day: 3, kept: [true, false, true], ahead: null } };
  const screen = day(missing);
  screen.rerender(finish({ ...missing, sky: { ...missing.sky, kept: [true, true, true] } }));
  expect(scene().last).toBe(false);
});

it('does not play when Reduce Motion is turned off under it', () => {
  mockReduced = true;
  const screen = day();
  mockReduced = false;
  screen.rerender(finish());
  expect(scene()).toMatchObject({ hurried: true, settled: true });
});

describe('a finger on the land', () => {
  const place = (over: object) => ({ nativeEvent: { locationX: 100, locationY: 200, ...over } });
  // The first day of the synthetic series whose land answers.
  const answering = Array.from({ length: LANDS.length }, (_, i) => i + 1).find((n) => answersTouch(landFor('synthetic', n)))!;
  const resting = Array.from({ length: LANDS.length }, (_, i) => i + 1).find((n) => !answersTouch(landFor('synthetic', n)))!;
  const on = (n: number) => day({ sky: { ...sky, day: n, kept: Array.from({ length: 30 }, () => true) } });

  it('is only listened to once the scene is over, and never skips, closes or presses anything', () => {
    const screen = on(answering);
    expect(screen.queryByTestId('finish-touch')).toBeNull();
    arrive();
    const land = screen.getByTestId('finish-touch');
    expect(scene().touches.map((touch: Rippling) => touch.gone.value)).toEqual([1, 1, 1, 1]);
    act(() => { land.props.onTouchStart(place({})); });
    expect(scene().touches[0]).toMatchObject({ x: { value: 100 }, y: { value: 200 } });
    expect(scene().hurried).toBe(false);
    expect(primary).not.toHaveBeenCalled();
    // It only listens, so the page under it still scrolls.
    expect(land.props.onStartShouldSetResponder).toBeUndefined();
    expect(land.props.onMoveShouldSetResponder).toBeUndefined();
  });

  it('does nothing on a land that does not answer', () => {
    const screen = on(resting);
    arrive();
    expect(screen.queryByTestId('finish-touch')).toBeNull();
  });
});

it('plays the sound of its own land, and tells it when the reader taps to the end', () => {
  const screen = day();
  expect(mockSound).toHaveBeenLastCalledWith(landFor('synthetic', 2), false);
  fireEvent.press(screen.getByTestId('finish-page'));
  expect(mockSound).toHaveBeenLastCalledWith(landFor('synthetic', 2), true);
});
