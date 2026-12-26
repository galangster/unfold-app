import type { ReactNode } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { StyleSheet, View } from 'react-native';
import { SKY_FIGURES } from '@/lib/sky-figures';

const mockHow = jest.fn();
jest.mock('react-native-reanimated', () => {
  const { useRef } = jest.requireActual<typeof import('react')>('react');
  return {
    __esModule: true,
    default: { View: 'AnimatedView' },
    Easing: { bezier: () => 0, inOut: () => 0, out: () => 0, sin: 0, linear: 0 },
    ReduceMotion: { Never: 'never' },
    cancelAnimation: () => undefined,
    useAnimatedStyle: (work: () => object) => work(),
    useSharedValue: (value: unknown) => useRef({ value }).current,
    withTiming: (to: unknown, how: object) => { mockHow(how); return to; },
  };
});
jest.mock('react-native-svg', () => ({
  __esModule: true, default: 'Svg', Circle: 'Circle', Defs: 'Defs', Line: 'Line', LinearGradient: 'LinearGradient', Path: 'Path', RadialGradient: 'RadialGradient', Rect: 'Rect', Stop: 'Stop',
}));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ isDark: true, colors: { accent: 'gold', text: 'white', background: 'black' } }) }));
jest.mock('@/components/light/useLight', () => ({ useLight: () => ({ light: 'gold', mode: 'dark' }) }));
jest.mock('@/components/light/LightPool', () => ({ LightPool: 'LightPool' }));
const { DaySky } = jest.requireActual<typeof import('@/components/light/DaySky')>('@/components/light/DaySky');

let tree: ReactTestRenderer;
const sky = (open: boolean, land: ReactNode, dawn: 'rests' | 'waits') => (
  <DaySky width={390} height={300} figure={SKY_FIGURES[0]} kept={[true, false]} dawn={dawn} open={open}>{land}</DaySky>
);
/** How much of the last light there is in the frame just drawn. */
const lit = () => {
  const light = tree.root.find((node) => (node.type as unknown) === 'AnimatedView' && node.props.testID === 'last-light');
  return (StyleSheet.flatten(light.props.style) as { opacity: number }).opacity;
};
const first = (open: boolean, land: ReactNode = <View />) => {
  act(() => { tree = create(sky(open, land, 'rests')); });
  return lit();
};
const then = (open: boolean, land: ReactNode, dawn: 'rests' | 'waits') => {
  // Drawn twice, since the effect sets the light after the first.
  act(() => tree.update(sky(open, land, dawn)));
  act(() => tree.update(sky(open, land, dawn)));
  return lit();
};
afterEach(() => act(() => tree.unmount()));

it('waits for the land that is to stand in front of it', () => {
  expect(first(true)).toBe(0);
  // Skipped under Reduce Motion, it would show before the land again.
  expect(mockHow).toHaveBeenLastCalledWith(expect.objectContaining({ reduceMotion: 'never' }));
});

it('stays down while there is no land yet', () => {
  mockHow.mockClear();
  expect(first(true, null)).toBe(0);
  expect(mockHow).not.toHaveBeenCalled();
});

it('comes up once the land is there', () => {
  act(() => { tree = create(sky(true, null, 'waits')); });
  expect(then(true, null, 'waits')).toBe(0);
  expect(then(true, <View />, 'waits')).toBe(1);
});

it('goes down again when the land is taken away', () => {
  first(true);
  expect(then(true, <View />, 'rests')).toBe(1);
  expect(then(true, null, 'waits')).toBe(0);
});

it('is there at once under a horizon of its own', () => {
  expect(first(false)).toBe(1);
});
