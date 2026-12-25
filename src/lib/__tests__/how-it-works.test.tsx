import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { ScrollView } from 'react-native';
import HowItWorksScreen from '@/app/how-it-works';
import { TOUR_PAGES } from '@/components/onboarding/Tour';

const mockReplace = jest.fn();
const mockBack = jest.fn();
let mockSetUp = false;
let mockFontScale = 1;
let mockSwipe: (event: { translationX: number }) => void = () => {};

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 390, height: 844, scale: 3, fontScale: mockFontScale }),
}));
jest.mock('react-native-reanimated', () => {
  const arrival = { duration: () => arrival, easing: () => arrival, delay: () => arrival };
  return {
    __esModule: true,
    default: { View: jest.requireActual('react-native').View },
    Easing: { bezier: () => 'bezier', cubic: 'cubic', in: () => 'in', inOut: () => 'inOut', out: () => 'out' },
    FadeIn: arrival,
    FadeOut: arrival,
    runOnJS: (fn: (...args: unknown[]) => unknown) => fn,
  };
});
jest.mock('@/lib/theme', () => ({
  AlwaysDarkTheme: ({ children }: { children: React.ReactNode }) => children,
  useTheme: () => ({ colors: jest.requireActual('@/constants/colors').DarkColors, isDark: true }),
}));
jest.mock('@/hooks/useGuardedBack', () => ({ useGuardedBack: () => mockBack }));
jest.mock('@/lib/store', () => ({ useUnfoldStore: (pick: (state: unknown) => unknown) => pick({ user: { hasCompletedOnboarding: mockSetUp } }) }));
jest.mock('expo-router', () => ({ useRouter: () => ({ replace: mockReplace }) }));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: jest.requireActual('react-native').View }));
jest.mock('react-native-gesture-handler', () => ({
  TouchableOpacity: jest.requireActual('react-native').TouchableOpacity,
  GestureDetector: ({ children }: { children: React.ReactNode }) => children,
  Gesture: {
    Pan: () => {
      const gesture = {
        activeOffsetX: () => gesture,
        failOffsetY: () => gesture,
        onEnd: (end: typeof mockSwipe) => { mockSwipe = end; return gesture; },
      };
      return gesture;
    },
  },
}));
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ reducedMotion: true }) }));
jest.mock('@/components/light/LinesToCome', () => ({ LinesToCome: () => null }));

const open = () => {
  let tree!: renderer.ReactTestRenderer;
  act(() => { tree = renderer.create(<HowItWorksScreen />); });
  const button = (label: string) => tree.root.findAll(
    (node) => node.props.accessibilityLabel === label && typeof node.props.onPress === 'function',
  )[0];
  return {
    press: (label: string) => act(() => { button(label).props.onPress(); }),
    has: (label: string) => button(label) !== undefined,
    at: (step: number) => expect(tree.root.findByProps({ accessibilityLabel: `Step ${step} of ${TOUR_PAGES.length}` })).toBeDefined(),
  };
};

beforeEach(() => { mockReplace.mockClear(); mockBack.mockClear(); mockSetUp = false; });

it('goes through the pages and on to setting up', () => {
  const page = open();
  page.at(1);
  expect(page.has('Go back')).toBe(false);
  page.press('Continue');
  page.at(2);
  page.press('Go back');
  page.at(1);
  page.press('Continue');
  page.press('Continue');
  page.at(TOUR_PAGES.length);
  expect(mockReplace).not.toHaveBeenCalled();
  page.press('Get started');
  expect(mockReplace).toHaveBeenCalledWith('/onboarding');
});

it('turns with a swipe, and stops at both ends', () => {
  const page = open();
  act(() => mockSwipe({ translationX: 80 }));
  page.at(1);
  act(() => mockSwipe({ translationX: -30 }));
  page.at(1);
  for (let turn = 0; turn < TOUR_PAGES.length + 1; turn += 1) act(() => mockSwipe({ translationX: -80 }));
  page.at(TOUR_PAGES.length);
});

it('can be skipped from the first page', () => {
  open().press('Skip introduction');
  expect(mockReplace).toHaveBeenCalledWith('/onboarding');
});

it('takes a reader who is set up back to where they were', () => {
  mockSetUp = true;
  const page = open();
  expect(page.has('Skip introduction')).toBe(false);
  page.press('Close');
  expect(mockBack).toHaveBeenCalledTimes(1);
  page.press('Continue');
  page.press('Continue');
  page.press('Done');
  expect(mockBack).toHaveBeenCalledTimes(2);
  expect(mockReplace).not.toHaveBeenCalled();
});

it('starts the words over at a new text size, on the same page', () => {
  let tree!: renderer.ReactTestRenderer;
  act(() => { tree = renderer.create(<HowItWorksScreen />); });
  act(() => mockSwipe({ translationX: -80 }));
  const words = () => tree.root.findAll((node) => node.type === ('Text' as never) && node.props.children === TOUR_PAGES[1].body)[0];
  const before = words();
  const scroll = tree.root.findByType(ScrollView);
  mockFontScale = 2;
  act(() => { tree.update(<HowItWorksScreen />); });
  mockFontScale = 1;
  expect(words()).toBeDefined();
  expect(words()).not.toBe(before);
  expect(tree.root.findByType(ScrollView)).toBe(scroll);
});
