import { fireEvent, render } from '@testing-library/react-native';
import { AccessibilityInfo, StyleSheet } from 'react-native';
import { StreakCelebration } from '../StreakCelebration';

jest.mock('react-native-reanimated', () => {
  const { View, Text } = jest.requireActual('react-native');
  const { useRef } = jest.requireActual('react');
  const chain: Record<string, unknown> = {};
  chain.duration = () => chain;
  chain.easing = () => chain;
  chain.delay = () => chain;
  return {
    __esModule: true,
    default: { View, Text, createAnimatedComponent: (component: unknown) => component },
    FadeIn: chain,
    Easing: { bezier: () => undefined, out: () => undefined, in: () => undefined, inOut: () => undefined, cubic: undefined },
    useSharedValue: (value: number) => useRef({ value }).current,
    useAnimatedStyle: () => ({}),
    withTiming: (value: number) => value,
    withSpring: (value: number) => value,
    withDelay: (_: number, value: number) => value,
    runOnJS: (run: unknown) => run,
  };
});
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ colors: { accent: '#C8A55C', background: '#101010', textMuted: '#999999' } }) }));
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ reducedMotion: false, entering: () => undefined }) }));
jest.mock('@/components/light/StreakSky', () => ({ StreakSky: 'StreakSky' }));
jest.mock('../AccentGlow', () => ({ AccentGlow: 'AccentGlow' }));

const open = (onComplete = jest.fn()) => {
  const screen = render(<StreakCelebration streak={7} onComplete={onComplete} />);
  return { ...screen, onComplete, page: screen.getByTestId('streak-moment') };
};

it('is a page of its own: nothing under it shows, is pressed or is read out', () => {
  const said = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
  const { page } = open();
  expect(StyleSheet.flatten(page.props.style)).toMatchObject({ position: 'absolute', backgroundColor: '#101010' });
  expect(page.props.pointerEvents).not.toBe('none');
  expect(page.props.accessibilityViewIsModal).toBe(true);
  expect(said).toHaveBeenCalledWith('7-day streak. You’ve reached Glow');
  said.mockRestore();
});

it.each([[14, '14 days', 'in a row'], [90, '90 days', 'You’ve reached Radiance'], [365, 'A year', '365 days in a row']])('says what day %i is', (streak, count, under) => {
  const screen = render(<StreakCelebration streak={streak} />);
  expect(screen.getByText(count)).toBeTruthy();
  expect(screen.getByText(under)).toBeTruthy();
});

it.each(['touchEnd', 'accessibilityEscape'])('closes at a %s', (event) => {
  const { page, onComplete } = open();
  fireEvent(page, event);
  expect(onComplete).toHaveBeenCalledTimes(1);
});
