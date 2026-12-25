import React from 'react';
import { StyleSheet, TouchableOpacity } from 'react-native';
import { PRESS_SCALE } from '@/constants/animations';

const renderer = require('react-test-renderer');
const { act } = renderer;

const { PressScale } = jest.requireActual('../PressScale') as typeof import('../PressScale');

const mockScale = { value: 1 };
let mockReducedMotion = false;

jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: { createAnimatedComponent: (component: unknown) => component },
  Easing: { bezier: () => 'curve', out: () => 'curve', inOut: () => 'curve' },
  useAnimatedStyle: (fn: () => object) => fn(),
  useReducedMotion: () => mockReducedMotion,
  useSharedValue: () => mockScale,
  withTiming: (to: number) => to,
}));

function press(props: { onPressIn?: () => void; onPressOut?: () => void } = {}) {
  let tree: ReturnType<typeof renderer.create>;
  act(() => { tree = renderer.create(<PressScale {...props} />); });
  const touchable = tree.root.findByType(TouchableOpacity);
  act(() => { touchable.props.onPressIn(); });
  const held = mockScale.value;
  act(() => { touchable.props.onPressOut(); });
  return { held, released: mockScale.value };
}

describe('PressScale', () => {
  beforeEach(() => { mockScale.value = 1; mockReducedMotion = false; });

  it('gives under the finger on touch down and returns on release', () => {
    expect(press()).toEqual({ held: PRESS_SCALE, released: 1 });
  });

  it.each([[false, 'pointer'], [true, undefined]])('lights under a trackpad unless it is off (disabled: %s)', (disabled, cursor) => {
    let tree: ReturnType<typeof renderer.create>;
    act(() => { tree = renderer.create(<PressScale disabled={disabled} />); });
    expect(StyleSheet.flatten(tree.root.findByType(TouchableOpacity).props.style).cursor).toBe(cursor);
  });

  it('does not move under reduced motion', () => {
    mockReducedMotion = true;
    expect(press()).toEqual({ held: 1, released: 1 });
  });

  it('still calls the handlers it was given', () => {
    const onPressIn = jest.fn();
    const onPressOut = jest.fn();
    press({ onPressIn, onPressOut });
    expect(onPressIn).toHaveBeenCalledTimes(1);
    expect(onPressOut).toHaveBeenCalledTimes(1);
  });
});
