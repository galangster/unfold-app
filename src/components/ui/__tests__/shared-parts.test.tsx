import React from 'react';
import { ActivityIndicator, StyleSheet, Switch, TextInput } from 'react-native';
import renderer, { act } from 'react-test-renderer';

import { DarkColors, Fixed } from '@/constants/colors';
import { Spinner } from '../Spinner';
import { TapAway } from '../TapAway';
import { Toggle } from '../Toggle';
import { WritingField } from '../WritingField';

const mockColors = DarkColors;
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ colors: mockColors, isDark: true }) }));

function render(element: React.ReactElement) {
  let tree!: renderer.ReactTestRenderer;
  act(() => { tree = renderer.create(element); });
  return tree.root;
}

describe('shared parts bring the theme with them', () => {
  it('Spinner is small and in the accent, unless told otherwise', () => {
    expect(render(<Spinner />).findByType(ActivityIndicator).props).toMatchObject({ size: 'small', color: DarkColors.accent });
    expect(render(<Spinner size="large" color={DarkColors.textMuted} />).findByType(ActivityIndicator).props).toMatchObject({ size: 'large', color: DarkColors.textMuted });
  });

  it('Toggle has the accent, a white thumb and a name', () => {
    const change = jest.fn();
    const props = render(<Toggle accessibilityLabel="Sound effects" value onValueChange={change} />).findByType(Switch).props;
    expect(props).toMatchObject({ accessibilityRole: 'switch', accessibilityLabel: 'Sound effects', value: true, thumbColor: Fixed.white, activeThumbColor: Fixed.white });
    expect(props.trackColor.true).toBe(DarkColors.accent);
    props.onValueChange(false);
    expect(change).toHaveBeenCalledWith(false);
  });

  it('WritingField has our caret, placeholder and keyboard, and passes its ref through', () => {
    const ref = React.createRef<TextInput>();
    const { props } = render(<WritingField ref={ref} multiline placeholder="Write a line" style={{ minHeight: 60 }} />).findByType(TextInput);
    expect(props).toMatchObject({ selectionColor: DarkColors.accent, cursorColor: DarkColors.accent, placeholderTextColor: DarkColors.textMuted, keyboardAppearance: 'dark', textAlignVertical: 'top' });
    expect(StyleSheet.flatten(props.style)).toEqual({ color: DarkColors.text, minHeight: 60 });
    expect(ref.current).not.toBeNull();
  });

  it('TapAway is a button only when it has words', () => {
    const quiet = render(<TapAway testID="around" onPress={jest.fn()} />).findByProps({ testID: 'around', accessible: false });
    expect(quiet.props.accessibilityRole).toBeUndefined();
    expect(render(<TapAway label="Close" onPress={jest.fn()} />).findAllByProps({ accessibilityRole: 'button', accessibilityLabel: 'Close' }).length).toBeGreaterThan(0);
  });
});
