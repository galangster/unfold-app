import React from 'react';
import { Dimensions } from 'react-native';
import renderer, { act } from 'react-test-renderer';

const { LightWords } = jest.requireActual('../LightWords') as typeof import('../LightWords');

jest.mock('react-native-reanimated', () => {
  const { Text, View, Easing } = jest.requireActual('react-native');
  return {
    __esModule: true,
    default: { Text, View, createAnimatedComponent: (part: unknown) => part },
    Easing,
    cancelAnimation: jest.fn(),
    interpolate: (at: number, [from, to]: number[]) => Math.min(1, Math.max(0, (at - from) / (to - from))),
    interpolateColor: (_at: number, _from: unknown, to: string[]) => to[0],
    useAnimatedStyle: (read: () => object) => read(),
    useSharedValue: (value: number) => jest.requireActual('react').useRef({ value }).current,
    withDelay: (_after: number, value: unknown) => value,
    withTiming: (value: unknown) => value,
  };
});
let mockReduced = false;
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ colors: jest.requireActual('@/constants/colors').DarkColors }) }));
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ reducedMotion: mockReduced }) }));

const TEXT = 'Ever open your Bible and not know where to start?';
type Tree = renderer.ReactTestRenderer;
const heading = (tree: Tree) => tree.root.findAll((node) => (node.type as unknown) === 'Text' && node.props.accessibilityLabel === TEXT);

beforeEach(() => { jest.useFakeTimers(); mockReduced = false; });
afterEach(() => jest.useRealTimers());

// 1.1.18 release smoke (F04): VoiceOver spelled the opening out piece by piece.
it('is one heading for VoiceOver while its words still come up', () => {
  let tree!: Tree;
  act(() => { tree = renderer.create(<LightWords text={TEXT} header />); });
  expect(heading(tree)).toHaveLength(1);
  expect(heading(tree)[0].props).toMatchObject({ accessible: true, accessibilityRole: 'header' });
  act(() => tree.unmount());
});

it('says when the last word can be read, and then is plain text', () => {
  const onArrive = jest.fn();
  let tree!: Tree;
  act(() => { tree = renderer.create(<LightWords text={TEXT} delay={200} onArrive={onArrive} />); });
  act(() => { jest.advanceTimersByTime(300); });
  expect(onArrive).not.toHaveBeenCalled();
  act(() => { jest.advanceTimersByTime(8000); });
  expect(onArrive).toHaveBeenCalledTimes(1);
  expect(heading(tree)[0].props.children).toBe(TEXT);
  act(() => tree.unmount());
});

it('is all there at once with Reduce Motion', () => {
  mockReduced = true;
  const onArrive = jest.fn();
  let tree!: Tree;
  act(() => { tree = renderer.create(<LightWords text={TEXT} gold="Unfold" delay={900} onArrive={onArrive} />); });
  expect(onArrive).toHaveBeenCalledTimes(1);
  expect(heading(tree)[0].props.children).toBe(TEXT);
  act(() => tree.unmount());
});

it('keeps a last word company only where both are sure to fit', () => {
  mockReduced = true;
  const before = { window: Dimensions.get('window'), screen: Dimensions.get('screen') };
  const said = (text: string, fontScale: number) => {
    Dimensions.set({ ...before, window: { ...before.window, fontScale } });
    let tree!: Tree;
    act(() => { tree = renderer.create(<LightWords text={text} />); });
    const { children } = tree.root.findAll((node) => (node.type as unknown) === 'Text' && node.props.accessibilityLabel === text)[0].props;
    act(() => tree.unmount());
    return children;
  };
  expect(said('Thirty-one thousand verses.', 1)).toBe('Thirty-one thousand\u00a0verses.');
  expect(said('Thirty-one thousand verses.', 1.79)).toBe('Thirty-one thousand verses.');
  expect(said('The Extraordinary Compassion', 1)).toBe('The Extraordinary Compassion');
  Dimensions.set(before);
});
