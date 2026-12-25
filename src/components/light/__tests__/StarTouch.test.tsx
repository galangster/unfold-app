import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { transformSync } from '@babel/core';
import { StyleSheet } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import type { StarDay } from '@/lib/star-days';

// jest.setup.js stands in for the light pieces. This is the real one.
const { StarTouch, nearestStar } = jest.requireActual<typeof import('../StarTouch')>('../StarTouch');

const mockGestures: Record<string, Record<string, (event: { x: number; y: number; translationX?: number; translationY?: number }) => void>> = {};
let mockReader = false;
const mockTouch = { soft: jest.fn(), select: jest.fn() };
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ reducedMotion: false, entering: () => undefined, exiting: () => undefined }) }));
jest.mock('@/lib/haptics', () => ({ Touch: { soft: () => mockTouch.soft(), select: () => mockTouch.select() } }));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ isDark: true, colors: jest.requireActual('@/constants/colors').DarkColors }) }));
jest.mock('@/lib/arrive', () => ({ Arrive: { page: () => undefined }, Leave: { quick: () => undefined } }));
jest.mock('react-native-reanimated', () => {
  const { useRef } = require('react');
  const curve = () => (t: number) => t;
  return {
    __esModule: true,
    default: { View: require('react-native').View },
    Easing: { bezier: curve, inOut: curve, out: curve, in: curve, ease: curve(), quad: curve(), linear: curve(), cubic: curve(), sin: curve() },
    runOnJS: (fn: unknown) => fn,
    useSharedValue: (value: unknown) => useRef({ value }).current,
    useAnimatedStyle: (style: () => object) => style(),
    withTiming: (to: unknown) => to,
  };
});
jest.mock('../useLight', () => ({ useLight: () => ({ light: '#FFFFFF' }) }));
jest.mock('@/hooks/useScreenReaderEnabled', () => ({ useScreenReaderEnabled: () => mockReader }));
jest.mock('../LightPool', () => ({ LightPool: () => null }));
jest.mock('react-native-svg', () => ({ __esModule: true, default: 'Svg', Line: 'Line' }));
jest.mock('react-native-gesture-handler', () => {
  const gesture = (name: string) => () => {
    mockGestures[name] = {};
    const chain: object = new Proxy({}, { get: (_, key: string) => (value: never) => { mockGestures[name][key] = value; return chain; } });
    return chain;
  };
  return { Gesture: { Pan: gesture('pan'), Tap: gesture('tap'), Exclusive: jest.fn() }, GestureDetector: ({ children }: { children: unknown }) => children };
});

const stars = [{ x: 40, y: 40 }, { x: 120, y: 160 }, { x: 200, y: 50 }];
const threads = [[stars[1]], [stars[0]], []];
const days: StarDay[] = [
  { day: 1, title: 'The first', reference: 'Psalm 23:1', line: 'Read again', canOpen: true },
  { day: 2, title: 'The second', line: 'Opens tomorrow', canOpen: false },
  { day: 3, line: 'Coming soon', canOpen: false },
];
const dayOf = (day: number) => days[day - 1];
const onOpen = jest.fn();
const onSky = jest.fn();
const draw = (shown = [true, true, false]) => {
  let tree!: renderer.ReactTestRenderer;
  act(() => { tree = renderer.create(<StarTouch width={300} height={200} stars={stars} shown={shown} threads={threads} dayOf={dayOf} onOpen={onOpen} onSky={onSky} />); });
  return tree;
};
const tap = (x: number, y: number) => act(() => mockGestures.tap.onEnd({ x, y }));
const says = (tree: renderer.ReactTestRenderer) => tree.root.findAll((node) => node.props.accessibilityRole === 'button')[0]?.props.accessibilityLabel;

beforeEach(() => jest.clearAllMocks());

it('finds the star a finger means, and never one that is not out', () => {
  expect(nearestStar(stars, [true, true, true], 50, 45)).toBe(0);
  expect(nearestStar(stars, [true, true, true], 195, 60)).toBe(2);
  expect(nearestStar(stars, [true, true, false], 195, 60)).toBe(-1);
  expect(nearestStar(stars, [true, true, true], 120, 100)).toBe(-1);
});

it('says which day a star is, and opens it', () => {
  const tree = draw();
  expect(says(tree)).toBeUndefined();
  tap(44, 38);
  expect(says(tree)).toBe('Day 1. The first. Psalm 23:1. Read again');
  expect(mockTouch.soft).toHaveBeenCalledTimes(1);
  act(() => tree.root.findAll((node) => node.props.accessibilityRole === 'button')[0].props.onPress());
  expect(onOpen).toHaveBeenCalledWith(1);
  expect(says(tree)).toBeUndefined();
});

it('does not open a day before its time, and says when that is', () => {
  const tree = draw();
  tap(120, 160);
  expect(says(tree)).toBe('Day 2. The second. Opens tomorrow');
  const button = tree.root.findAll((node) => node.props.accessibilityRole === 'button')[0];
  expect(button.props.accessibilityState).toEqual({ disabled: true });
  act(() => button.props.onPress());
  expect(onOpen).not.toHaveBeenCalled();
  expect(says(tree)).toBeUndefined();
});

it('keeps quiet about a star that is not out yet', () => {
  const tree = draw();
  tap(200, 50);
  expect(says(tree)).toBeUndefined();
});

it('goes from star to star with a finger that stays down, one tick for each', () => {
  const tree = draw();
  act(() => mockGestures.pan.onStart({ x: 40, y: 40 }));
  act(() => { mockGestures.pan.onUpdate({ x: 45, y: 44 }); mockGestures.pan.onUpdate({ x: 118, y: 150 }); });
  expect(says(tree)).toMatch(/^Day 2/);
  expect(mockTouch.select).toHaveBeenCalledTimes(1);
  // Between two stars it stays with the last one.
  act(() => mockGestures.pan.onUpdate({ x: 80, y: 95 }));
  expect(says(tree)).toMatch(/^Day 2/);
});

it('lets go at a tap on the same star or beside it, and only then gives a tap to the sky', () => {
  const tree = draw();
  tap(40, 40);
  tap(40, 40);
  expect(says(tree)).toBeUndefined();
  tap(40, 40);
  tap(280, 190);
  expect(says(tree)).toBeUndefined();
  expect(onSky).not.toHaveBeenCalled();
  tap(280, 190);
  expect(onSky).toHaveBeenCalledTimes(1);
});

it('keeps the words on the page, on the side of the star that has room', () => {
  const tree = draw();
  const at = () => StyleSheet.flatten(tree.root.findAll((node) => node.props.testID === 'star-says')[0].props.style);
  tap(40, 40);
  expect(at()).toMatchObject({ left: 12, top: 60 });
  tap(120, 160);
  expect(at()).toMatchObject({ bottom: 60 });
  expect(at().left + at().width).toBeLessThanOrEqual(300);
});

it('puts the words where the lines of the star are not, when there is room on both sides', () => {
  const at = (y: number) => {
    let tree!: renderer.ReactTestRenderer;
    act(() => { tree = renderer.create(<StarTouch width={300} height={500} stars={[{ x: 100, y: 250 }, { x: 200, y }]} shown={[true, true]} threads={[[{ x: 200, y }], [{ x: 100, y: 250 }]]} dayOf={dayOf} onOpen={onOpen} />); });
    tap(100, 250);
    return StyleSheet.flatten(tree.root.findAll((node) => node.props.testID === 'star-says')[0].props.style);
  };
  expect(at(120).top).toBe(270);
  expect(at(400).bottom).toBe(270);
});

it('takes a slow tap on the sky for a tap, but not a drag across it', () => {
  draw();
  const hold = (moved: number) => act(() => {
    mockGestures.pan.onStart({ x: 280, y: 190 });
    mockGestures.pan.onEnd({ x: 280 - moved, y: 190, translationX: -moved, translationY: 0 });
  });
  hold(30);
  expect(onSky).not.toHaveBeenCalled();
  hold(2);
  expect(onSky).toHaveBeenCalledTimes(1);
});

it('lets go of the lit star at a slow tap too', () => {
  const tree = draw();
  tap(40, 40);
  act(() => {
    mockGestures.pan.onStart({ x: 41, y: 40 });
    mockGestures.pan.onEnd({ x: 41, y: 40, translationX: 1, translationY: 0 });
  });
  expect(says(tree)).toBeUndefined();
});

it('leaves the sky alone for a screen reader', () => {
  mockReader = true;
  expect(draw().toJSON()).toBeNull();
  mockReader = false;
});

it('has worklets that run with only what the phone gives them', () => {
  // A default parameter that names a constant of the file is read before a worklet has it: a crash on a phone, and fine here.
  const source = readFileSync(join(__dirname, '../StarTouch.tsx'), 'utf8');
  const { code } = transformSync(source, { filename: join(__dirname, '../StarTouch.tsx'), presets: ['babel-preset-expo'], babelrc: false, configFile: false, caller: { name: 'metro', platform: 'ios' } as never })!;
  const made = [...code!.matchAll(/code:"((?:[^"\\\\]|\\\\.)*)"/g)].map(([, text]) => JSON.parse(`"${text}"`) as string);
  const nearest = made.find((text) => text.startsWith('function nearestStar'))!;
  expect(nearest).toBeTruthy();
  const run = new Function('stars', 'shown', `return (${nearest}).call({ __closure: { REACH: 36 } }, stars, shown, 50, 45)`);
  expect(run(stars, [true, true, true])).toBe(0);
});
