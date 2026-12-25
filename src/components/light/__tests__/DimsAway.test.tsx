import React from 'react';
import { StyleSheet, Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { Narrative } from '@/constants/animations';

jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: { View: jest.requireActual('react-native').View },
  Easing: { bezier: () => 'curve', linear: 'line', inOut: () => 'curve', out: () => 'curve', in: () => 'curve', sin: 'curve', quad: 'curve', cubic: 'curve', ease: 'curve' },
  ReduceMotion: { Never: 'never' },
  useAnimatedStyle: (read: () => object) => read(),
  useSharedValue: (first: unknown) => jest.requireActual('react').useRef({ value: first }).current,
  withTiming: (to: unknown) => to,
}));

const { DimsAway } = jest.requireActual<typeof import('../DimsAway')>('../DimsAway');

jest.useFakeTimers();

describe('DimsAway', () => {
  let tree: ReactTestRenderer | null = null;
  afterEach(() => {
    act(() => tree?.unmount());
    tree = null;
  });
  const show = (light: string | null) => act(() => {
    const page = <DimsAway>{light === null ? null : <Text>{light}</Text>}</DimsAway>;
    if (tree) tree.update(page);
    else tree = create(page);
  });
  const lights = () => tree!.root.findAllByType(Text).map((node) => node.props.children);

  it('keeps the last light under the next page until it is dark, out of the way of a touch and of VoiceOver', () => {
    show(null);
    expect(lights()).toEqual([]);
    show('gold');
    expect(lights()).toEqual(['gold']);

    show(null);
    act(() => { jest.advanceTimersByTime(Narrative.linger - 10); });
    expect(lights()).toEqual(['gold']);
    const [holder] = tree!.root.findAll((node) => node.props.pointerEvents === 'none');
    expect(StyleSheet.flatten(holder.props.style)).toMatchObject({ position: 'absolute' });
    expect(holder.props).toMatchObject({ accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' });
    act(() => { jest.advanceTimersByTime(10); });
    expect(lights()).toEqual([]);
  });

  it('comes back when the reader goes back before it is dark', () => {
    show('gold');
    show(null);
    act(() => { jest.advanceTimersByTime(Narrative.linger / 2); });
    show('gold again');
    act(() => { jest.advanceTimersByTime(Narrative.linger * 2); });
    expect(lights()).toEqual(['gold again']);
  });
});
