import React from 'react';
import { StyleSheet } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import type * as Figure from '../LightFigure';

type LightFigureName = Figure.LightFigureName;
// jest.setup.js stands in for the light pieces. These are the real ones.
const { LightFigure, useCameFrom } = jest.requireActual<typeof Figure>('../LightFigure');

let mockReducedMotion = true;
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ reducedMotion: mockReducedMotion }) }));
jest.mock('../useLightSeen', () => ({ useLightSeen: () => false }));
jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: { View: jest.requireActual<typeof import('react-native')>('react-native').View },
  Easing: new Proxy({}, { get: () => () => 0 }),
  cancelAnimation: jest.fn(),
  interpolate: (at: number, from: number[], to: number[]) => (at <= from[0] ? to[0] : to[1]),
  useSharedValue: (value: number) => jest.requireActual<typeof React>('react').useRef({ value }).current,
  useAnimatedStyle: (style: () => object) => style(),
  withTiming: (to: number) => to,
  withSequence: jest.fn(),
  withRepeat: jest.fn(),
  withDelay: (_: number, to: number) => to,
}));
jest.mock('../Breathing', () => ({ Breathing: () => null }));
jest.mock('../useLight', () => ({ useLight: () => ({ light: '#654321', mode: 'dark' }) }));
jest.mock('../LightPool', () => ({ LightPool: () => null }));

const NAMES = Object.keys({ you: 1, heart: 1, week: 1, ways: 1, book: 1, writing: 1, sun: 1 } satisfies Record<LightFigureName, 1>) as LightFigureName[];
const ACCENT = '#123456';

function spotsIn(tree: renderer.ReactTestRenderer) {
  return tree.root
    .findAll((node) => typeof node.type === 'string')
    .map((node) => StyleSheet.flatten(node.props.style))
    .filter((style) => style?.backgroundColor === ACCENT)
    .map((style) => {
      const [{ translateX }, { translateY }] = style.transform;
      return { x: translateX as number, y: translateY as number };
    });
}

function lights(name: LightFigureName, from?: LightFigureName, later = false) {
  let tree!: renderer.ReactTestRenderer;
  act(() => { tree = renderer.create(<LightFigure name={name} from={from} accent={ACCENT} />); });
  if (later) act(() => { tree.update(<LightFigure name={name} from={from} accent={ACCENT} />); });
  return spotsIn(tree);
}

beforeEach(() => { mockReducedMotion = true; });

it('draws every picture with the same number of lights, inside its frame', () => {
  for (const name of NAMES) {
    const spots = lights(name);
    expect(spots).toHaveLength(48);
    for (const spot of spots) {
      expect(Number.isFinite(spot.x) && Number.isFinite(spot.y)).toBe(true);
      expect(Math.max(Math.abs(spot.x), Math.abs(spot.y))).toBeLessThan(97);
    }
  }
});

it('is already in place under Reduce Motion, and otherwise starts where the last picture stood', () => {
  const heart = lights('heart');
  const book = lights('book', 'heart');
  expect(book).not.toEqual(heart);
  mockReducedMotion = false;
  expect(lights('book', 'heart')).toEqual(heart);
  expect(lights('book', 'heart', true)).toEqual(book);
  expect(new Set(lights('book').map((spot) => `${spot.x},${spot.y}`)).size).toBe(1);
});

it('goes from one picture to the next where it stands', () => {
  const heart = lights('heart');
  mockReducedMotion = false;
  let tree!: renderer.ReactTestRenderer;
  act(() => { tree = renderer.create(<LightFigure name="heart" accent={ACCENT} />); });
  act(() => { tree.update(<LightFigure name="book" accent={ACCENT} />); });
  expect(spotsIn(tree)).toEqual(heart);
});

it('remembers the page that was open before', () => {
  const seen: (number | undefined)[] = [];
  function Probe({ page }: { page: number }) {
    seen.push(useCameFrom(page));
    return null;
  }
  let tree!: renderer.ReactTestRenderer;
  act(() => { tree = renderer.create(<Probe page={0} />); });
  expect(seen.at(-1)).toBeUndefined();
  act(() => { tree.update(<Probe page={1} />); });
  expect(seen.at(-1)).toBe(0);
  act(() => { tree.update(<Probe page={0} />); });
  expect(seen.at(-1)).toBe(1);
});
