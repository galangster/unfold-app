import React from 'react';
import { Text } from 'react-native';
import { act, create } from 'react-test-renderer';

jest.mock('react-native-reanimated', () => {
  const { View } = jest.requireActual('react-native');
  return {
    __esModule: true,
    default: { View },
    Easing: { bezier: () => (value: number) => value, out: () => 'out', in: () => 'in', inOut: () => 'inOut', cubic: 'cubic' },
    useReducedMotion: () => true,
    useSharedValue: (value: number) => ({ value }),
    useAnimatedStyle: () => ({}),
    withTiming: (value: number) => value,
  };
});

import { StepAside } from '../StepAside';

it('takes no taps and is not read out while it is out of the way, and comes back', () => {
  let tree: any;
  const page = (away: boolean) => <StepAside away={away}><Text>Starter</Text></StepAside>;
  act(() => { tree = create(page(true)); });
  expect(tree.toJSON().props).toMatchObject({ pointerEvents: 'none', accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' });
  act(() => tree.update(page(false)));
  expect(tree.toJSON().props).toMatchObject({ pointerEvents: 'auto', accessibilityElementsHidden: false, importantForAccessibility: 'auto' });
  act(() => tree.unmount());
});
