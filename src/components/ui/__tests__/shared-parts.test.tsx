import React from 'react';
import { StyleSheet, Switch, Text, TextInput, unstable_TextAncestorContext } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import LibrarySlider from '@react-native-community/slider';

import { DarkColors, Fixed } from '@/constants/colors';
import { Size } from '@/constants/spacing';
import { TextCap } from '@/constants/typography';
import { EmberDots } from '@/components/light/EmberDots';
import { AnimatedText } from '../AnimatedText';
import { AppText } from '../AppText';
import { Input } from '../Input';
import { OptionRow } from '../OptionRow';
import { PressFade } from '../PressFade';
import { SegmentTabs } from '../SegmentTabs';
import { Slider } from '../Slider';
import { Spinner } from '../Spinner';
import { TapAway } from '../TapAway';
import { Toggle } from '../Toggle';
import { WritingField } from '../WritingField';

const mockColors = DarkColors;
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ colors: mockColors, isDark: true }) }));
jest.mock('@/components/light/EmberDots', () => ({ EmberDots: () => null }));
jest.mock('react-native-reanimated', () => ({ __esModule: true, default: { Text: jest.requireActual<typeof import('react-native')>('react-native').Text } }));

function render(element: React.ReactElement) {
  let tree!: renderer.ReactTestRenderer;
  act(() => { tree = renderer.create(element); });
  return tree.root;
}

describe('under a trackpad', () => {
  const cursor = (element: React.ReactElement) => render(element)
    .findAll((node) => typeof node.type === 'string')
    .map((node) => (StyleSheet.flatten(node.props.style) as { cursor?: string } | undefined)?.cursor)
    .find(Boolean);
  const nothing = () => {};

  it.each([
    ['PressFade', <PressFade key="fade" onPress={nothing} />],
    ['OptionRow', <OptionRow key="row" label="Dark" selected={false} onPress={nothing} />],
    ['SegmentTabs', <SegmentTabs key="tabs" tabs={[{ id: 'all', label: 'All' }, { id: 'new', label: 'New' }]} value="all" onChange={nothing} />],
  ])('%s lights in its own shape', (_name, part) => {
    expect(cursor(part)).toBe('pointer');
  });

  it('nothing lights over a whole page, or over a part that is off', () => {
    expect(cursor(<PressFade surface onPress={nothing} />)).toBeUndefined();
    expect(cursor(<PressFade disabled onPress={nothing} />)).toBeUndefined();
  });
});

describe('shared parts bring the theme with them', () => {
  it('Spinner is small and in the accent, unless told otherwise', () => {
    const dots = (element: React.ReactElement) => render(element).findByType(EmberDots).props;
    expect(dots(<Spinner />)).toMatchObject({ color: DarkColors.accent, waiting: true });
    expect(dots(<Spinner size="large" color={DarkColors.textMuted} />)).toMatchObject({ color: DarkColors.textMuted });
    expect(dots(<Spinner size="large" />).size).toBeGreaterThan(dots(<Spinner />).size);
    const room = render(<Spinner accessibilityLabel="Searching" />).findAllByProps({ accessibilityRole: 'progressbar' })[0];
    expect(room.props).toMatchObject({ accessible: true, accessibilityLabel: 'Searching' });
  });

  it('Slider has the accent and room for a thumb', () => {
    const slide = jest.fn();
    const props = render(<Slider accessibilityLabel="Volume" value={0.4} onValueChange={slide} />).findByType(LibrarySlider).props;
    expect(props).toMatchObject({ accessibilityRole: 'adjustable', accessibilityLabel: 'Volume', value: 0.4, minimumTrackTintColor: DarkColors.accent, thumbTintColor: DarkColors.accent });
    expect(StyleSheet.flatten(props.style).height).toBe(Size.touch);
    props.onValueChange(0.5);
    expect(slide).toHaveBeenCalledWith(0.5);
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

  it('text and fields stop growing at the app limit, unless a page says otherwise', () => {
    const cap = (element: React.ReactElement) => render(element).findAllByType(Text)[0].props.maxFontSizeMultiplier;
    expect(cap(<AppText>Grace</AppText>)).toBe(TextCap.app);
    expect(cap(<AppText maxFontSizeMultiplier={undefined}>Grace</AppText>)).toBe(TextCap.app);
    expect(cap(<AppText maxFontSizeMultiplier={0}>Grace</AppText>)).toBe(0);
    expect(cap(<AnimatedText>Grace</AnimatedText>)).toBe(TextCap.app);
    expect(render(<WritingField maxFontSizeMultiplier={undefined} />).findByType(TextInput).props.maxFontSizeMultiplier).toBe(TextCap.app);
    expect(render(<Input />).findByType(TextInput).props.maxFontSizeMultiplier).toBe(TextCap.app);
  });

  it('text inside other text keeps the limit around it', () => {
    const Inside = unstable_TextAncestorContext;
    const inner = render(<Inside.Provider value><AppText>the</AppText></Inside.Provider>).findByType(Text);
    expect(inner.props.maxFontSizeMultiplier).toBeUndefined();
  });

  it('TapAway is a button only when it has words', () => {
    const quiet = render(<TapAway testID="around" onPress={jest.fn()} />).findByProps({ testID: 'around', accessible: false });
    expect(quiet.props.accessibilityRole).toBeUndefined();
    expect(render(<TapAway label="Close" onPress={jest.fn()} />).findAllByProps({ accessibilityRole: 'button', accessibilityLabel: 'Close' }).length).toBeGreaterThan(0);
  });
});
