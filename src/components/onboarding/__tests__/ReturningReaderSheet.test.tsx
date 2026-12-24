import React from 'react';
import { View } from 'react-native';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { ReturningReaderSheet } from '../ReturningReaderSheet';

const mockCarryOn = jest.fn(async () => {});
let mockReturning: unknown = null;
let mockChosen: string | null = null;

jest.mock('@/lib/theme', () => ({
  useTheme: () => ({ colors: jest.requireActual('@/constants/colors').DarkColors, isDark: true }),
}));
jest.mock('expo-haptics', () => ({ impactAsync: jest.fn(), ImpactFeedbackStyle: { Light: 'light' } }));
jest.mock('@/lib/bug-logger', () => ({ logBugEvent: jest.fn(), logBugError: jest.fn() }));
jest.mock('@/hooks/useReturningReader', () => ({ useReturningReader: () => mockReturning }));
jest.mock('@/lib/returning-reader', () => ({
  returningProgressLabel: () => '4 of 14 days read',
  choseFreshStart: (id: string) => mockChosen === id,
  rememberFreshStart: (id: string) => { mockChosen = id; },
}));
jest.mock('react-native-reanimated', () => ({ __esModule: true, default: { View: jest.requireActual('react-native').View }, Easing: { bezier: jest.fn(), inOut: jest.fn(), out: jest.fn() } }));
jest.mock('@/lib/arrive', () => ({ Arrive: { tell: () => undefined, linger: () => undefined } }));
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ reducedMotion: true }) }));
jest.mock('@/lib/book-opening', () => ({ BOOK_COVER_ASPECT: 1.4 }));
jest.mock('@/components/light/LightPool', () => ({ LightPool: () => null }));
const mockCover = jest.fn();
jest.mock('@/components/bookshelf/SeriesBookCover', () => ({ SeriesBookCover: (props: object) => { mockCover(props); return null; } }));
jest.mock('@/components/ui/Sheet', () => ({
  Sheet: ({ children }: { children: React.ReactNode }) => {
    const { View: MockView } = jest.requireActual('react-native');
    return <MockView testID="sheet">{children}</MockView>;
  },
}));

const returning = { name: 'Sam', series: { id: 'd1', title: 'Learning to Wait', readDays: 4, totalDays: 14 }, carryOn: mockCarryOn };
const onContinue = jest.fn();
const at = (stepId: string) => <View><ReturningReaderSheet stepId={stepId} onContinue={onContinue} /></View>;

beforeEach(() => {
  jest.clearAllMocks();
  mockReturning = null;
  mockChosen = null;
});

it('waits for the next question when the series arrives in the middle of one', async () => {
  const { rerender } = render(at('name'));
  mockReturning = returning;
  rerender(at('name'));
  expect(screen.queryByTestId('sheet')).toBeNull();
  rerender(at('aboutMe'));
  expect(screen.getByTestId('sheet')).toBeTruthy();
  expect(mockCover).toHaveBeenLastCalledWith(expect.objectContaining({ devotional: returning.series }));
  fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
  expect(mockCarryOn).toHaveBeenCalledTimes(1);
  await waitFor(() => expect(onContinue).toHaveBeenCalledTimes(1));
});

it('asks once: a reader who keeps answering is left alone', () => {
  mockReturning = returning;
  const { rerender } = render(at('name'));
  rerender(at('aboutMe'));
  fireEvent.press(screen.getByRole('button', { name: 'Start again' }));
  expect(screen.queryByTestId('sheet')).toBeNull();
  rerender(at('growthGoals'));
  expect(screen.queryByTestId('sheet')).toBeNull();
});

it('never covers the paywall', () => {
  mockReturning = returning;
  const { rerender } = render(at('commitment2'));
  rerender(at('threeStepPaywall'));
  expect(screen.queryByTestId('sheet')).toBeNull();
});
