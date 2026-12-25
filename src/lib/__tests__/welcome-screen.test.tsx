import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Image as ExpoImage } from 'expo-image';
import { ACCENT_THEMES } from '@/lib/store';
import { createThemedColors, DarkColors, LightColors } from '@/constants/colors';
import { accentFillInk, contrastRatio, MIN_TEXT_CONTRAST } from '@/constants/contrast';
import WelcomeScreen from '../../app/index';

const mockRouter = { replace: jest.fn() };
const mockDraft = jest.fn();
const mockDevice = jest.fn(() => 'synthetic');
const mockReport = jest.fn();
const mockHaptic = jest.fn();
const mockTiming = jest.fn((target: number) => target);
const mockCancel = jest.fn();
let mockCompleted = false;
let mockPending = false;
let mockHydrated = true;
let mockSettle: () => void;
let mockHydration: Promise<void>;
let mockReduced = false;
let mockSegments: string[] = [];
let mockColors = DarkColors;
let mockIsDark = true;
let mockFontScale = 1;

const mockCarryOn = jest.fn(async () => {});
let mockReturning: unknown = null;
jest.mock('@/hooks/useReturningReader', () => ({ useReturningReader: () => mockReturning }));
jest.mock('expo-router', () => ({ useRouter: () => mockRouter, useSegments: () => mockSegments }));
jest.mock('expo-haptics', () => ({
  impactAsync: () => mockHaptic(), ImpactFeedbackStyle: { Light: 'light' },
}));
jest.mock('expo-image', () => ({ Image: 'ExpoImage' }));
jest.mock('@/lib/bug-logger', () => ({ logBugEvent: jest.fn(), logBugError: jest.fn() }));
jest.mock('@/lib/store', () => ({
  ACCENT_THEMES: jest.requireActual('@/lib/store').ACCENT_THEMES,
  useUnfoldStore: (select: (state: unknown) => unknown) =>
    select({ user: mockCompleted ? { hasCompletedOnboarding: true } : null }),
}));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ colors: mockColors, isDark: mockIsDark }) }));
jest.mock('@/lib/onboarding-draft-store', () => ({ getOnboardingDraft: () => mockDraft() }));
jest.mock('@/lib/onboarding-telemetry', () => ({
  reportAbandonedOnboarding: (...args: unknown[]) => mockReport(...args),
}));
jest.mock('@/lib/mmkv-storage', () => ({ getDeviceId: () => mockDevice() }));
jest.mock('@/lib/push-notifications', () => ({
  hasPendingNotificationNavigation: () => mockPending,
  hasSettledInitialNotificationHydration: () => mockHydrated,
  get initialNotificationHydration() { return mockHydration; },
}));
jest.mock('@/lib/logger', () => ({ logger: { log: jest.fn() } }));
const mockCover = jest.fn();
jest.mock('@/components/bookshelf/SeriesBookCover', () => ({ SeriesBookCover: (props: object) => { mockCover(props); return null; } }));
jest.mock('@/components/light/LightPool', () => ({ LightPool: () => null }));
jest.mock('@/lib/arrive', () => ({ Arrive: { tell: () => undefined, linger: () => undefined } }));
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ reducedMotion: mockReduced }) }));
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 390, height: 844, scale: 3, fontScale: mockFontScale }),
}));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: jest.requireActual('react-native').View,
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('react-native-reanimated', () => {
  const { Text, View, Easing } = jest.requireActual('react-native');
  const { useRef } = jest.requireActual('react');
  return {
    __esModule: true,
    default: { Text, View }, Easing,
    useSharedValue: (value: number) => useRef({ value }).current,
    // Sample the first render, before effects can set animation endpoints.
    useAnimatedStyle: (read: () => unknown) => read(),
    withTiming: (target: number) => mockTiming(target),
    cancelAnimation: (value: unknown) => mockCancel(value),
    interpolateColor: (index: number, _: unknown, values: string[]) => values[index],
  };
});

const label = "Begin";
const tagline = 'The world’s most personal Bible experience';

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  mockDraft.mockReturnValue(null);
  mockReturning = null;
  mockCompleted = false;
  mockPending = false;
  mockHydrated = true;
  mockHydration = new Promise((resolve) => { mockSettle = resolve; });
  mockReduced = false;
  mockSegments = [];
  mockColors = DarkColors;
  mockIsDark = true;
  mockFontScale = 1;
});
afterEach(() => { jest.useRealTimers(); });

it('shows one named action and coherent text before any timer can run', () => {
  render(<WelcomeScreen />);
  const start = screen.getByRole('button', { name: label });
  expect(start).toBeVisible();
  expect(screen.getAllByRole('button')).toHaveLength(1);
  expect(screen.getByRole('header', { name: 'Unfold' })).toBeVisible();
  expect(screen.getByLabelText(tagline)).toBeVisible();
  expect(screen.queryByText('U')).toBeNull();
  expect(screen.queryByText('personal')).toBeNull();
  expect(mockRouter.replace).not.toHaveBeenCalled();
  fireEvent.press(start);
  expect(mockHaptic).toHaveBeenCalledTimes(1);
  expect(mockRouter.replace).toHaveBeenCalledTimes(1);
  expect(mockRouter.replace).toHaveBeenCalledWith('/onboarding');
});

it('tints the decorative mark in light mode and restores the original white asset in dark mode', () => {
  const { rerender } = render(<WelcomeScreen />);
  const mark = () => screen.UNSAFE_getByType(ExpoImage);
  expect(mark().props.tintColor).toBeFalsy();

  mockIsDark = false;
  mockColors = LightColors;
  rerender(<WelcomeScreen />);
  expect(mark().props).toMatchObject({ accessible: false, contentFit: 'contain', tintColor: LightColors.text });
  expect(mark()).toHaveStyle({ width: 56, height: 56 });
  expect(contrastRatio(LightColors.text, LightColors.background)).toBeGreaterThanOrEqual(3);

  mockIsDark = true;
  mockColors = DarkColors;
  rerender(<WelcomeScreen />);
  expect(mark().props.tintColor).toBeFalsy();
});

it.each(['dark', 'light'] as const)('keeps every %s accent legible on the actual Welcome button', (mode) => {
  const { rerender } = render(<WelcomeScreen />);
  mockIsDark = mode === 'dark';
  for (const accent of ACCENT_THEMES) {
    mockColors = createThemedColors(mockIsDark ? DarkColors : LightColors, accent[mode]);
    rerender(<WelcomeScreen />);
    expect(screen.getByRole('button', { name: label })).toHaveStyle({ backgroundColor: accent[mode] });
    const ink = accentFillInk(mockColors.accent, mockColors.contrastText ?? mockColors.background);
    expect(screen.getByText(label)).toHaveStyle({ color: ink });
    expect(contrastRatio(ink, accent[mode])).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
  }
});

it('remeasures text as Dynamic Type grows and shrinks without remounting the button or replaying the tint', () => {
  const { rerender } = render(<WelcomeScreen />);
  const start = screen.getByRole('button', { name: label });
  const getWordmark = () => screen.getByRole('header', { name: 'Unfold' });
  const originalWordmark = getWordmark();
  const originalLabel = screen.getByText(label);
  const originalTagline = screen.getByLabelText(tagline);

  mockFontScale = 2;
  rerender(<WelcomeScreen />);
  expect(screen.getByRole('button', { name: label })).toBe(start);
  expect(screen.getByText(label)).not.toBe(originalLabel);
  expect(screen.getByLabelText(tagline)).not.toBe(originalTagline);
  const largeWordmark = getWordmark();
  expect(largeWordmark).not.toBe(originalWordmark);

  mockFontScale = 1;
  rerender(<WelcomeScreen />);
  expect(getWordmark()).not.toBe(largeWordmark);
  expect(screen.getByRole('button', { name: label })).toBe(start);
  expect(mockTiming).toHaveBeenCalledTimes(1);
  expect(mockDraft).toHaveBeenCalledTimes(1);
  fireEvent.press(start);
  expect(mockRouter.replace).toHaveBeenCalledWith('/onboarding');
});

it('starts in the final state with Reduce Motion on', () => {
  mockReduced = true;
  render(<WelcomeScreen />);
  expect(mockTiming).not.toHaveBeenCalled();
  expect(screen.getByText('Unfold')).toHaveStyle({ color: mockColors.accent });
  expect(screen.getByText(label)).toBeVisible();
});

it('cancels the tint on a live Reduce Motion change without hiding the action', () => {
  const { rerender } = render(<WelcomeScreen />);
  expect(mockTiming).toHaveBeenCalledTimes(1);
  mockReduced = true;
  rerender(<WelcomeScreen />);
  expect(mockCancel).toHaveBeenCalled();
  expect(screen.getByText('Unfold')).toHaveStyle({ color: mockColors.accent });
  expect(screen.getByText(label)).toBeVisible();
});

it('restores a draft without ever presenting the first-run action', () => {
  mockDraft.mockReturnValue({ stepId: 'name', savedAt: Date.now() - 5000 });
  render(<WelcomeScreen />);
  expect(mockDraft).toHaveBeenCalledTimes(1);
  expect(mockReport).toHaveBeenCalledWith('name', 5000);
  expect(mockRouter.replace).toHaveBeenCalledWith('/onboarding');
  expect(screen.queryByRole('button')).toBeNull();
  expect(mockTiming).not.toHaveBeenCalled();
});

it('keeps the completed-user anchor quiet until notification hydration settles, then goes on at once', async () => {
  mockCompleted = true;
  mockHydrated = false;
  render(<WelcomeScreen />);
  expect(mockDevice).not.toHaveBeenCalled();
  expect(mockDraft).not.toHaveBeenCalled();
  expect(screen.queryByRole('button')).toBeNull();
  expect(mockRouter.replace).not.toHaveBeenCalled();
  mockHydrated = true;
  await act(async () => mockSettle());
  expect(mockRouter.replace).toHaveBeenCalledTimes(1);
  expect(mockRouter.replace).toHaveBeenCalledWith('/(tabs)/(today)');
});

it('opens Today when the notification check never answers', () => {
  mockCompleted = true;
  mockHydrated = false;
  render(<WelcomeScreen />);
  act(() => jest.advanceTimersByTime(3900));
  expect(mockRouter.replace).not.toHaveBeenCalled();
  act(() => jest.advanceTimersByTime(200));
  expect(mockRouter.replace).toHaveBeenCalledWith('/(tabs)/(today)');
});

it('never replaces a cold deep link or pending notification with Today', () => {
  mockCompleted = true;
  mockSegments = ['(tabs)', '(ask)'];
  const { rerender } = render(<WelcomeScreen />);
  expect(mockRouter.replace).not.toHaveBeenCalled();
  mockSegments = [];
  mockPending = true;
  rerender(<WelcomeScreen />);
  act(() => jest.advanceTimersByTime(5000));
  expect(mockRouter.replace).not.toHaveBeenCalled();
});

it('cancels a pending redirect on deep-link navigation and resumes only on return', async () => {
  mockCompleted = true;
  mockHydrated = false;
  const { rerender } = render(<WelcomeScreen />);
  mockSegments = ['paywall'];
  rerender(<WelcomeScreen />);
  mockHydrated = true;
  await act(async () => mockSettle());
  act(() => jest.advanceTimersByTime(5000));
  expect(mockRouter.replace).not.toHaveBeenCalled();
  mockSegments = [];
  rerender(<WelcomeScreen />);
  expect(mockRouter.replace).toHaveBeenCalledTimes(1);
  expect(mockRouter.replace).toHaveBeenCalledWith('/(tabs)/(today)');
});

describe('a reader whose series came back with the first sync', () => {
  const returning = {
    name: 'Sam',
    series: { id: 'd1', title: 'Learning to Wait', readDays: 4, totalDays: 14, createdAt: '2026-12-01T00:00:00.000Z', next: { dayNumber: 5, title: 'A slower yes' } },
    carryOn: mockCarryOn,
  };

  it('offers the series first and a new start second, on the first frame', () => {
    mockReturning = returning;
    render(<WelcomeScreen />);
    expect(screen.getByRole('header', { name: 'Welcome back, Sam.' })).toBeVisible();
    expect(screen.getByLabelText('Learning to Wait, 4 of 14 days read. Next is Day 5, A slower yes')).toBeVisible();
    // Their own book, not a picture of some book.
    expect(mockCover).toHaveBeenLastCalledWith(expect.objectContaining({ devotional: returning.series, width: expect.any(Number) }));
    expect(screen.queryByRole('button', { name: label })).toBeNull();
    expect(screen.getAllByRole('button').map((button) => button.props.accessibilityLabel))
      .toEqual(['Continue', 'New series']);
    expect(mockRouter.replace).not.toHaveBeenCalled();

    fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
    expect(mockCarryOn).toHaveBeenCalledTimes(1);
    expect(mockRouter.replace).not.toHaveBeenCalled();
  });

  it('opens the questions for a new start', () => {
    mockReturning = returning;
    render(<WelcomeScreen />);
    fireEvent.press(screen.getByRole('button', { name: 'New series' }));
    expect(mockCarryOn).not.toHaveBeenCalled();
    expect(mockRouter.replace).toHaveBeenCalledWith('/onboarding');
  });

  it('ignores a tap that was meant for the button a late sync replaced', () => {
    const { rerender } = render(<WelcomeScreen />);
    act(() => { jest.advanceTimersByTime(4000); });
    mockReturning = returning;
    rerender(<WelcomeScreen />);
    fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
    fireEvent.press(screen.getByRole('button', { name: 'New series' }));
    expect(mockCarryOn).not.toHaveBeenCalled();
    expect(mockRouter.replace).not.toHaveBeenCalled();
    act(() => { jest.advanceTimersByTime(700); });
    fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
    expect(mockCarryOn).toHaveBeenCalledTimes(1);
  });
});
