import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import GiftsScreen from '@/app/(tabs)/(you)/gifts';

const mockGetOfferings = jest.fn();

jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: { View: jest.requireActual('react-native').View },
  Easing: { bezier: () => undefined, inOut: () => undefined, out: () => undefined },
  useAnimatedStyle: () => ({}),
  useReducedMotion: () => true,
  useSharedValue: (value: number) => ({ value }),
  withTiming: (value: number) => value,
}));
jest.mock('@/components/light/SunMark', () => ({
  SunMark: ({ lit }: { lit: boolean }) => jest.requireActual('react').createElement(jest.requireActual('react-native').View, { testID: lit ? 'sun-up' : 'sun-waiting' }),
}));
jest.mock('@/components/light/Kindled', () => ({
  Kindled: () => jest.requireActual('react').createElement(jest.requireActual('react-native').View, { testID: 'kept-check' }),
}));
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ reducedMotion: true }) }));
jest.mock('expo-haptics', () => ({ selectionAsync: jest.fn(), impactAsync: jest.fn(), ImpactFeedbackStyle: {} }));
jest.mock('react-native-gesture-handler', () => ({
  TouchableOpacity: jest.requireActual('react-native').TouchableOpacity,
}));
jest.mock('react-native-keyboard-controller', () => ({
  KeyboardAwareScrollView: jest.requireActual('react-native').ScrollView,
}));
let mockParams: { code?: string } = {};
let mockSignedIn = false;
let mockGifts: object[] = [];
let mockPending: 'pending' | 'expired' | 'ready' | null = null;
let mockLoadFails = false;
const mockClaim = jest.fn();
const mockRestore = jest.fn();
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
const mockConfirm = jest.fn(async () => true);
jest.mock('@/lib/revenuecatClient', () => ({ getOfferings: () => mockGetOfferings(), confirmGiftPremiumAccess: () => mockConfirm() }));
jest.mock('@/lib/gift-api', () => ({
  GiftApiError: class extends Error {},
  hasGiftSession: async () => mockSignedIn,
  resumePendingGiftPurchase: async () => mockPending,
  loadMyGifts: async () => {
    if (mockLoadFails) throw new Error('Your gifts did not load.');
    return mockGifts;
  },
  signInForGifts: async () => undefined,
  restoreMyGift: () => mockRestore(),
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
  await waitFor(() => view.getByText('One year · $59.99'));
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
  afterEach(() => { mockParams = {}; mockSignedIn = false; mockGifts = []; mockPending = null; mockLoadFails = false; });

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
    await waitFor(() => view.getByText('A year of Premium is\u00a0yours.'));
    expect(view.getByText('A year of Premium is\u00a0yours.')).toBeTruthy();
    expect(view.getByLabelText('Gift code').props.value).toBe('UNFOLD-1234');
    expect(view.getByText('Sign in with Apple to claim it. It stays yours if you change phones.')).toBeTruthy();
    expect(view.getAllByTestId('apple-sign-in')).toHaveLength(1);
    expect(view.queryByText('Buy a gift')).toBeNull();
  });

  it('puts a gift waiting to be shared before buying another', async () => {
    mockSignedIn = true;
    mockGifts = [{ transactionId: '1', status: 'available', code: 'UNFOLD-1', environment: 'PRODUCTION' }];
    const view = render(<GiftsScreen />);
    await waitFor(() => view.getByText('Share code'));
    const texts = order(view);
    expect(texts.indexOf('Share code')).toBeLessThan(texts.indexOf('Give another'));
    expect(view.getByText('Buy another · $59.99')).toBeTruthy();
    expect(view.getByText('UNFOLD-1')).toBeTruthy();
    expect(view.getAllByTestId('gift-card')).toHaveLength(1);
    expect(view.getByTestId('sun-up')).toBeTruthy();
  });

  it('has no list of gifts before there is one', async () => {
    mockSignedIn = true;
    const view = render(<GiftsScreen />);
    await waitFor(() => view.getByText('Buy gift · $59.99'));
    expect(view.queryByText('Your gifts')).toBeNull();
    expect(view.queryByText('Refresh')).toBeNull();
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

  it('puts a purchase that is still confirming before the Buy button', async () => {
    mockSignedIn = true;
    mockPending = 'pending';
    const view = render(<GiftsScreen />);
    await waitFor(() => view.getByText('Still confirming. Don’t buy again.'));
    await waitFor(() => view.getByText('Buy gift · $59.99'));
    const texts = order(view);
    expect(texts.indexOf('Still confirming. Don’t buy again.')).toBeLessThan(texts.indexOf('Buy gift · $59.99'));
  });

  it.each([
    ['a purchase that expired', () => { mockPending = 'expired'; }, 'That purchase expired. You can try again.'],
    ['a paid gift that did not load', () => { mockPending = 'ready'; mockLoadFails = true; }, 'Your gifts did not load.'],
  ])('tells the reader about %s before the Buy button', async (_, arrange, words) => {
    mockSignedIn = true;
    arrange();
    const view = render(<GiftsScreen />);
    await waitFor(() => view.getByText(words));
    await waitFor(() => view.getByText('Buy gift · $59.99'));
    const texts = order(view);
    expect(texts.indexOf(words)).toBeLessThan(texts.indexOf('Buy gift · $59.99'));
  });

  const claimWith = async (environment: 'PRODUCTION' | 'SANDBOX') => {
    mockSignedIn = true;
    mockParams = { code: 'UNFOLD-1234' };
    mockClaim.mockResolvedValueOnce({ expiresAt: '2099-12-24T12:00:00.000Z', environment });
    const view = render(<GiftsScreen />);
    fireEvent.press(await waitFor(() => view.getByText('Claim gift')));
    return view;
  };

  it('lights the card with its last day once a gift is claimed', async () => {
    const view = await claimWith('PRODUCTION');
    const day = new Date('2099-12-24T12:00:00.000Z').toLocaleDateString();
    await waitFor(() => view.getByText(`Through ${day}`));
    await waitFor(() => view.getByText(`Gift claimed. Your access runs through ${day}.`));
    expect(view.getByTestId('sun-up')).toBeTruthy();
    expect(view.queryByLabelText('Gift code')).toBeNull();
    expect(view.getByTestId('kept-check')).toBeTruthy();

    // A restore that finds nothing is no success.
    mockRestore.mockResolvedValueOnce(null);
    fireEvent.press(view.getByText('Restore a gift'));
    await waitFor(() => view.getByText('No gift found on this Apple Account.'));
    expect(view.queryByTestId('kept-check')).toBeNull();
  });

  it('never lights the card for a gift whose year is over', async () => {
    mockSignedIn = true;
    mockRestore.mockResolvedValueOnce({ expiresAt: '2020-01-01T12:00:00.000Z', environment: 'PRODUCTION' });
    const view = render(<GiftsScreen />);
    fireEvent.press(view.getByText('Claim'));
    fireEvent.press(await waitFor(() => view.getByText('Restore a gift')));
    await waitFor(() => view.getByText(/^Gift restored through/));
    expect(view.getByTestId('sun-waiting')).toBeTruthy();
  });

  it('never lights the card for a test gift, which unlocks nothing', async () => {
    const view = await claimWith('SANDBOX');
    await waitFor(() => view.getByText('Test gift claimed. Sandbox gifts do not unlock Premium.'));
    expect(view.queryByText(/^Through/)).toBeNull();
    expect(view.getByTestId('sun-waiting')).toBeTruthy();
    expect(view.getByLabelText('Gift code')).toBeTruthy();
  });

  it('still takes a new code from a reader whose earlier gift was found again', async () => {
    mockSignedIn = true;
    mockRestore.mockResolvedValueOnce({ expiresAt: '2099-12-24T12:00:00.000Z', environment: 'PRODUCTION' });
    const view = render(<GiftsScreen />);
    fireEvent.press(view.getByText('Claim'));
    fireEvent.press(await waitFor(() => view.getByText('Restore a gift')));
    await waitFor(() => view.getByText(/^Through/));
    expect(view.getByLabelText('Gift code')).toBeTruthy();
    expect(view.getByText('Claim gift')).toBeTruthy();
  });
});
