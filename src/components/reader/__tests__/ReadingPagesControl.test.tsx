import renderer, { act } from 'react-test-renderer';
import { ReadingPagesControl } from '../ReadingPagesControl';
import type { ReadingPagesChoice } from '@/lib/reading-pages';

jest.mock('react-native-reanimated', () => {
  const { View } = require('react-native');
  return {
    __esModule: true,
    default: { View, createAnimatedComponent: (part: unknown) => part },
    Easing: new Proxy({}, { get: () => () => (value: number) => value }),
    useAnimatedStyle: (make: () => unknown) => make(),
    useReducedMotion: () => true,
    useSharedValue: (value: unknown) => ({ value }),
    withTiming: (to: unknown) => to,
  };
});
const mockWindow = { width: 834, height: 1210, insetTop: 24, insetBottom: 20 };
jest.mock('@/hooks/useAdaptiveLayout', () => ({
  useAdaptiveLayout: () => jest.requireActual('@/lib/adaptive-layout').resolveAdaptiveLayout(mockWindow),
}));
const mockSetReadingPages = jest.fn();
const mockReadingPages: ReadingPagesChoice = { upright: 'one', sideways: 'reading-first' };
jest.mock('@/lib/store', () => ({
  useUnfoldStore: (select: (state: unknown) => unknown) => select({ readingPages: mockReadingPages, setReadingPages: mockSetReadingPages }),
}));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ isDark: true, colors: new Proxy({}, { get: () => '#888888' }) }) }));

function choices(window: Partial<typeof mockWindow>, hasReflection?: boolean) {
  Object.assign(mockWindow, window);
  let tree!: renderer.ReactTestRenderer;
  act(() => { tree = renderer.create(<ReadingPagesControl hasReflection={hasReflection} />); });
  const buttons = tree.root.findAll((node) => node.props.accessibilityRole === 'button' && typeof node.props.onPress === 'function')
    .filter((node, index, all) => all.findIndex((other) => other.props.testID === node.props.testID) === index);
  return { tree, buttons, names: buttons.map((button) => button.props.accessibilityLabel) };
}

describe('ReadingPagesControl', () => {
  beforeEach(() => mockSetReadingPages.mockClear());

  it('offers one page, or the reading above or below, held upright', () => {
    const { buttons, names } = choices({ width: 834, height: 1210 });
    expect(names).toEqual(['One page', 'Reading on top', 'Reading below']);
    expect(buttons.map((button) => button.props.accessibilityState.selected)).toEqual([true, false, false]);
    act(() => buttons[2].props.onPress());
    expect(mockSetReadingPages).toHaveBeenCalledWith('upright', 'reading-second');
  });

  it('offers one page, or the reading left or right, held sideways', () => {
    const { buttons, names } = choices({ width: 951, height: 669 });
    expect(names).toEqual(['One page', 'Reading on the left', 'Reading on the right']);
    expect(buttons.map((button) => button.props.accessibilityState.selected)).toEqual([false, true, false]);
    act(() => buttons[0].props.onPress());
    expect(mockSetReadingPages).toHaveBeenCalledWith('sideways', 'one');
  });

  it('says why an upright day without a reflection stays one page', () => {
    const words = (window: Partial<typeof mockWindow>, hasReflection: boolean) => JSON.stringify(choices(window, hasReflection).tree.toJSON());
    expect(words({ width: 834, height: 1210 }, false)).toContain('no reflection to set beside it');
    expect(words({ width: 834, height: 1210 }, true)).toContain('Sideways has its own choice');
    expect(words({ width: 1210, height: 834 }, false)).toContain('Upright has its own choice');
  });

  it('stays away on a phone, which has one page', () => {
    expect(choices({ width: 390, height: 844 }).tree.toJSON()).toBeNull();
  });
});
