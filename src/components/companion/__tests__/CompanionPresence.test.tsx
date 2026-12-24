import React from 'react';
import { StyleSheet, View } from 'react-native';
import { render } from '@testing-library/react-native';
import { CompanionPresence } from '../CompanionPresence';

const mockTiming = jest.fn((value: number) => value);
jest.mock('react-native-reanimated', () => {
  const { useRef } = jest.requireActual('react');
  return {
    __esModule: true,
    default: { View: jest.requireActual('react-native').View },
    Easing: { bezier: () => undefined, inOut: () => undefined, out: () => undefined },
    useAnimatedStyle: (style: () => object) => style(),
    useSharedValue: (value: number) => useRef({ value }).current,
    withTiming: (value: number) => mockTiming(value),
  };
});

const face = (drop: number | null, reducedMotion = false) => (
  <CompanionPresence toolbarSize={64} pageSize={128} drop={drop} light="#ffffff" reducedMotion={reducedMotion}>
    <View testID="face" />
  </CompanionPresence>
);

/** Where the face stands, once a change has reached the shared values. */
function placeOf(view: ReturnType<typeof render>, drop: number | null, reducedMotion = false) {
  view.rerender(face(drop, reducedMotion));
  view.rerender(face(drop, reducedMotion));
  const { transform } = StyleSheet.flatten(view.getByTestId('face').parent?.parent?.props.style);
  return { y: transform[0].translateY, scale: transform[1].scale };
}

beforeEach(() => mockTiming.mockClear());

it('stands at full size on the page and at half size in the toolbar', () => {
  const view = render(face(null));
  expect(placeOf(view, null)).toEqual({ y: 0, scale: 0.5 });
  expect(placeOf(view, 210)).toEqual({ y: 210, scale: 1 });
  expect(placeOf(view, null)).toEqual({ y: 0, scale: 0.5 });
  expect(mockTiming).toHaveBeenCalled();
});

it('changes place at once under Reduce Motion', () => {
  const view = render(face(null, true));
  expect(placeOf(view, 210, true)).toEqual({ y: 210, scale: 1 });
  expect(placeOf(view, null, true)).toEqual({ y: 0, scale: 0.5 });
  expect(mockTiming).not.toHaveBeenCalled();
});
