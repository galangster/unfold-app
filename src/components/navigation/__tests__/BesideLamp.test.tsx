import React from 'react';
import renderer, { act, type ReactTestRenderer } from 'react-test-renderer';
import { Text } from 'react-native';
import { BesideLamp, PartBesideLamp } from '@/components/navigation/BesideLamp';

jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: { View: jest.requireActual('react-native').View },
  useAnimatedStyle: () => ({}),
}));

describe('BesideLamp', () => {
  it('has the lamp draw what a page puts beside it, only while that page is in front', () => {
    let page!: ReactTestRenderer;
    let lamp!: ReactTestRenderer;
    const words = () => lamp.root.findAllByType(Text).map((node) => node.props.children);
    const draw = (inFront: boolean, place: string) => <BesideLamp inFront={inFront}><Text>{place}</Text></BesideLamp>;
    act(() => { lamp = renderer.create(<PartBesideLamp />); });
    act(() => { page = renderer.create(draw(true, 'John 3')); });
    expect(page.toJSON()).toBeNull();
    expect(words()).toEqual(['John 3']);
    act(() => page.update(draw(true, 'Romans 8')));
    expect(words()).toEqual(['Romans 8']);
    act(() => page.update(draw(false, 'Romans 8')));
    expect(words()).toEqual([]);
    act(() => page.update(draw(true, 'Romans 8')));
    act(() => page.unmount());
    expect(words()).toEqual([]);
    act(() => lamp.unmount());
  });
});
