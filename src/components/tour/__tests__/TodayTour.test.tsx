import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, Text } from 'react-native';
import { Touch } from '@/lib/haptics';
import { useTodayTour } from '@/lib/today-tour';
import { useUIState } from '@/lib/ui-state';
import { TodayTour } from '../TodayTour';

const mockStore = {
  hasSeenHomeTooltips: false,
  setHasSeenHomeTooltips: (seen: boolean) => { mockStore.hasSeenHomeTooltips = seen; },
  user: { readingDuration: 15, companionName: 'Theo' },
  companionName: null,
};
jest.mock('@/lib/store', () => ({
  useUnfoldStore: Object.assign((select: (state: unknown) => unknown) => select(mockStore), { getState: () => mockStore }),
}));
jest.mock('react-native-reanimated', () => {
  const { useRef } = require('react');
  const curve = () => (t: number) => t;
  const to = (value: unknown) => value;
  const enter: Record<string, unknown> = {};
  for (const name of ['duration', 'easing', 'delay']) enter[name] = () => enter;
  return {
    __esModule: true,
    default: { View: require('react-native').View },
    Easing: { bezier: curve, inOut: curve, out: curve, in: curve, ease: curve(), quad: curve(), linear: curve() },
    FadeIn: enter, FadeInDown: enter, FadeOut: enter, FadeOutDown: enter, SlideInDown: enter, SlideOutDown: enter,
    useAnimatedStyle: (make: () => unknown) => make(),
    useDerivedValue: (make: () => unknown) => ({ get value() { return make(); } }),
    useSharedValue: (start: unknown) => useRef({ value: start }).current,
    withDelay: (_ms: number, value: unknown) => value, withRepeat: to, withTiming: to, withSequence: (...values: unknown[]) => values.at(-1),
  };
});
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 59, bottom: 34, left: 0, right: 0 }) }));
jest.mock('@/components/light/useFlow', () => ({ useFlow: () => ({ value: 0 }) }));
jest.mock('@/components/light/Unveil', () => ({ Unveil: ({ text }: { text: string }) => { const { Text: Words } = require('react-native'); return <Words accessibilityLabel={text}>{text}</Words>; } }));
jest.mock('@/components/onboarding/Tour', () => ({ TourDots: () => null }));
jest.mock('@/components/ui/Button', () => ({ Button: ({ label, onPress }: { label: string; onPress: () => void }) => { const { Text: Words } = require('react-native'); return <Words onPress={onPress}>{label}</Words>; } }));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ isDark: true, colors: new Proxy({}, { get: () => '#222222' }) }) }));
const mockSettle = jest.fn();
jest.mock('@/lib/feature-announcements', () => ({ settleAnnouncementsForNewReader: () => mockSettle() }));
jest.mock('@/lib/haptics');
jest.mock('@/hooks/useScreenReaderEnabled', () => ({ useScreenReaderEnabled: () => false }));
let mockReduced = false;
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ reducedMotion: mockReduced, entering: () => undefined }) }));
jest.mock('@/components/light/LightField', () => ({ LightField: 'LightField' }));
jest.mock('@/components/light/tour-shader', () => ({ tourEffect: () => ({}), TOUR_LANDS: 0.62 }));
const mockTourSound = jest.fn();
jest.mock('@/lib/lamp-sounds', () => ({ loadTourSounds: () => () => undefined, LampSound: { tour: (to: string) => mockTourSound(to) } }));

const mounted = jest.fn();
function Child() {
  React.useEffect(() => { mounted(); }, []);
  return <Text>lamp</Text>;
}

const wait = (ms: number) => act(() => { jest.advanceTimersByTime(ms); });
/** What Today does: the tour is on while it is in front and the tour isn't over. */
const start = () => {
  render(<TodayTour lane={{ left: 0, width: 393 }} hasLamp front><Child /></TodayTour>);
  act(() => {
    const tour = useTodayTour.getState();
    tour.start('today');
    tour.set({ reading: 'waits', hasStar: true });
    tour.mark('reading', { x: 24, y: 520, width: 345, height: 150 });
    tour.mark('sky', { x: 0, y: 100, width: 393, height: 400 });
    tour.mark('you', { x: 331, y: 75, width: 38, height: 38 });
  });
};
const begin = () => {
  start();
  wait(1000);
  wait(1000);
};
/** Another page comes in front of Today. */
const blur = () => act(() => useTodayTour.getState().stop('today'));
const next = () => { fireEvent.press(screen.getByText('Next')); wait(1000); };

beforeEach(() => {
  jest.useFakeTimers();
  mockReduced = false;
  mockStore.hasSeenHomeTooltips = false;
  mockSettle.mockClear();
  mockTourSound.mockClear();
  jest.mocked(Touch.lit).mockClear();
  jest.mocked(Touch.tap).mockClear();
  for (const once of [Touch.opens, Touch.arrives, Touch.amen]) jest.mocked(once).mockClear();
  mounted.mockClear();
  useUIState.setState({ tabBarHidden: false, tabBarRowRect: { x: 140, y: 760, width: 112, height: 64 } });
});
afterEach(() => {
  act(() => {
    useTodayTour.getState().stop('today');
    useTodayTour.getState().set({ again: false });
  });
  jest.useRealTimers();
});

it('shows one thing after another and ends on the lamp', () => {
  begin();
  expect(screen.getByLabelText('Start here each day')).toBeTruthy();
  next();
  expect(screen.getByLabelText('Every star is a day you read')).toBeTruthy();
  // The spot itself goes on too.
  fireEvent.press(screen.getByTestId('today-tour-spot', { includeHiddenElements: true }));
  wait(1000);
  expect(screen.getByLabelText('Your library and settings')).toBeTruthy();
  next();
  expect(screen.getByLabelText('Hold this light and slide')).toBeTruthy();
  expect(screen.queryByText('Next')).toBeNull();
  expect(screen.getByTestId('today-tour').props.pointerEvents).toBe('box-none');
});

it('never mounts the lamp anew, so a finger on it is not dropped', () => {
  begin();
  fireEvent.press(screen.getByText('Skip'));
  wait(1000);
  blur();
  expect(mounted).toHaveBeenCalledTimes(1);
});

it('is over once skipped, and settles this version’s news for a new reader', () => {
  begin();
  fireEvent.press(screen.getByText('Skip'));
  wait(1000);
  expect(mockStore.hasSeenHomeTooltips).toBe(true);
  expect(mockSettle).toHaveBeenCalledTimes(1);
});

it('leaves the news alone for a reader who asked to see it again', () => {
  mockStore.hasSeenHomeTooltips = true;
  act(() => useTodayTour.getState().set({ again: true }));
  begin();
  fireEvent.press(screen.getByText('Skip'));
  wait(1000);
  expect(mockSettle).not.toHaveBeenCalled();
  expect(useTodayTour.getState().again).toBe(false);
});

it('follows the reader’s finger on the lamp, and ends when they go somewhere', () => {
  begin();
  next(); next(); next();
  act(() => useTodayTour.getState().lampDid('open'));
  act(() => useTodayTour.getState().lampDid({ near: 2 }));
  expect(screen.getByLabelText('Read, search and mark it')).toBeTruthy();
  act(() => useTodayTour.getState().lampDid('choose'));
  wait(1000);
  expect(mockStore.hasSeenHomeTooltips).toBe(true);
});

it('goes home when the reader has tried it and let go', () => {
  begin();
  next(); next(); next();
  act(() => { useTodayTour.getState().lampDid('open'); useTodayTour.getState().lampDid('close'); });
  expect(screen.getByLabelText('That’s the way around')).toBeTruthy();
  fireEvent.press(screen.getByText('Done'));
  // The page is the reader's again at once, while the light goes out over it.
  expect(screen.getByTestId('today-tour', { includeHiddenElements: true }).props.pointerEvents).toBe('none');
  expect(screen.getByTestId('today-tour-veil', { includeHiddenElements: true }).props.pointerEvents).toBe('none');
  wait(2500);
  expect(mockStore.hasSeenHomeTooltips).toBe(true);
  expect(mockTourSound.mock.calls.flat()).toEqual(['reading', 'sky', 'you', 'places', 'dawn']);
});

it('says each step aloud, and holds still under Reduce Motion', () => {
  mockReduced = true;
  const said = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
  begin();
  expect(said).toHaveBeenCalledWith('Start here each day. Today’s reading takes about 15 minutes.');
  expect(mockTourSound).not.toHaveBeenCalled();
  said.mockRestore();
});

it('counts as seen when the reader opens a place, though Today is gone before its light is', () => {
  begin();
  next(); next(); next();
  act(() => useTodayTour.getState().lampDid('open'));
  act(() => useTodayTour.getState().lampDid('choose'));
  wait(100);
  blur();
  expect(mockStore.hasSeenHomeTooltips).toBe(true);
  expect(mockSettle).toHaveBeenCalledTimes(1);
});

it('counts as seen when the reader opens the reading while the light still goes out', () => {
  act(() => useTodayTour.getState().set({ again: true }));
  begin();
  next(); next(); next();
  fireEvent.press(screen.getByText('Done'));
  wait(1000);
  // Until then Today keeps the tour on, or its light would be cut short.
  expect(useTodayTour.getState()).toMatchObject({ running: true, ending: true, again: false });
  blur();
  expect(mockStore.hasSeenHomeTooltips).toBe(true);
  // The lamp goes by this, on every page.
  expect(useTodayTour.getState()).toMatchObject({ running: false, ending: false, on: null });
});

it('says when its light has gone out', () => {
  begin();
  next(); next(); next();
  fireEvent.press(screen.getByText('Done'));
  wait(2500);
  expect(useTodayTour.getState().ending).toBe(false);
});

it('waits for a reader who has the lamp open, and never hides the way on', () => {
  start();
  act(() => useTodayTour.getState().lampDid('open'));
  wait(1000);
  wait(1000);
  expect(screen.queryByTestId('today-tour')).toBeNull();
  act(() => useTodayTour.getState().lampDid('close'));
  wait(1000);
  wait(1000);
  expect(screen.getByLabelText('Start here each day')).toBeTruthy();
  expect(screen.getByText('Skip')).toBeTruthy();
  // They haven't been taught by it yet.
  next(); next(); next();
  expect(screen.getByLabelText('Hold this light and slide')).toBeTruthy();
});

it('is not over for a reader who goes somewhere before it has said a word', () => {
  start();
  act(() => { useTodayTour.getState().lampDid('open'); useTodayTour.getState().lampDid('choose'); });
  blur();
  expect(mockStore.hasSeenHomeTooltips).toBe(false);
});

it('plays in the set of tabs in front, not in one that lies under it', () => {
  render(<TodayTour lane={{ left: 0, width: 393 }} hasLamp front={false}><Child /></TodayTour>);
  begin();
  expect(mockTourSound).toHaveBeenCalledTimes(1);
});

it('is felt as the light sets out, each time it lands, when the lamp is let go and at the end', () => {
  begin();
  wait(1000);
  expect(Touch.opens).toHaveBeenCalledTimes(1);
  expect(Touch.lit).toHaveBeenCalledTimes(1);
  for (let step = 0; step < 3; step += 1) { next(); wait(1000); }
  expect(Touch.lit).toHaveBeenCalledTimes(4);
  act(() => { useTodayTour.getState().lampDid('open'); useTodayTour.getState().lampDid('close'); });
  expect(Touch.arrives).toHaveBeenCalledTimes(1);
  jest.mocked(Touch.tap).mockClear();
  fireEvent.press(screen.getByText('Done'));
  expect(Touch.amen).toHaveBeenCalledTimes(1);
  // One moment, one touch.
  expect(Touch.tap).not.toHaveBeenCalled();
});

it('leaves the hand to the lamp when a finger is already on it', () => {
  begin();
  next(); next();
  wait(1000);
  jest.mocked(Touch.lit).mockClear();
  fireEvent.press(screen.getByText('Next'));
  act(() => useTodayTour.getState().lampDid('open'));
  wait(2000);
  expect(Touch.lit).not.toHaveBeenCalled();
});

it('is only a tap under Reduce Motion, where no light moves', () => {
  mockReduced = true;
  begin();
  next(); next(); next();
  wait(1000);
  jest.mocked(Touch.tap).mockClear();
  fireEvent.press(screen.getByText('Done'));
  expect(Touch.tap).toHaveBeenCalledTimes(1);
  for (const never of [Touch.opens, Touch.lit, Touch.arrives, Touch.amen]) expect(never).not.toHaveBeenCalled();
});
