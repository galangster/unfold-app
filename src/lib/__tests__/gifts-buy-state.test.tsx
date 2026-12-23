import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import GiftsScreen from '@/app/(tabs)/(you)/gifts';

const mockGetOfferings = jest.fn();

jest.mock('react-native-gesture-handler', () => ({
  TouchableOpacity: jest.requireActual('react-native').TouchableOpacity,
}));
jest.mock('expo-router', () => ({ useLocalSearchParams: () => ({}) }));
jest.mock('expo-apple-authentication', () => ({
  AppleAuthenticationButton: () => null,
  AppleAuthenticationButtonType: {},
  AppleAuthenticationButtonStyle: {},
}));
jest.mock('@/hooks/useGuardedBack', () => ({ useGuardedBack: () => jest.fn() }));
jest.mock('@/lib/theme', () => ({
  useTheme: () => ({ colors: jest.requireActual('@/constants/colors').Colors, isDark: true }),
}));
jest.mock('@/lib/revenuecatClient', () => ({ getOfferings: () => mockGetOfferings() }));
jest.mock('@/lib/gift-api', () => ({ GiftApiError: class extends Error {}, hasGiftSession: async () => false }));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
}));

const offering = {
  ok: true,
  data: { all: { gifts: { availablePackages: [
    { product: { identifier: 'unfold_premium_gift_year', priceString: '$59.99' } },
  ] } } },
};

it('explains a missing price, then shows it after Try again', async () => {
  mockGetOfferings.mockResolvedValueOnce({ ok: false }).mockResolvedValueOnce(offering);
  const view = render(<GiftsScreen />);
  await waitFor(() => view.getByText(/Gifts can’t be bought right now/));
  fireEvent.press(view.getByText('Try again'));
  await waitFor(() => view.getByText('Buy gift · $59.99'));
  expect(view.getByText('Sign in with Apple above to buy.')).toBeTruthy();
});

it('recovers when the store request throws', async () => {
  mockGetOfferings.mockRejectedValueOnce(new Error('offline'));
  const view = render(<GiftsScreen />);
  await waitFor(() => view.getByText('Try again'));
});
