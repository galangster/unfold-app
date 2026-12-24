import React from 'react';
import { StyleSheet } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { LifeContextInput } from '../LifeContextInput';
import { DarkColors } from '@/constants/colors';

jest.mock('expo-router', () => ({ useIsFocused: () => true }));
jest.mock('expo-haptics', () => ({ impactAsync: jest.fn(), ImpactFeedbackStyle: {} }));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ colors: jest.requireActual('@/constants/colors').DarkColors, isDark: true }) }));
jest.mock('@/lib/sync-session-fence', () => ({ captureSyncSession: () => 1, isSyncSessionCurrent: () => true }));
jest.mock('@/components/journal/CrisisHelp', () => ({ CrisisHelp: () => null }));
jest.mock('@/components/ui/Button', () => ({
  Button: ({ label, onPress }: { label: string; onPress: () => void }) => {
    const { Text } = jest.requireActual('react-native');
    return <Text onPress={onPress}>{label}</Text>;
  },
}));
jest.mock('@/components/ui/Input', () => ({
  Input: ({ onFocus, onBlur, onChangeText, defaultValue, accessibilityLabel, style }: object & Record<string, any>) => {
    const { TextInput } = jest.requireActual('react-native');
    return <TextInput {...{ onFocus, onBlur, onChangeText, defaultValue, accessibilityLabel, style }} />;
  },
}));
jest.mock('@/components/companion/CompanionAvatar', () => ({
  CompanionAvatar: ({ active }: { active: boolean }) => {
    const { View } = jest.requireActual('react-native');
    return <View testID={active ? 'companion-moving' : 'companion-still'} />;
  },
}));
jest.mock('@/components/onboarding/OnboardingVoiceAnswerSheet', () => ({
  OnboardingVoiceAnswerSheet: ({ onAccept, onClose }: { onAccept: (text: string) => void; onClose: () => void }) => {
    const { Text } = jest.requireActual('react-native');
    return <Text onPress={() => { onAccept('Spoken words.'); onClose(); }}>Use these words</Text>;
  },
}));

const onChangeText = jest.fn();
const input = (props: Partial<React.ComponentProps<typeof LifeContextInput>> = {}) => (
  <LifeContextInput value="" onChangeText={onChangeText} colors={DarkColors} isDark {...props} />
);
const hidden = { includeHiddenElements: true };

it('shows the companion with the question, and stills it while the reader writes or speaks', () => {
  render(input());
  expect(screen.getByTestId('companion-moving', hidden)).toBeTruthy();
  fireEvent(screen.getByLabelText('Your life update'), 'focus');
  expect(screen.getByTestId('companion-still', hidden)).toBeTruthy();
  fireEvent(screen.getByLabelText('Your life update'), 'blur');
  fireEvent.press(screen.getByText('Speak'));
  expect(screen.getByTestId('companion-still', hidden)).toBeTruthy();
});

it('leaves the companion to a page that shows its own, and tells it when the reader writes or speaks', () => {
  const onEditingChange = jest.fn();
  const onRecordingChange = jest.fn();
  render(input({ page: true, onEditingChange, onRecordingChange }));
  expect(screen.queryByTestId(/^companion/, hidden)).toBeNull();
  fireEvent(screen.getByLabelText('Your life update'), 'focus');
  expect(onEditingChange).toHaveBeenLastCalledWith(true);

  fireEvent.press(screen.getByText('Speak'));
  expect(onRecordingChange).toHaveBeenLastCalledWith(true);
  fireEvent.press(screen.getByText('Use these words'));
  expect(onChangeText).toHaveBeenCalledWith('Spoken words.');
  expect(onRecordingChange).toHaveBeenLastCalledWith(false);
});

it('gives up room on its page when the words name a crisis, so the help under it shows', () => {
  const room = () => StyleSheet.flatten(screen.getByLabelText('Your life update').props.style).maxHeight as number;
  const { unmount } = render(input({ page: true, value: 'A quiet week.' }));
  const usual = room();
  unmount();
  render(input({ page: true, value: 'I want to end my life.' }));
  expect(room()).toBeLessThan(usual);
});
