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
  Canvas: () => null,
  Group: () => null,
  useFonts: () => ({}),
  useImage: () => ({}),
  drawAsImage: (...args: unknown[]) => mockDraw(...args),
  ImageFormat: { PNG: 4 },
}));
jest.mock('@/lib/share-card-image', () => ({
  SHARE_CARD_FONTS: { verse: 'PP Editorial New', label: 'Inter' },
  buildShareCard: (options: unknown) => options,
  ShareCardBackground: () => null,
}));
jest.mock('expo-sharing', () => ({ isAvailableAsync: async () => true, shareAsync: (...args: unknown[]) => mockShare(...args) }));
jest.mock('expo-media-library', () => ({ requestPermissionsAsync: () => mockPermission(), createAssetAsync: jest.fn() }));
jest.mock('expo-file-system/legacy', () => ({ cacheDirectory: 'file:///cache/', writeAsStringAsync: jest.fn(async () => {}), EncodingType: { Base64: 'base64' } }));
jest.mock('@/lib/mmkv-storage', () => ({ mmkvStorage: { getItem: (k: string) => mockStore.get(k) ?? null, setItem: (k: string, v: string) => { mockStore.set(k, v); } } }));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ isDark: false, colors: jest.requireActual('@/constants/colors').LightColors }), AlwaysDarkTheme: ({ children }: { children: React.ReactNode }) => children }));
jest.mock('@/hooks/usePremiumAccessPolicy', () => ({ usePremiumAccessPolicy: () => ({}) }));
jest.mock('@/lib/premium-access-helpers', () => ({ canUsePremiumFeature: () => mockPremium }));

import ShareCardScreen, { CARD_THEMES, cardInks } from '@/app/share-card';
import { VERSE_CARD } from '@/constants/palettes';
import { SKY_FALLOFF, SHARE_CARD, lightLayers, placeShareCard } from '@/lib/share-card-layout';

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
    await act(async () => { fireEvent.press(screen.getByLabelText('Share')); });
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
    await act(async () => { fireEvent.press(screen.getByLabelText('Save')); });
    const [title, , buttons] = (Alert.alert as jest.Mock).mock.calls[0];
    expect(title).toBe('Photos access is off');
    buttons.find((b: { text: string }) => b.text === 'Open Settings').onPress();
    expect(open).toHaveBeenCalled();
    expect(mockDraw).not.toHaveBeenCalled();
  });
});

describe('words in the light', () => {
  type Rgb = [number, number, number];
  const rgb = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
  const over = (top: Rgb, share: number, under: Rgb) => under.map((c, i) => c + (top[i] - c) * share) as Rgb;
  const luminance = (c: Rgb) => {
    const [r, g, b] = c.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a: Rgb, b: Rgb) => {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  };
  const inkOn = (ink: string, page: Rgb) => {
    const [r, g, b, a] = ink.match(/[\d.]+/g)!.map(Number);
    return over([r, g, b], a, page);
  };
  const falloff = (t: number) => {
    if (t >= 1) return 0;
    const i = Math.floor(t * (SKY_FALLOFF.length - 1));
    const [from, to] = [SKY_FALLOFF[i], SKY_FALLOFF[i + 1]];
    return from.share + ((t - from.at) / (to.at - from.at)) * (to.share - from.share);
  };

  it.each(CARD_THEMES.map((theme) => [theme.name, theme] as const))('%s keeps every word readable', (_name, { id, light }) => {
    const ink = cardInks(VERSE_CARD[id]);
    const pageAt = (x: number, y: number, verseY: number) => lightLayers(light, verseY).reduce<Rgb>(
      (page, layer) => over(rgb(layer.color), layer.strength * falloff(Math.hypot(x - layer.x, (y - layer.y) / light.rise) / layer.radius), page),
      rgb(VERSE_CARD[id]),
    );
    for (const verseHeight of [150, 400, 700, 1100]) {
      const at = placeShareCard({ verseHeight, hasReference: true, hasTranslation: true });
      for (let x = SHARE_CARD.insetX; x <= SHARE_CARD.width - SHARE_CARD.insetX; x += 40) {
        for (let y = at.verseY; y < SHARE_CARD.height - SHARE_CARD.insetBottom; y += 40) {
          const page = pageAt(x, y, at.verseY);
          expect(contrast(inkOn(y < at.translationY ? ink.text : ink.subtle, page), page)).toBeGreaterThanOrEqual(4.5);
        }
      }
    }
  });
});
