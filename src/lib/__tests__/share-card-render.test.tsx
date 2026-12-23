import React from 'react';
import { Alert, Linking } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

const mockStore = new Map<string, string>();
const mockDraw = jest.fn();
const mockShare = jest.fn();
const mockPermission = jest.fn();
let mockPremium = true;
let mockParams: Record<string, string> = {};

jest.mock('react-native-reanimated', () => {
  const { View, Text: RNText } = require('react-native');
  const chainable = () => {
    const anim: Record<string, unknown> = {};
    for (const method of ['duration', 'delay', 'easing', 'springify', 'damping', 'build']) {
      anim[method] = () => anim;
    }
    return anim;
  };
  return {
    __esModule: true,
    default: { View, Text: RNText, createAnimatedComponent: (c: unknown) => c },
    FadeIn: chainable(),
    FadeInUp: chainable(),
    Easing: { bezier: () => (value: number) => value, out: () => 0, in: () => 0, inOut: () => 0, linear: 0, cubic: 0, quad: 0 },
    useReducedMotion: () => true,
    useSharedValue: (initial: unknown) => ({ value: initial }),
    useAnimatedStyle: () => ({}),
    withTiming: (v: unknown) => v,
    withRepeat: (v: unknown) => v,
    withSequence: (v: unknown) => v,
    withDelay: (_d: unknown, v: unknown) => v,
  };
});
jest.mock('../../../assets/fonts/PPEditorialNew-Light.otf', () => 1);
jest.mock('../../../assets/fonts/Inter_400Regular.ttf', () => 1);
jest.mock('../../../assets/fonts/Inter_500Medium.ttf', () => 1);
jest.mock('@/components/icons', () => new Proxy({}, { get: () => () => null }));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }), useLocalSearchParams: () => mockParams }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }) }));
jest.mock('@shopify/react-native-skia', () => ({
  useFonts: () => ({}),
  useImage: () => ({}),
  drawAsImage: (...args: unknown[]) => mockDraw(...args),
  ImageFormat: { PNG: 4 },
}));
jest.mock('@/lib/share-card-image', () => ({
  SHARE_CARD_FONTS: { verse: 'PP Editorial New', label: 'Inter' },
  buildShareCard: (options: unknown) => options,
}));
jest.mock('expo-image', () => ({ Image: () => null }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: async () => true, shareAsync: (...args: unknown[]) => mockShare(...args) }));
jest.mock('expo-media-library', () => ({ requestPermissionsAsync: () => mockPermission(), createAssetAsync: jest.fn() }));
jest.mock('expo-file-system/legacy', () => ({ cacheDirectory: 'file:///cache/', writeAsStringAsync: jest.fn(async () => {}), EncodingType: { Base64: 'base64' } }));
jest.mock('@/lib/mmkv-storage', () => ({ mmkvStorage: { getItem: (k: string) => mockStore.get(k) ?? null, setItem: (k: string, v: string) => { mockStore.set(k, v); } } }));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ isDark: false, colors: jest.requireActual('@/constants/colors').LightColors }), AlwaysDarkTheme: ({ children }: { children: React.ReactNode }) => children }));
jest.mock('@/hooks/usePremiumAccessPolicy', () => ({ usePremiumAccessPolicy: () => ({}) }));
jest.mock('@/lib/premium-access-helpers', () => ({ canUsePremiumFeature: () => mockPremium }));

import ShareCardScreen from '@/app/share-card';

beforeEach(() => {
  mockStore.clear();
  mockPremium = true;
  mockParams = { text: 'Be still, and know that I am God.', reference: 'Psalm 46:10', translation: 'BSB', type: 'verse' };
  mockDraw.mockReset().mockResolvedValue({ encodeToBase64: () => 'png' });
  mockShare.mockReset().mockResolvedValue(undefined);
  mockPermission.mockReset().mockResolvedValue({ status: 'granted' });
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});

describe('share card', () => {
  it('names the page for a verse and for words from a reading', () => {
    const { rerender } = render(<ShareCardScreen />);
    expect(screen.getByText('Share this verse')).toBeTruthy();
    mockParams = { text: 'Trust grows slowly.', reference: 'The Middle Hour' };
    rerender(<ShareCardScreen />);
    expect(screen.getByText('Share these words')).toBeTruthy();
  });

  it('remembers the chosen background and draws the image with it', async () => {
    const first = render(<ShareCardScreen />);
    fireEvent.press(screen.getByLabelText('Forest background'));
    first.unmount();
    render(<ShareCardScreen />);
    expect(screen.getByLabelText('Forest background').props.accessibilityState).toMatchObject({ checked: true });
    await act(async () => { fireEvent.press(screen.getByLabelText('Share image')); });
    expect(mockDraw.mock.calls[0][0]).toMatchObject({ reference: 'Psalm 46:10', ink: { background: '#0D1A0D' } });
    expect(mockDraw.mock.calls[0][1]).toEqual({ width: 1080, height: 1920 });
    expect(mockShare).toHaveBeenCalledTimes(1);
  });

  it('falls back to a free background when premium has ended', () => {
    mockStore.set('unfold.share-card-theme.v1', 'forest');
    mockPremium = false;
    render(<ShareCardScreen />);
    expect(screen.getByLabelText('Cream background').props.accessibilityState).toMatchObject({ checked: true });
    expect(screen.getByLabelText('Forest background, premium').props.accessibilityHint).toBe('Opens the premium plans');
  });

  it('offers Settings when Photos access is off', async () => {
    mockPermission.mockResolvedValue({ status: 'denied' });
    const open = jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined);
    render(<ShareCardScreen />);
    await act(async () => { fireEvent.press(screen.getByLabelText('Save image')); });
    const [title, , buttons] = (Alert.alert as jest.Mock).mock.calls[0];
    expect(title).toBe('Allow access to Photos');
    buttons.find((b: { text: string }) => b.text === 'Open Settings').onPress();
    expect(open).toHaveBeenCalled();
    expect(mockDraw).not.toHaveBeenCalled();
  });
});
