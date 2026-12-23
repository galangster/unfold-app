import React from 'react';
import { StyleSheet } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { AppearanceSection } from '../AppearanceSection';
import { pressableAncestor } from '@/lib/__tests__/fixtures/pressable-ancestor';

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
    FadeIn: { duration: () => ({ easing: () => undefined }) },
    useReducedMotion: () => true,
    Easing: { bezier: () => (value: number) => value,
      out: jest.fn((value) => value),
      in: jest.fn((value) => value),
      inOut: jest.fn((value) => value),
      cubic: 'cubic',
    },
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

jest.mock('@/lib/store', () => ({
  ACCENT_THEMES: [{ id: 'gold', name: 'Gold', dark: '#C8A55C', light: '#7F662D' }],
  READING_FONTS: [
    { id: 'source-serif', name: 'Source Serif', preview: 'Classic & warm', regular: 'SourceSerifPro_400Regular' },
    { id: 'garamond', name: 'Garamond', preview: 'Elegant & timeless', regular: 'EBGaramond_400Regular' },
  ],
  useUnfoldStore: (selector: (state: { user: typeof mockAppearanceState.user; updateUser: typeof mockAppearanceState.updateUser }) => unknown) =>
    selector({ user: mockAppearanceState.user, updateUser: mockAppearanceState.updateUser }),
}));

jest.mock('@/hooks/usePremiumAccessPolicy', () => ({
  usePremiumAccessPolicy: () => mockAppearanceState.premium,
}));

jest.mock('@/lib/reading-fonts-loader', () => ({
  loadAllReadingFonts: jest.fn(async () => undefined),
  loadReadingFont: jest.fn(async () => undefined),
}));

function createSection() {
  let tree: { root: any; toJSON: () => unknown; unmount: () => void };
  act(() => {
    tree = renderer.create(<AppearanceSection onPremiumFeature={jest.fn()} />);
  });
  act(() => {
    tree.root.findByProps({ testID: 'appearance-preference-card' }).props.onLayout({
      nativeEvent: {
        layout: {
          x: 0,
          y: 0,
          width: mockAppearanceState.window.width - 48,
          height: 240,
        },
      },
    });
  });
  return tree!;
}

function flatten(style: unknown) {
  return StyleSheet.flatten(style) as Record<string, unknown>;
}

function labelNode(tree: { root: any }, label: string) {
  return tree.root.findAllByType(Text).find((node: { props: { children?: unknown } }) => node.props.children === label);
}

function chipRowStyle(tree: { root: any }, label: string) {
  // label, its text block, the icon and text, then the row
  let node = labelNode(tree, label).parent;
  while (node && flatten(node.props.style)?.padding === undefined) node = node.parent;
  return flatten(node.props.style);
}

describe('AppearanceSection preference rows', () => {
  beforeEach(() => {
    mockAppearanceState.user = {
      themeMode: 'dark',
      fontSize: 'medium',
      readingFont: 'source-serif',
      accentTheme: 'gold',
    };
    mockAppearanceState.updateUser.mockReset();
    mockAppearanceState.premium = 'granted';
    mockAppearanceState.window = { width: 402, height: 874, scale: 3, fontScale: 1 };
  });

  it('stacks preference chips until the card reports its measured width', () => {
    let tree: { root: any };
    act(() => {
      tree = renderer.create(<AppearanceSection onPremiumFeature={jest.fn()} />);
    });
    expect(chipRowStyle(tree!, 'Theme').flexDirection).toBe('column');
  });

  it('renders complete Theme, Reading font, and Text size labels at 402pt default text', () => {
    const tree = createSection();
    expect(labelNode(tree, 'Theme').props.children).toBe('Theme');
    expect(labelNode(tree, 'Reading font').props.children).toBe('Reading font');
    expect(labelNode(tree, 'Text size').props.children).toBe('Text size');
    expect(labelNode(tree, 'Source Serif').props.children).toBe('Source Serif');
    expect(labelNode(tree, 'Theme').props.numberOfLines).toBeUndefined();
    expect(labelNode(tree, 'Text size').props.numberOfLines).toBeUndefined();
    expect(chipRowStyle(tree, 'Theme').flexDirection).toBe('row');
    expect(chipRowStyle(tree, 'Text size').flexDirection).toBe('row');
  });

  it('keeps theme and font-size selection wired, including chip accessibility state', () => {
    const tree = createSection();
    const dark = tree.root.findByProps({ accessibilityLabel: 'Dark theme' });
    const smaller = tree.root.findByProps({ accessibilityLabel: 'Decrease text size' });
    expect(dark.props.accessibilityRole).toBe('button');
    expect(dark.props.accessibilityState).toEqual({ selected: true });
    expect(smaller.props.accessibilityRole).toBe('button');
    expect(smaller.props.accessibilityValue).toEqual({ text: '17 points' });
    expect(smaller.props.accessibilityState).toEqual({ disabled: false });

    act(() => {
      tree.root.findByProps({ accessibilityLabel: 'Light theme' }).props.onPress();
      tree.root.findByProps({ accessibilityLabel: 'Increase text size' }).props.onPress();
    });

    expect(mockAppearanceState.updateUser).toHaveBeenCalledWith({ themeMode: 'light' });
    expect(mockAppearanceState.updateUser).toHaveBeenCalledWith({ fontSize: 'large' });
  });

  it('opens the family selector and writes the chosen reading font when premium', () => {
    const { loadReadingFont } = jest.requireMock('@/lib/reading-fonts-loader');
    const tree = createSection();
    const toggle = tree.root.findByProps({ accessibilityLabel: 'Reading font' });
    expect(toggle.props.accessibilityRole).toBe('button');
    expect(toggle.props.accessibilityState).toEqual({ disabled: false, expanded: false });

    act(() => {
      toggle.props.onPress();
    });

    expect(tree.root.findByProps({ accessibilityLabel: 'Reading font' }).props.accessibilityState).toEqual({
      disabled: false,
      expanded: true,
    });
    const garamond = tree.root.findAllByType(Text).find((node: { props: { children?: unknown } }) => node.props.children === 'Garamond');
    expect(garamond).toBeTruthy();

    act(() => {
      pressableAncestor(garamond).props.onPress();
    });

    expect(loadReadingFont).toHaveBeenCalledWith('garamond');
    expect(mockAppearanceState.updateUser).toHaveBeenCalledWith({ readingFont: 'garamond' });
  });

  it('routes a locked family tap to the premium handler and does not write the font', () => {
    mockAppearanceState.premium = 'denied';
    const onPremiumFeature = jest.fn();
    let tree: { root: any };
    act(() => {
      tree = renderer.create(<AppearanceSection onPremiumFeature={onPremiumFeature} />);
    });

    act(() => {
      tree.root.findByProps({ accessibilityLabel: 'Reading font' }).props.onPress();
    });
    const garamond = tree!.root.findAllByType(Text).find((node: { props: { children?: unknown } }) => node.props.children === 'Garamond');
    act(() => {
      pressableAncestor(garamond).props.onPress();
    });

    expect(onPremiumFeature).toHaveBeenCalledWith('font');
    expect(mockAppearanceState.updateUser).not.toHaveBeenCalled();
  });

  it('names the current theme, accent and font in the same place as every other row', () => {
    const tree = createSection();
    const detailStyle = flatten(labelNode(tree, 'Source Serif').props.style);
    for (const detail of ['Dark', 'Gold']) {
      expect(flatten(labelNode(tree, detail).props.style)).toEqual(detailStyle);
    }
    expect(flatten(labelNode(tree, 'Theme').props.style).fontSize).toBe(
      flatten(labelNode(tree, 'Reading font').props.style).fontSize,
    );
  });

  it('tells VoiceOver that accent colors need Premium, and opens the offer', () => {
    mockAppearanceState.premium = 'denied';
    const onPremiumFeature = jest.fn();
    let tree: { root: any };
    act(() => {
      tree = renderer.create(<AppearanceSection onPremiumFeature={onPremiumFeature} />);
    });
    const row = tree!.root.findByProps({ accessibilityLabel: 'Accent colors' });
    expect(row.props.accessibilityHint).toBe('Needs Premium');
    act(() => row.props.onPress());
    expect(onPremiumFeature).toHaveBeenCalledWith('theme');
  });

  it('moves the controls under their labels on a 320pt window and at large text, and lets labels wrap', () => {
    for (const { width, fontScale } of [
      { width: 320, fontScale: 1 },
      { width: 320, fontScale: 3 },
      { width: 375, fontScale: 3 },
      { width: 402, fontScale: 3 },
    ]) {
      mockAppearanceState.window = { width, height: 874, scale: 3, fontScale };
      const tree = createSection();
      for (const label of ['Theme', 'Text size']) {
        expect(chipRowStyle(tree, label).flexDirection).toBe('column');
        expect(labelNode(tree, label).props.numberOfLines).toBeUndefined();
      }
      act(() => {
        tree.unmount();
      });
    }
  });
});
