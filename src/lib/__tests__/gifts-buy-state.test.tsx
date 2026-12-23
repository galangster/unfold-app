import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import GiftsScreen from '@/app/(tabs)/(you)/gifts';

const mockGetOfferings = jest.fn();

jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: { View: jest.requireActual('react-native').View },
  useAnimatedStyle: () => ({}),
  useSharedValue: (value: number) => ({ value }),
  withTiming: (value: number) => value,
}));
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ reducedMotion: true }) }));
jest.mock('expo-haptics', () => ({ impactAsync: jest.fn(), ImpactFeedbackStyle: {} }));
jest.mock('@/constants/animations', () => ({ Duration: {}, Ease: {} }));
jest.mock('react-native-gesture-handler', () => ({
  TouchableOpacity: jest.requireActual('react-native').TouchableOpacity,
}));
jest.mock('react-native-keyboard-controller', () => ({
  KeyboardAwareScrollView: jest.requireActual('react-native').ScrollView,
}));
let mockParams: { code?: string } = {};
let mockSignedIn = false;
let mockGifts: object[] = [];
const mockClaim = jest.fn();
jest.mock('expo-router', () => ({ useLocalSearchParams: () => mockParams }));
jest.mock('expo-apple-authentication', () => ({
  AppleAuthenticationButton: () => jest.requireActual('react').createElement(jest.requireActual('react-native').View, { testID: 'apple-sign-in' }),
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
  loadMyGifts: async () => mockGifts,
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
  await waitFor(() => view.getByText('One year of Premium · $59.99'));
  // Signing in stands where the Buy button will be, so there is no gray button.
  expect(view.getByTestId('apple-sign-in')).toBeTruthy();
  expect(view.queryByText(/^Buy gift/)).toBeNull();
});

it('recovers when the store request throws', async () => {
  mockGetOfferings.mockRejectedValueOnce(new Error('offline'));
  const view = render(<GiftsScreen />);
  await waitFor(() => view.getByText('Try again'));
});

describe('claiming', () => {
  beforeEach(() => { mockGetOfferings.mockResolvedValue(offering); });
  afterEach(() => { mockParams = {}; mockSignedIn = false; mockGifts = []; });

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
    fireEvent.press(await waitFor(() => view.getByText('Claim')));
    expect(view.getByText(/^Have a code\? Sign in with Apple, then enter it here/)).toBeTruthy();
    expect(view.queryByLabelText('Gift code')).toBeNull();
    expect(view.queryByText('Claim gift')).toBeNull();
  });

  it('opens on claiming, with the code filled in, for a reader who opened a gift link', async () => {
    mockParams = { code: 'UNFOLD-1234' };
    const view = render(<GiftsScreen />);
    await waitFor(() => view.getByText('A year of Unfold is yours.'));
    expect(view.getByText('A year of Unfold is yours.')).toBeTruthy();
    expect(view.getByLabelText('Gift code').props.value).toBe('UNFOLD-1234');
    expect(view.getByText('Sign in with Apple to claim it. That keeps your gift on a new device.')).toBeTruthy();
    expect(view.getAllByTestId('apple-sign-in')).toHaveLength(1);
    expect(view.queryByText('Buy a gift')).toBeNull();
  });

  it('puts a gift waiting to be shared before buying another', async () => {
    mockSignedIn = true;
    mockGifts = [{ transactionId: '1', status: 'available', code: 'UNFOLD-1', environment: 'PRODUCTION' }];
    const view = render(<GiftsScreen />);
    await waitFor(() => view.getByText('Share gift code'));
    const texts = order(view);
    expect(texts.indexOf('Your gifts')).toBeLessThan(texts.indexOf('Give another'));
    expect(view.getByText('Buy another · $59.99')).toBeTruthy();
  });

  it('has no list of gifts before there is one', async () => {
    mockSignedIn = true;
    const view = render(<GiftsScreen />);
    await waitFor(() => view.getByText('Buy gift · $59.99'));
    expect(view.queryByText('Your gifts')).toBeNull();
    expect(view.queryByText('Refresh gifts')).toBeNull();
  });

  it('answers a refused code beside the Claim button', async () => {
    mockSignedIn = true;
    mockClaim.mockRejectedValueOnce(new Error('That code was not found.'));
    const view = render(<GiftsScreen />);
    fireEvent.press(view.getByText('Claim'));
    await waitFor(() => view.getByText('Claim gift'));
    fireEvent.press(view.getByText('Claim gift'));
    await waitFor(() => view.getByText('Enter the code you received.'));
    expect(mockClaim).not.toHaveBeenCalled();
    fireEvent.changeText(view.getByLabelText('Gift code'), 'UNFOLD-0000');
    fireEvent.press(view.getByText('Claim gift'));
    await waitFor(() => view.getByText('That code was not found.'));
    const texts = order(view);
    expect(texts.indexOf('That code was not found.')).toBe(texts.indexOf('Claim gift') + 1);
  });
});
