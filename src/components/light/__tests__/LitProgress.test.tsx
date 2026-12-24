import renderer, { act } from 'react-test-renderer';
import { StyleSheet } from 'react-native';
import type { LitProgress as Progress } from '../LitProgress';

// jest.setup.js stands in for the light pieces. This is the real one.
const { LitProgress } = jest.requireActual<{ LitProgress: typeof Progress }>('../LitProgress');

let mockReduced = false;
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ reducedMotion: mockReduced }) }));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ isDark: true, colors: jest.requireActual('@/constants/colors').DarkColors }) }));
jest.mock('../LightPool', () => ({ LightPool: () => null }));
jest.mock('react-native-reanimated', () => {
  const { useRef } = jest.requireActual<typeof import('react')>('react');
  return {
    __esModule: true,
    default: { View: jest.requireActual<typeof import('react-native')>('react-native').View },
    Easing: new Proxy({}, { get: () => () => 0 }),
    useSharedValue: (value: number) => useRef({ value }).current,
    useAnimatedStyle: (style: () => object) => style(),
    withDelay: (_ms: number, value: unknown) => value,
    withSequence: (...values: unknown[]) => values[values.length - 1],
    withTiming: jest.fn((value: unknown) => value),
  };
});
const { withTiming } = jest.requireMock('react-native-reanimated');

function shifts(tree: renderer.ReactTestRenderer) {
  return tree.root.findAll((node) => (node.type as unknown) === 'View' && StyleSheet.flatten(node.props.style)?.transform !== undefined)
    .map((node) => StyleSheet.flatten(node.props.style).transform[0].translateX);
}

function draw(value: number) {
  let tree!: renderer.ReactTestRenderer;
  act(() => { tree = renderer.create(<LitProgress value={value} />); });
  act(() => tree.root.findAll((node) => typeof node.props.onLayout === 'function')[0].props.onLayout({ nativeEvent: { layout: { width: 400 } } }));
  return tree;
}

describe('LitProgress', () => {
  beforeEach(() => { mockReduced = false; jest.clearAllMocks(); });

  it('ends the line, and centers its light, at the share that is done', () => {
    const [tip, line] = shifts(draw(0.25));
    expect(tip).toBe(100 - 36);
    expect(line).toBe(-300);
  });

  it('flares only when it moves', () => {
    const tree = draw(0.25);
    expect(withTiming).not.toHaveBeenCalled();
    act(() => tree.update(<LitProgress value={0.5} />));
    // One move for the line, then the light coming up and settling.
    expect(jest.mocked(withTiming).mock.calls.map(([to]: unknown[]) => to)).toEqual([0.5, 1, 0.45]);
  });

  it('goes straight there under Reduce Motion', () => {
    mockReduced = true;
    const tree = draw(0.25);
    act(() => tree.update(<LitProgress value={1} />));
    act(() => tree.update(<LitProgress value={1} />));
    expect(shifts(tree)[1]).toBeCloseTo(0);
    expect(withTiming).not.toHaveBeenCalled();
  });
});
