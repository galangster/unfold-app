import React from 'react';
import { StyleSheet } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { AppearanceSection } from '../AppearanceSection';

const renderer = jest.requireActual('react-test-renderer');
const { act } = renderer;

const mockAppearanceState = {
  user: {
    themeMode: 'dark' as 'light' | 'dark' | 'system',
    fontSize: 'medium' as 'small' | 'medium' | 'large',
    readingFont: 'source-serif' as 'source-serif' | 'garamond',
    accentTheme: 'gold',
  },
  updateUser: jest.fn(),
  currentDevotionalId: null as string | null,
  devotionals: [] as unknown[],
  readingPages: { upright: 'one', sideways: 'reading-first' },
  premium: 'granted' as 'granted' | 'denied',
  window: { width: 402, height: 874, scale: 3, fontScale: 1 },
};

jest.spyOn(jest.requireActual('react-native'), 'useWindowDimensions').mockImplementation(() => ({
  ...mockAppearanceState.window,
}));

jest.mock('react-native-gesture-handler', () => {
  const { TouchableOpacity } = jest.requireActual('react-native');
  return { TouchableOpacity };
});

jest.mock('react-native-reanimated', () => {
  const { View } = jest.requireActual('react-native');
  return {
    __esModule: true,
    default: { View },
    useReducedMotion: () => true,
    useSharedValue: (value: unknown) => ({ value }),
    useAnimatedStyle: (factory: () => unknown) => factory(),
    withTiming: (value: unknown) => value,
    Easing: { bezier: () => (value: number) => value, out: jest.fn(), in: jest.fn(), inOut: jest.fn() },
  };
});

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(),
  notificationAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: 'light' },
  NotificationFeedbackType: { Warning: 'warning' },
}));

jest.mock('@/components/icons', () =>
  new Proxy({}, { get: (_target, prop) => (typeof prop === 'string' ? prop : undefined) }),
);

jest.mock('@/lib/theme', () => ({
  useTheme: () => ({
    colors: {
      text: '#F5F0EB',
      textMuted: 'rgba(245,240,235,0.6)',
      textSubtle: 'rgba(245,240,235,0.4)',
      background: '#0B0A09',
      buttonBackground: 'rgba(245,240,235,0.08)',
      buttonBackgroundPressed: 'rgba(245,240,235,0.12)',
      border: 'rgba(245,240,235,0.08)',
      inputBackground: '#141210',
      fillSubtle: '#1c1a18',
      fillSelected: '#2a2724',
      accent: '#C8A55C',
    },
    isDark: true,
  }),
}));

jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }) }));
jest.mock('@/lib/useReadingFont', () => ({ useReadingFont: () => ({ body: 'SourceSerifPro_400Regular' }) }));
jest.mock('@/hooks/useReaderScripture', () => ({ useReaderScripture: (_reference: string, text: string) => ({ text }) }));

jest.mock('@/lib/store', () => ({
  ...jest.requireActual('@/lib/reading-size'),
  ACCENT_THEMES: [
    { id: 'gold', name: 'Gold', dark: '#C8A55C', light: '#7F662D' },
    { id: 'ocean', name: 'Ocean', dark: '#5B9BD5', light: '#366794' },
    ...['rose', 'sage', 'plum', 'ember', 'sky'].map((id) => ({ id, name: id, dark: '#5B9BD5', light: '#366794' })),
  ],
  READING_FONTS: [
    { id: 'source-serif', name: 'Source Serif', preview: 'Classic & warm', regular: 'SourceSerifPro_400Regular' },
    { id: 'garamond', name: 'Garamond', preview: 'Elegant & timeless', regular: 'EBGaramond_400Regular' },
  ],
  useUnfoldStore: (selector: (state: unknown) => unknown) => selector(mockAppearanceState),
}));

jest.mock('@/hooks/usePremiumAccessPolicy', () => ({
  usePremiumAccessPolicy: () => mockAppearanceState.premium,
}));

jest.mock('@/lib/reading-fonts-loader', () => ({
  loadAllReadingFonts: jest.fn(async () => undefined),
  loadReadingFont: jest.fn(async () => undefined),
}));

type Tree = { root: any; unmount: () => void };

function createSection(onPremiumFeature = jest.fn()) {
  let tree!: Tree;
  act(() => {
    tree = renderer.create(<AppearanceSection onPremiumFeature={onPremiumFeature} />);
  });
  return tree;
}

const press = (tree: Tree, accessibilityLabel: string) =>
  act(() => tree.root.findByProps({ accessibilityLabel }).props.onPress());

const words = (tree: Tree) => tree.root.findAllByType(Text).map((node: { props: { children?: unknown } }) => node.props.children);

const passageSize = (tree: Tree) => {
  const preview = tree.root.findByProps({ testID: 'page-preview' });
  const passage = preview.findAllByType(Text).find((node: any) => String(node.props.children).startsWith('“'));
  return { text: passage.props.children, size: StyleSheet.flatten(passage.props.style).fontSize };
};

describe('AppearanceSection', () => {
  beforeEach(() => {
    Object.assign(mockAppearanceState, {
      user: { themeMode: 'dark', fontSize: 'medium', readingFont: 'source-serif', accentTheme: 'gold' },
      currentDevotionalId: null,
      devotionals: [],
      premium: 'granted',
    });
    mockAppearanceState.updateUser.mockReset();
  });

  it('shows every choice at once, with the current ones selected', () => {
    const tree = createSection();
    for (const label of ['Text size', 'Theme', 'Reading font', 'Accent', 'Gold']) expect(words(tree)).toContain(label);
    const selected = (label: string) => tree.root.findByProps({ accessibilityLabel: label }).props.accessibilityState;
    expect(selected('Dark theme')).toEqual({ selected: true });
    expect(selected('Light theme')).toEqual({ selected: false });
    expect(selected('Source Serif reading font')).toEqual({ selected: true });
    expect(selected('Gold accent')).toEqual({ checked: true });
    expect(selected('Ocean accent')).toEqual({ checked: false });
  });

  it('writes the theme, text size, font and accent that are chosen', () => {
    const { loadReadingFont } = jest.requireMock('@/lib/reading-fonts-loader');
    const tree = createSection();
    press(tree, 'Light theme');
    press(tree, 'Increase text size');
    press(tree, 'Garamond reading font');
    press(tree, 'Ocean accent');
    expect(mockAppearanceState.updateUser.mock.calls).toEqual([
      [{ themeMode: 'light' }],
      [{ fontSize: 'large' }],
      [{ readingFont: 'garamond' }],
      [{ accentTheme: 'ocean' }],
    ]);
    expect(loadReadingFont).toHaveBeenCalledWith('garamond');
  });

  it('opens the offer for a locked font or accent and changes nothing', () => {
    mockAppearanceState.premium = 'denied';
    const onPremiumFeature = jest.fn();
    const tree = createSection(onPremiumFeature);
    press(tree, 'Garamond reading font, needs Premium');
    press(tree, 'Ocean accent, needs Premium');
    expect(onPremiumFeature.mock.calls).toEqual([['font'], ['theme']]);
    expect(mockAppearanceState.updateUser).not.toHaveBeenCalled();
  });

  it('leaves the free font and accent open to everyone', () => {
    mockAppearanceState.premium = 'denied';
    const onPremiumFeature = jest.fn();
    const tree = createSection(onPremiumFeature);
    press(tree, 'Source Serif reading font');
    press(tree, 'Gold accent');
    expect(onPremiumFeature).not.toHaveBeenCalled();
  });

  it('marks what the app shows once Premium has ended, not the choice it kept', () => {
    mockAppearanceState.premium = 'denied';
    mockAppearanceState.user.readingFont = 'garamond';
    mockAppearanceState.user.accentTheme = 'ocean';
    const tree = createSection();
    const state = (label: string) => tree.root.findByProps({ accessibilityLabel: label }).props.accessibilityState;
    expect(state('Source Serif reading font')).toEqual({ selected: true });
    expect(state('Gold accent')).toEqual({ checked: true });
  });

  it.each([[320, 7, 2], [395, 7, 1]])('gives every accent a full touch target in a row %i wide', (width, count, rows) => {
    const tree = createSection();
    const row = tree.root.findAll((node: any) => node.props.testID === 'accent-row' && node.props.onLayout)[0];
    act(() => row.props.onLayout({ nativeEvent: { layout: { width: width - 80 + 16 } } }));
    const widths = tree.root
      .findAll((node: any) => node.props.accessibilityRole === 'radio' && node.props.onPress && / accent$/.test(node.props.accessibilityLabel))
      .map((node: any) => StyleSheet.flatten(node.props.style)?.width)
      .filter(Boolean);
    expect(widths.length).toBeGreaterThanOrEqual(count);
    expect(Math.min(...widths)).toBeGreaterThanOrEqual(44);
    expect(Math.ceil((count * widths[0]) / (width - 64))).toBe(rows);
  });

  it('previews the passage of the day the reader is on, at their size', () => {
    const passage = 'In the beginning was the Word, and the Word was with God, and the Word was God. He was with God in the beginning. Through Him all things were made, and without Him nothing was made.';
    mockAppearanceState.currentDevotionalId = 'one';
    mockAppearanceState.devotionals = [
      { id: 'one', currentDay: 2, days: [{ dayNumber: 1 }, { dayNumber: 2, scriptureReference: 'John 1:1-3', scriptureText: passage }] },
    ];
    mockAppearanceState.user.fontSize = 'large';
    const tree = createSection();
    expect(words(tree)).toContain('John 1:1-3');
    expect(passageSize(tree)).toEqual({ text: `“${passage}”`, size: 24 });
  });

  it('previews Psalm 23 when there is no reading, or its passage is too short to fill the page', () => {
    expect(words(createSection())).toContain('Psalm 23:1-3 BSB');
    mockAppearanceState.currentDevotionalId = 'one';
    mockAppearanceState.devotionals = [
      { id: 'one', currentDay: 1, days: [{ dayNumber: 1, scriptureReference: 'John 11:35', scriptureText: 'Jesus wept.' }] },
    ];
    expect(words(createSection())).toContain('Psalm 23:1-3 BSB');
  });
});
