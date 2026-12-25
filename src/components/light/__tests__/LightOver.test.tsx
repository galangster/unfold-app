import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { StyleSheet } from 'react-native';

jest.mock('react-native-reanimated', () => {
  const { useRef } = jest.requireActual<typeof import('react')>('react');
  return {
    __esModule: true,
    default: { View: 'AnimatedView' },
    Easing: { bezier: () => 0, inOut: () => 0, out: () => 0, sin: 0, linear: 0 },
    cancelAnimation: () => undefined,
    useAnimatedStyle: (work: () => object) => work(),
    useSharedValue: (value: unknown) => useRef({ value }).current,
    withDelay: (_wait: number, to: unknown) => to,
    withTiming: (to: unknown) => to,
  };
});
let mockReduced = false;
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ reducedMotion: mockReduced }) }));
jest.mock('@/components/light/LightPool', () => ({ LightPool: 'LightPool' }));
const { LightOver } = jest.requireActual<typeof import('@/components/light/LightOver')>('@/components/light/LightOver');

let tree: ReactTestRenderer;
const show = (playKey: number | null, width = 300, height = 200) => {
  act(() => { tree = create(<LightOver playKey={playKey} color="gold" strength={0.2} />); });
  act(() => { (tree.toJSON() as unknown as { props: { onLayout: (event: object) => void } }).props.onLayout({ nativeEvent: { layout: { width, height } } }); });
};
const pools = () => tree.root.findAll((node) => (node.type as unknown) === 'LightPool');
afterEach(() => { act(() => tree.unmount()); mockReduced = false; });

it('reaches past the words on every side and is cut by nothing', () => {
  show(1);
  expect(pools()[0].props).toMatchObject({ width: 390, height: 380 });
  tree.root.findAll((node) => typeof node.type === 'string')
    .forEach((node) => expect(StyleSheet.flatten(node.props.style)?.overflow).not.toBe('hidden'));
});

it('stays a pool behind one line on a wide page', () => {
  show(1, 700, 40);
  const { width, height } = pools()[0].props as { width: number; height: number };
  expect(height / width).toBeCloseTo(0.45);
});

it('brings nothing without a key, or where nothing may move', () => {
  show(null);
  expect(pools()).toHaveLength(0);
  act(() => tree.unmount());
  mockReduced = true;
  show(1);
  expect(pools()).toHaveLength(0);
});
