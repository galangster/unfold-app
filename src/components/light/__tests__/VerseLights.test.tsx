import React from 'react';
import { Dimensions } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import type { VerseSight } from '../VerseLights';

const { VerseLights } = jest.requireActual('../VerseLights') as typeof import('../VerseLights');

/** The timings that were started, each to be run for a share of its way. */
let mockTimings: ((share: number) => void)[] = [];
jest.mock('react-native-reanimated', () => {
  const { View } = jest.requireActual('react-native');
  return {
    __esModule: true,
    default: { View },
    Easing: { bezier: () => 'curve', linear: 'line', inOut: () => 'curve', out: () => 'curve', in: () => 'curve', sin: 'curve', quad: 'curve', cubic: 'curve', ease: 'curve' },
    ReduceMotion: { Never: 'never' },
    cancelAnimation: jest.fn(),
    interpolate: (at: number, [from, to]: number[], [low, high]: number[]) => low + (high - low) * Math.min(1, Math.max(0, (at - from) / (to - from))),
    useAnimatedStyle: (read: () => object) => read(),
    useDerivedValue: (read: () => unknown) => ({ get value() { return read(); } }),
    useSharedValue: (first: unknown) => jest.requireActual('react').useState(() => {
      let now = first;
      return {
        get value() { return now; },
        set value(next: unknown) {
          const to = (next as { to?: number }).to;
          if (to === undefined) { now = next; return; }
          const from = now as number;
          mockTimings.push((share) => { now = from + (to - from) * share; });
        },
      };
    })[0],
    withTiming: (to: number) => ({ to }),
  };
});
jest.mock('@/constants/animations', () => ({ Ease: { steady: 'steady', out: 'out' } }));
let mockReduced = false;
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ reducedMotion: mockReduced }) }));
let mockSaving = false;
jest.mock('@/hooks/useLowPowerMode', () => ({ useLowPowerMode: () => mockSaving }));
jest.mock('expo-router/react-navigation', () => ({ NavigationContext: jest.requireActual('react').createContext(undefined) }));
jest.mock('@/hooks/useAppForegrounded', () => ({ useAppForegrounded: () => true }));
jest.mock('../useRipples', () => {
  const still = { x: { value: 0 }, y: { value: 0 }, gone: { value: 1 } };
  return { useRipples: () => ({ touches: [still, still, still, still], listen: {} }) };
});
interface Drawn { value: { u_view: number[]; u_mood: number[]; u_middle: number[]; u_own: number[] } }
let mockDrawn: Drawn;
jest.mock('../LightField', () => ({ LightField: ({ uniforms }: { uniforms: Drawn }) => { mockDrawn = uniforms; return null; } }));
jest.mock('../verse-lights-shader', () => ({ ...jest.requireActual('../verse-lights'), verseLightsEffect: () => null, OWN_LIGHTS: 8, QUIET_PLACES: 6 }));

const dark: VerseSight = { spacing: 0.02, tilt: 0, turn: 0, y: 0.3, one: 0, out: 0, field: 0, thread: 0, day: 0, held: 0 };
const open: VerseSight = { ...dark, spacing: 1, out: 1, field: 1 };
type Tree = renderer.ReactTestRenderer;
const field = (lit: number[] = [], sight = open) => <VerseLights page="hook" sight={sight} first={dark} lit={lit} />;
const show = (lit?: number[]) => {
  let tree!: Tree;
  act(() => { tree = renderer.create(field(lit)); });
  act(() => tree.root.findAll((node) => node.props.testID === 'verse-lights')[0].props.onLayout({ nativeEvent: { layout: { width: 393, height: 852 } } }));
  return tree;
};
const run = (share: number) => { mockTimings.forEach((timing) => timing(share)); mockTimings = []; };
const strengths = () => mockDrawn.value.u_own.filter((_, i) => i % 4 === 2);

beforeEach(() => { mockTimings = []; mockReduced = false; mockSaving = false; });

it('opens, and an answer lights its verse, while the phone saves power', () => {
  mockSaving = true;
  const tree = show([24210]);
  expect(mockDrawn.value.u_mood[3]).toBeCloseTo(0);
  run(1);
  expect(mockDrawn.value.u_mood[3]).toBeCloseTo(1);
  expect(strengths()[0]).toBeCloseTo(1);
  act(() => tree.unmount());
});

it('is there at once with Reduce Motion', () => {
  mockReduced = true;
  const tree = show([24210]);
  expect(mockDrawn.value.u_mood[3]).toBeCloseTo(1);
  expect(strengths()[0]).toBeCloseTo(1);
  act(() => tree.unmount());
});

it('finishes its way when Reduce Motion is turned on in the middle of it', () => {
  const tree = show([24210]);
  run(0.004);
  expect(mockDrawn.value.u_mood[3]).toBeLessThan(0.9);
  mockReduced = true;
  act(() => tree.update(field([24210])));
  expect(mockDrawn.value.u_mood[3]).toBeCloseTo(1);
  expect(strengths()[0]).toBeCloseTo(1);
  act(() => tree.unmount());
});

it('moves with the middle of its page when the window takes another shape', () => {
  const tree = show();
  run(1);
  act(() => tree.update(field([], { ...open, y: 0.5 })));
  expect(mockDrawn.value.u_middle[1]).toBeCloseTo(426);
  act(() => tree.unmount());
});

it('goes on from the clock of a field that is still there', () => {
  const welcome = show();
  run(1);
  const next = show();
  expect(mockDrawn.value.u_mood[3]).toBeCloseTo(0);
  run(1);
  expect(mockDrawn.value.u_mood[3]).toBeCloseTo(1);
  act(() => { welcome.unmount(); next.unmount(); });
});

it('stands in place from its first frame, before its layout', () => {
  let tree!: Tree;
  act(() => { tree = renderer.create(field()); });
  const [x, y] = mockDrawn.value.u_middle;
  const { width, height } = Dimensions.get('window');
  expect(x).toBeCloseTo(width / 2);
  expect(y).toBeCloseTo(height * dark.y);
  act(() => tree.unmount());
});
