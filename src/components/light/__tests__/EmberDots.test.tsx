import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { StyleSheet } from 'react-native';
import { ReduceMotion, withDelay, withRepeat } from 'react-native-reanimated';
import type { EmberDots as Embers } from '../EmberDots';

// jest.setup.js stands in for the light pieces. This is the real one.
const { EmberDots } = jest.requireActual<{ EmberDots: typeof Embers }>('../EmberDots');

let mockReducedMotion = false;
let mockSeen = true;
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ reducedMotion: mockReducedMotion }) }));
jest.mock('../useLightSeen', () => ({ useLightSeen: () => mockSeen }));
jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: { View: jest.requireActual<typeof import('react-native')>('react-native').View },
  Easing: new Proxy({}, { get: () => () => 0 }),
  ReduceMotion: { System: 'system', Always: 'always', Never: 'never' },
  cancelAnimation: jest.fn(),
  useSharedValue: (value: number) => ({ value }),
  useAnimatedStyle: (style: () => object) => style(),
  withTiming: jest.fn(),
  withSequence: jest.fn(),
  withRepeat: jest.fn(),
  withDelay: jest.fn(),
}));

function dots(element: React.ReactElement) {
  let tree!: renderer.ReactTestRenderer;
  act(() => { tree = renderer.create(element); });
  return tree.root.findAll((node) => (node.type as unknown) === 'View' && StyleSheet.flatten(node.props.style)?.opacity !== undefined)
    .map((node) => StyleSheet.flatten(node.props.style));
}

const scale = (style: { transform?: unknown }) => (style.transform as { scale: number }[])[0].scale;

describe('EmberDots', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockReducedMotion = false;
    mockSeen = true;
  });

  it('rests, fully lit, under Reduce Motion and when nobody can see it', () => {
    mockReducedMotion = true;
    expect(dots(<EmberDots color="gold" />).map((dot) => dot.opacity)).toEqual([1, 1, 1]);
    mockReducedMotion = false;
    mockSeen = false;
    expect(dots(<EmberDots color="gold" />).map((dot) => dot.opacity)).toEqual([1, 1, 1]);
    expect(withDelay).not.toHaveBeenCalled();
  });

  it('keeps going while it is the only sign of a wait, and Reanimated may not end it', () => {
    mockReducedMotion = true;
    mockSeen = false;
    const shown = dots(<EmberDots color="gold" waiting />);
    expect(withDelay).toHaveBeenCalledTimes(3);
    expect(withRepeat).toHaveBeenCalledTimes(3);
    for (const call of jest.mocked(withDelay).mock.calls) expect(call[2]).toBe(ReduceMotion.Never);
    for (const call of jest.mocked(withRepeat).mock.calls) expect(call[1]).toBe(-1);
    expect(shown.map(scale)).toEqual([1, 1, 1]);
  });

  it('grows as it lights when motion is welcome', () => {
    expect(dots(<EmberDots color="gold" waiting />).map(scale)).toEqual([0.8, 0.8, 0.8]);
  });
});
