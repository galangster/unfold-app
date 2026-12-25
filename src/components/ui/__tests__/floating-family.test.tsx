import React from 'react';
import { StyleSheet, type ViewStyle } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import { DarkColors, LightColors } from '@/constants/colors';
import { Size } from '@/constants/spacing';
import { CloseButton } from '../CloseButton';
import { FloatingBar } from '../FloatingBar';
import { FloatingSurface } from '../FloatingSurface';
import { Menu } from '../Menu';
import { Tip, tipPointer } from '../Tip';

let mockDark = true;
jest.mock('react-native-reanimated', () => {
  const { View } = jest.requireActual('react-native');
  const curve = () => (value: number) => value;
  return {
    __esModule: true,
    default: { View },
    Easing: { bezier: curve, in: curve, inOut: curve, out: curve },
    cancelAnimation: () => {},
    runOnJS: (fn: (...args: unknown[]) => unknown) => fn,
    useAnimatedStyle: (style: () => object) => style(),
    useReducedMotion: () => true,
    useSharedValue: (value: unknown) => ({ value }),
    withTiming: (value: unknown) => value,
  };
});
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ reducedMotion: true }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 59, bottom: 34, left: 0, right: 0 }) }));
jest.mock('@/lib/theme', () => {
  const { DarkColors: dark, LightColors: light } = jest.requireActual('@/constants/colors');
  return { useTheme: () => ({ colors: mockDark ? dark : light, isDark: mockDark }) };
});

const mount = (element: React.ReactElement) => {
  let tree!: renderer.ReactTestRenderer;
  act(() => { tree = renderer.create(element); });
  return tree;
};
const drawn = (tree: renderer.ReactTestRenderer, testID: string) =>
  tree.root.findAll((node) => typeof node.type === 'string' && node.props.testID === testID)[0];
const styleOf = (tree: renderer.ReactTestRenderer, testID: string) => StyleSheet.flatten(drawn(tree, testID).props.style) as ViewStyle;

describe('what floats over a page', () => {
  afterEach(() => { mockDark = true; });

  it.each([[true, DarkColors], [false, LightColors]])('has the raised color of its theme (dark: %s)', (dark, colors) => {
    mockDark = dark;
    const tree = mount(<FloatingSurface testID="surface" />);
    expect(styleOf(tree, 'surface').backgroundColor).toBe(colors.backgroundElevated);
    act(() => tree.unmount());
  });

  it.each(['page', 'sheet', 'card'] as const)('a close button on a %s answers on 44 points', (on) => {
    const tree = mount(<CloseButton on={on} testID="close" onPress={() => {}} />);
    const button = tree.root.findAll((node) => node.props.testID === 'close' && node.props.style)[0];
    const { width } = StyleSheet.flatten(button.props.style) as { width: number };
    const reach = tree.root.findAll((node) => node.props.testID === 'close' && 'hitSlop' in node.props)[0]?.props.hitSlop ?? 0;
    expect(width + reach * 2).toBeGreaterThanOrEqual(Size.touch);
    act(() => tree.unmount());
  });

  it('a bar closes by its own button', () => {
    const onClose = jest.fn();
    const tree = mount(<FloatingBar onClose={onClose} closeLabel="Dismiss" closeTestID="close" />);
    act(() => tree.root.findByType(CloseButton).props.onPress());
    expect(onClose).toHaveBeenCalledTimes(1);
    act(() => tree.unmount());
  });

  it('a menu says what is on and what takes something away', () => {
    const tree = mount(
      <Menu
        onClose={() => {}}
        place={{ top: 0, left: 0, width: 240 }}
        items={[
          { key: 'favorite', label: 'Remove favorite', selected: true, onPress: () => {}, testID: 'favorite' },
          { key: 'delete', label: 'Delete note', destructive: true, onPress: () => {}, testID: 'delete' },
        ]}
      />,
    );
    expect(drawn(tree, 'favorite').props.accessibilityState).toEqual(expect.objectContaining({ selected: true }));
    const label = drawn(tree, 'delete').findAll((node) => node.children[0] === 'Delete note' && node.props.style)[0];
    expect((StyleSheet.flatten(label.props.style) as { color: string }).color).toBe(DarkColors.error);
    act(() => tree.unmount());
  });

  it('a tip offers Skip until the last step', () => {
    const tip = (index: number) => (
      <Tip title="Today" message="Words" left={0} top={0} width={300} height={130} pointer={{ edge: 'top', at: 150 }} step={{ index, count: 2 }} onNext={() => {}} onSkip={() => {}} />
    );
    const tree = mount(tip(0));
    const labels = () => tree.root.findAll((node) => typeof node.props.label === 'string').map((node) => node.props.label);
    expect(labels()).toEqual(expect.arrayContaining(['Skip', 'Next']));
    act(() => tree.update(tip(1)));
    expect(labels()).toEqual(['Got it']);
    act(() => tree.unmount());
  });

  it('a tip keeps its pointer off the corners', () => {
    expect(tipPointer(150, 300)).toBe(150);
    expect(tipPointer(0, 300)).toBeGreaterThan(14);
    expect(tipPointer(300, 300)).toBe(300 - tipPointer(0, 300));
  });
});
