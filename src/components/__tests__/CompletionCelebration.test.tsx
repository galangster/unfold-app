import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';
import { CompletionCelebration } from '../CompletionCelebration';
import { AppState } from 'react-native';
import { Touch } from '@/lib/haptics';
import { completionCopy, completionVariation } from '@/constants/daily-copy';
import { copySeed } from '@/lib/copy-variation';

jest.mock('@/lib/theme', () => ({ useTheme: () => ({ colors: { background: '#fff', text: '#111', textMuted: '#666' } }) }));
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ reducedMotion: true }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/lib/haptics');
jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: { View: require('react-native').View },
  useSharedValue: (value: number) => ({ value }),
  useAnimatedStyle: (fn: () => unknown) => fn(),
  withTiming: (value: number) => value,
  withDelay: (_delay: number, value: number) => value,
  withSpring: (value: number) => value,
  Easing: { bezier: () => (value: number) => value, out: (value: unknown) => value, in: (value: unknown) => value, inOut: (value: unknown) => value, cubic: 'cubic' },
}));

it('keeps onboarding continuation available without reader next steps', () => {
  const dismiss = jest.fn();
  const screen = render(<CompletionCelebration visible type="day" message="A beginning" onDismiss={dismiss} />);
  fireEvent.press(screen.getByRole('button', { name: /\. A beginning\. Continue$/ }));
  expect(dismiss).toHaveBeenCalledTimes(1);
});

it('draws the title and line for its completion, the same on every render, and new for the next one', () => {
  const copyFor = (ordinal: number) => completionCopy('day', completionVariation(copySeed(), ordinal));
  expect(copyFor(5).title).not.toBe(copyFor(4).title);
  expect(copyFor(5).message).not.toBe(copyFor(4).message);

  const screen = render(<CompletionCelebration visible type="day" ordinal={4} onDismiss={jest.fn()} />);
  expect(screen.getByText(copyFor(4).title)).toBeTruthy();
  expect(screen.getByText(copyFor(4).message)).toBeTruthy();
  // A re-render of the same completion keeps its words.
  screen.rerender(<CompletionCelebration visible type="day" ordinal={4} onDismiss={jest.fn()} />);
  expect(screen.getByText(copyFor(4).title)).toBeTruthy();

  // The next completion, on this day or the next, is the next draw.
  screen.rerender(<CompletionCelebration visible type="day" ordinal={5} onDismiss={jest.fn()} />);
  expect(screen.getByText(copyFor(5).title)).toBeTruthy();
  expect(screen.getByText(copyFor(5).message)).toBeTruthy();
});

describe('gentle completion feedback', () => {
  const previousState = AppState.currentState;

  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    AppState.currentState = 'active';
  });

  afterEach(() => {
    jest.useRealTimers();
    AppState.currentState = previousState;
  });

  it('feels a day light up, once while it stays, and a whole series larger', () => {
    const props = { visible: true, type: 'day' as const, onDismiss: jest.fn() };
    const screen = render(<CompletionCelebration {...props} />);
    screen.rerender(<CompletionCelebration {...props} message="Still complete" />);
    expect(Touch.lit).toHaveBeenCalledTimes(1);
    expect(Touch.amen).not.toHaveBeenCalled();
    render(<CompletionCelebration {...props} type="series" />);
    expect(Touch.amen).toHaveBeenCalledTimes(1);
  });

  it('is still as soon as it closes or is left', () => {
    const props = { type: 'day' as const, onDismiss: jest.fn() };
    const screen = render(<CompletionCelebration {...props} visible />);
    expect(Touch.still).not.toHaveBeenCalled();
    screen.rerender(<CompletionCelebration {...props} visible={false} />);
    expect(Touch.still).toHaveBeenCalledTimes(1);
    screen.rerender(<CompletionCelebration {...props} visible />);
    screen.unmount();
    expect(Touch.still).toHaveBeenCalledTimes(2);
  });

  it('is not felt while the app is inactive', () => {
    AppState.currentState = 'inactive';
    render(<CompletionCelebration visible type="day" onDismiss={jest.fn()} />);
    expect(Touch.lit).not.toHaveBeenCalled();
  });
});
