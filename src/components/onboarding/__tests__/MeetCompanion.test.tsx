import React from 'react';
import { AccessibilityInfo, ScrollView, TextInput, TouchableOpacity } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import { MeetCompanion, type MeetingPage } from '../MeetCompanion';
import type { CompanionPersonality } from '@/lib/companion-personality';

let mockReducedMotion = true;
let mockFontScale = 1;

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 390, height: 844, scale: 3, fontScale: mockFontScale }),
}));

jest.mock('@/lib/theme', () => ({
  useTheme: () => ({ colors: jest.requireActual('@/constants/colors').DarkColors, isDark: true }),
}));
jest.mock('expo-router', () => ({ useIsFocused: () => true }));
jest.mock('expo-haptics', () => ({
  ImpactFeedbackStyle: { Light: 'light' },
  impactAsync: jest.fn(),
  selectionAsync: jest.fn(),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 20, left: 0 }),
}));
jest.mock('react-native-keyboard-controller', () => ({
  KeyboardAvoidingView: jest.requireActual('react-native').View,
}));
jest.mock('react-native-reanimated', () => {
  const native = jest.requireActual('react-native');
  const animation = {
    duration: () => animation,
    easing: () => animation,
    delay: () => animation,
  };
  return {
    __esModule: true,
    default: { View: native.View },
    FadeIn: animation,
    FadeOut: animation,
    Easing: { bezier: () => (value: number) => value,
      cubic: 'cubic',
      in: () => 'in',
      inOut: () => 'inOut',
      out: () => 'out',
    },
    runOnJS: (fn: (...args: unknown[]) => unknown) => fn,
  };
});
jest.mock('@/hooks/useAccessibility', () => ({
  useAccessibleAnimation: () => ({ reducedMotion: mockReducedMotion }),
}));
jest.mock('@/components/CompanionOrb', () => ({ CompanionOrb: () => null }));
jest.mock('@/components/companion/CompanionShaper', () => ({ CompanionShaper: () => null }));
jest.mock('@/lib/support-clarity', () => ({
  COMPANION_INTRO_BODY: 'Companion body',
  COMPANION_NAME_LATER_HINT: 'You can change this name later in Profile.',
  COMPANION_NAME_MAX_LENGTH: 30,
  COMPANION_SHAPE_BODY: 'Shape body',
}));
jest.mock('@/lib/companion-personality', () => ({
  COMPANION_PERSONALITIES: [
    { value: 'gentle', label: 'Gentle', description: 'A quiet guide' },
    { value: 'encouraging', label: 'Encouraging', description: 'A warm guide' },
  ],
}));

const colors = {
  accent: '#B68B32',
  background: '#FFFDF9',
  border: '#DDD7CE',
  inputBackground: '#F7F3ED',
  text: '#211D18',
  textMuted: '#6C645B',
} as any;

function Meeting({ onContinue = jest.fn(), startsOn = 'look' }: { onContinue?: () => void; startsOn?: MeetingPage }) {
  const [page, setPage] = React.useState(startsOn);
  const [name, setName] = React.useState('');
  const [personality, setPersonality] = React.useState<CompanionPersonality>('gentle');
  return (
    <MeetCompanion
      page={page}
      onPageChange={setPage}
      colors={colors}
      companionName={name}
      onCompanionNameChange={setName}
      companionPersonality={personality}
      onCompanionPersonalityChange={setPersonality}
      onContinue={onContinue}
    />
  );
}

describe('MeetCompanion', () => {
  beforeEach(() => {
    mockReducedMotion = true;
    mockFontScale = 1;
  });
  const choices = (tree: renderer.ReactTestRenderer) => tree.root.findAllByType(TouchableOpacity).filter((node) => node.props.accessibilityRole === 'radio');

  it('keeps the selected personality and its control mounted during a text-size change', () => {
    let tree!: renderer.ReactTestRenderer;
    act(() => { tree = renderer.create(<Meeting startsOn="manner" />); });
    const encouraging = choices(tree)[1];
    act(() => { encouraging.props.onPress(); });
    mockFontScale = 2;
    act(() => { tree.update(<Meeting />); });
    expect(choices(tree)[1]).toBe(encouraging);
    expect(choices(tree)[1].props.accessibilityState.checked).toBe(true);
  });

  // 1.1.18 release smoke (F10): since 2026-09-13 onboarding did not ask the
  // reader to name the companion, and every reader got the default name.
  it('asks for a name, and goes on without one', () => {
    const onContinue = jest.fn();
    let tree!: renderer.ReactTestRenderer;
    act(() => { tree = renderer.create(<Meeting onContinue={onContinue} />); });
    const field = tree.root.findByType(TextInput);
    expect(field.props.accessibilityLabel).toBe('Companion name');
    expect(field.props.maxLength).toBe(30);
    act(() => { field.props.onChangeText('Selah'); });
    expect(tree.root.findByType(TextInput).props.value).toBe('Selah');
    act(() => { field.props.onChangeText(''); });
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
    const next = () => act(() => { tree.root.findAllByType(TouchableOpacity).find((node) => node.props.accessibilityLabel === 'Continue')!.props.onPress(); });
    next();
    expect(onContinue).not.toHaveBeenCalled();
    expect(choices(tree)).toHaveLength(2);
    expect(announce.mock.calls).toEqual([['How should it talk with you?']]);
    next();
    expect(onContinue).not.toHaveBeenCalled();
    const later = jest.spyOn(Date, 'now').mockReturnValue(Date.now() + 1000);
    next();
    later.mockRestore();
    expect(onContinue).toHaveBeenCalledTimes(1);
  });

  it('scrolls to the name field only while it has focus', () => {
    let tree!: renderer.ReactTestRenderer;
    act(() => { tree = renderer.create(<Meeting />); });
    const toEnd = jest.spyOn(tree.root.findByType(ScrollView).instance, 'scrollToEnd');
    const layout = () => act(() => {
      tree.root.findByType(ScrollView).props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 400 } } });
    });
    layout();
    expect(toEnd).not.toHaveBeenCalled();
    act(() => { tree.root.findByType(TextInput).props.onFocus(); });
    layout();
    expect(toEnd).toHaveBeenCalledTimes(1);
    act(() => { tree.root.findByType(TextInput).props.onBlur(); });
    layout();
    expect(toEnd).toHaveBeenCalledTimes(1);
  });

  it('tells a screen reader which page it is, also on the way back', () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
    announce.mockClear();
    const at = (page: MeetingPage) => (
      <MeetCompanion page={page} onPageChange={jest.fn()} colors={colors} companionName="" onCompanionNameChange={jest.fn()}
        companionPersonality="gentle" onCompanionPersonalityChange={jest.fn()} onContinue={jest.fn()} />
    );
    let tree!: renderer.ReactTestRenderer;
    act(() => { tree = renderer.create(at('manner')); });
    expect(announce).not.toHaveBeenCalled();
    act(() => { tree.update(at('look')); });
    expect(announce.mock.calls).toEqual([['Meet your companion']]);
  });
});
