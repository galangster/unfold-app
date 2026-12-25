import React from 'react';
import { Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';
jest.mock('@/components/companion/CompanionLookOptions', () => ({ CompanionLookOptions: 'CompanionLookOptions' }));
jest.mock('../CompanionNameField', () => ({ CompanionNameField: 'CompanionNameField' }));
import { CompanionPersonalitySection } from '../CompanionPersonalitySection';

const mockUpdateUser = jest.fn();
const mockPush = jest.fn();
const mockProfile = { companionMemory: undefined as unknown, companionPersonality: undefined as string | undefined, writingStyle: { tone: 'poetic' } };
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('expo-haptics', () => ({ selectionAsync: jest.fn(), impactAsync: jest.fn(), ImpactFeedbackStyle: {} }));
jest.mock('react-native-gesture-handler', () => ({ TouchableOpacity: require('react-native').TouchableOpacity }));
jest.mock('@/components/icons', () => new Proxy({}, { get: () => () => null }));
jest.mock('react-native-reanimated', () => ({ __esModule: true, default: { View: jest.requireActual('react-native').View }, FadeIn: { duration: () => ({ easing: () => undefined }) }, useReducedMotion: () => true }));
jest.mock('@/constants/animations', () => ({ Duration: {}, Ease: {} }));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ colors: { text: '#fff', textMuted: '#aaa', accent: '#c8a55c', border: '#333', inputBackground: '#111' } }) }));
let mockCompanionName: string | null = null;
jest.mock('@/lib/store', () => ({
  useUnfoldStore: (selector: (state: Record<string, unknown>) => unknown) => selector({
    user: mockProfile,
    companionName: mockCompanionName,
    updateUser: mockUpdateUser,
  }),
}));

/** The choices sit under one row until it is opened. */
const openChoices = (tree: renderer.ReactTestRenderer) => act(() => {
  tree.root.findAll((node) => /^How .* talks$/.test(String(node.props.accessibilityLabel ?? '')) && typeof node.props.onPress === 'function')[0].props.onPress();
});

it('changes the selected personality without writing devotional preferences', () => {
  let tree!: renderer.ReactTestRenderer;
  act(() => { tree = renderer.create(<CompanionPersonalitySection />); });
  openChoices(tree);
  const option = (label: string) => tree.root.findAll((node) => node.props.accessibilityRole === 'radio' && String(node.props.accessibilityLabel).startsWith(`${label},`))[0];
  expect(option('Gentle').props.accessibilityState.checked).toBe(true);
  act(() => { option('Thoughtful').props.onPress(); });
  expect(mockUpdateUser).toHaveBeenCalledWith({ companionPersonality: 'thoughtful' });
  mockProfile.companionPersonality = 'thoughtful';
  act(() => { tree.update(<CompanionPersonalitySection />); });
  expect(option('Thoughtful').props.accessibilityState.checked).toBe(true);
  expect(option('Gentle').props.accessibilityState.checked).toBe(false);
  expect(mockProfile.writingStyle).toEqual({ tone: 'poetic' });
  act(() => { tree.unmount(); });
});

it('repairs an invalid saved personality when Gentle is selected', () => {
  mockProfile.companionPersonality = 'unknown';
  mockUpdateUser.mockClear();
  let tree!: renderer.ReactTestRenderer;
  act(() => { tree = renderer.create(<CompanionPersonalitySection />); });
  openChoices(tree);
  const gentle = tree.root.findAll((node) => node.props.accessibilityRole === 'radio' && String(node.props.accessibilityLabel).startsWith('Gentle,'))[0];
  expect(gentle.props.accessibilityState.checked).toBe(true);
  act(() => { gentle.props.onPress(); });
  expect(mockUpdateUser).toHaveBeenCalledWith({ companionPersonality: 'gentle' });
  act(() => { tree.unmount(); });
});

it('names the saved Companion in the description, and says your Companion when none is saved', () => {
  const description = (tree: renderer.ReactTestRenderer) => tree.root
    .findAllByType(Text)
    .map((node) => [node.props.children].flat().join(''))
    .find((text) => text.startsWith('Choose how'));
  let tree!: renderer.ReactTestRenderer;
  act(() => { tree = renderer.create(<CompanionPersonalitySection />); });
  openChoices(tree);
  expect(description(tree)).toContain('Choose how your Companion talks with you.');

  mockCompanionName = 'Selah';
  act(() => { tree.update(<CompanionPersonalitySection />); });
  expect(description(tree)).toContain('Choose how Selah talks with you.');
  mockCompanionName = null;
  act(() => { tree.unmount(); });
});

it('opens the name or the look, one at a time, and Done closes the name', () => {
  let tree!: renderer.ReactTestRenderer;
  act(() => { tree = renderer.create(<CompanionPersonalitySection />); });
  const press = (label: RegExp) => act(() => {
    tree.root.findAll((node) => label.test(String(node.props.accessibilityLabel ?? '')) && typeof node.props.onPress === 'function')[0].props.onPress();
  });
  const shown = (part: string) => tree.root.findAll((node) => String(node.type) === part).length;
  press(/^Name/);
  expect([shown('CompanionNameField'), shown('CompanionLookOptions')]).toEqual([1, 0]);
  press(/ looks/);
  expect([shown('CompanionNameField'), shown('CompanionLookOptions')]).toEqual([0, 1]);
  press(/^Name/);
  act(() => { tree.root.findAll((node) => String(node.type) === 'CompanionNameField')[0].props.onDone(); });
  expect(shown('CompanionNameField')).toBe(0);
  act(() => { tree.unmount(); });
});

it.each([
  [undefined, 'Nothing yet'],
  [{ on: true, notes: [{ id: 'a', text: 'You sing.', at: 1 }] }, '1 thing'],
  [{ on: true, notes: [{ id: 'a', text: 'You sing.', at: 1 }, { id: 'b', text: 'You run.', at: 2 }] }, '2 things'],
  [{ on: false, notes: [{ id: 'a', text: 'You sing.', at: 1 }] }, 'Off'],
])('says how much is remembered, and opens it', (memory, detail) => {
  mockProfile.companionMemory = memory;
  let tree!: renderer.ReactTestRenderer;
  act(() => { tree = renderer.create(<CompanionPersonalitySection />); });
  const row = tree.root.findAll((node) => node.props.testID === 'settings-companion-memory' && typeof node.props.onPress === 'function')[0];
  expect(row.props.detail).toBe(detail);
  act(() => { row.props.onPress(); });
  expect(mockPush).toHaveBeenLastCalledWith('/companion-memory');
  act(() => { tree.unmount(); });
});
