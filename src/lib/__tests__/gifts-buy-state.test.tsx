import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import GiftsScreen from '@/app/(tabs)/(you)/gifts';

const mockGetOfferings = jest.fn();

jest.mock('react-native-gesture-handler', () => ({
  TouchableOpacity: jest.requireActual('react-native').TouchableOpacity,
}));
jest.mock('react-native-keyboard-controller', () => ({
  KeyboardAwareScrollView: jest.requireActual('react-native').ScrollView,
}));
let mockParams: { code?: string } = {};
let mockSignedIn = false;
const mockClaim = jest.fn();
jest.mock('expo-router', () => ({ useLocalSearchParams: () => mockParams }));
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
jest.mock('@/lib/gift-api', () => ({
  GiftApiError: class extends Error {},
  hasGiftSession: async () => mockSignedIn,
  resumePendingGiftPurchase: async () => null,
  loadMyGifts: async () => [],
  claimGiftCode: (code: string) => mockClaim(code),
}));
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

describe('claiming', () => {
  beforeEach(() => { mockGetOfferings.mockResolvedValue(offering); });
  afterEach(() => { mockParams = {}; mockSignedIn = false; });

  /** Every text on the page, top to bottom. */
  const order = (view: ReturnType<typeof render>) => {
    const texts: string[] = [];
    const walk = (node: unknown) => {
      if (typeof node === 'string') texts.push(node);
      else if (Array.isArray(node)) node.forEach(walk);
      else if (node) walk((node as { children: unknown }).children);
    };
    walk(view.toJSON());
    return texts;
  };

  it('says why a code cannot be claimed before signing in', async () => {
    const view = render(<GiftsScreen />);
    await waitFor(() => view.getByText('Buy gift · $59.99'));
    expect(view.getByText('Have a code? Sign in with Apple above, then enter it here.')).toBeTruthy();
    expect(view.queryByLabelText('Gift code')).toBeNull();
    expect(view.queryByText('Claim gift')).toBeNull();
  });

  it('puts claiming first, with the code filled in, for a reader who opened a gift link', async () => {
    mockParams = { code: 'UNFOLD-1234' };
    const view = render(<GiftsScreen />);
    await waitFor(() => view.getByText('Buy gift · $59.99'));
    expect(view.getByText('A year of Unfold is yours.')).toBeTruthy();
    expect(view.getByLabelText('Gift code').props.value).toBe('UNFOLD-1234');
    expect(view.getByText('Sign in with Apple above to claim.')).toBeTruthy();
    const texts = order(view);
    expect(texts.indexOf('Claim a gift')).toBeLessThan(texts.indexOf('Buy a gift'));
  });

  it('answers a refused code beside the Claim button', async () => {
    mockSignedIn = true;
    mockClaim.mockRejectedValueOnce(new Error('That code was not found.'));
    const view = render(<GiftsScreen />);
    await waitFor(() => view.getByText('Your gifts'));
    fireEvent.changeText(view.getByLabelText('Gift code'), 'UNFOLD-0000');
    fireEvent.press(view.getByText('Claim gift'));
    await waitFor(() => view.getByText('That code was not found.'));
    const texts = order(view);
    expect(texts.indexOf('That code was not found.')).toBe(texts.indexOf('Claim gift') + 1);
  });
});
