import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';
import NotFoundScreen from '@/app/+not-found';
import { DayMenuScreen } from '@/app/(tabs)/(today)/day-menu';
import JournalDetailScreen from '@/app/(tabs)/(today)/journal-detail';

const mockReplace = jest.fn();
const mockDismiss = jest.fn();
let mockCanDismiss = true;

jest.mock('expo-router', () => ({
  useIsFocused: () => true,
  useSegments: () => ['(tabs)', '(journal)', 'journal-detail'],
  useRouter: () => ({ replace: mockReplace, dismiss: mockDismiss, canDismiss: () => mockCanDismiss }),
  useLocalSearchParams: () => ({ devotionalId: 'gone', entryId: 'gone', currentDay: '1' }),
}));
jest.mock('@/lib/store', () => ({
  useUnfoldStore: (selector: (state: unknown) => unknown) =>
    selector({ devotionals: [], journalEntries: [], currentDevotionalId: null, user: null }),
}));
jest.mock('@/lib/theme', () => ({
  useTheme: () => ({ colors: jest.requireActual('@/constants/colors').Colors, isDark: true }),
}));
jest.mock('@/hooks/useGuardedBack', () => ({ useGuardedBack: () => jest.fn() }));
jest.mock('@/hooks/useCalendarNow', () => ({ useCalendarNow: () => new Date(2026, 11, 23) }));
jest.mock('@/hooks/useAdaptiveLayout', () => ({
  useAdaptiveLayout: () => ({ sheetMaxWidth: 560, clusterMaxWidth: 560 }),
}));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('react-native-reanimated', () => {
  const { Text, View } = jest.requireActual('react-native');
  return {
    __esModule: true,
    default: { Text, View },
    Easing: { out: jest.fn(), in: jest.fn(), inOut: jest.fn(), cubic: jest.fn(), sin: jest.fn(), linear: jest.fn(), bezier: jest.fn() },
    useReducedMotion: () => true,
    useSharedValue: (value: number) => ({ value }),
    useAnimatedStyle: (style: () => unknown) => style(),
  };
});

beforeEach(() => {
  mockReplace.mockClear();
  mockDismiss.mockClear();
  mockCanDismiss = true;
});

it('gives an unknown route a way back into the app', () => {
  const view = render(<NotFoundScreen />);
  fireEvent.press(view.getByText('Go home'));
  expect(mockReplace).toHaveBeenCalledWith('/');
});

it('closes the day list of a series that is gone', () => {
  const view = render(<DayMenuScreen />);
  fireEvent.press(view.getByText('Close'));
  expect(mockDismiss).toHaveBeenCalledTimes(1);
});

it('leaves for the tab root when the day list has nothing under it', () => {
  mockCanDismiss = false;
  const view = render(<DayMenuScreen hostTab="(study)" />);
  fireEvent.press(view.getByText('Close'));
  expect(mockReplace).toHaveBeenCalledWith('/(tabs)/(study)');
});

it('takes a reader from a missing entry to the journal', () => {
  const view = render(<JournalDetailScreen />);
  fireEvent.press(view.getByText('Journal'));
  expect(mockReplace).toHaveBeenCalledWith('/(tabs)/(journal)');
});
