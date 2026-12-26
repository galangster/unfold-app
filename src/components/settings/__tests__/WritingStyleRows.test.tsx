import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';

const mockUpdateUser = jest.fn();
let mockStyle: Record<string, string> | undefined = { tone: 'poetic', depth: 'simple', faithBackground: 'new', lifeStage: 'student' };
jest.mock('expo-haptics', () => ({ impactAsync: jest.fn(), selectionAsync: jest.fn(), ImpactFeedbackStyle: { Light: 'light' } }));
jest.mock('react-native-gesture-handler', () => ({ TouchableOpacity: jest.requireActual('react-native').TouchableOpacity }));
jest.mock('react-native-reanimated', () => ({ __esModule: true, default: { View: jest.requireActual('react-native').View }, FadeIn: { duration: () => ({ easing: () => undefined }) }, useReducedMotion: () => true }));
jest.mock('@/constants/animations', () => ({ Duration: {}, Ease: {} }));
jest.mock('@/components/icons', () => new Proxy({}, { get: () => () => null }));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ colors: new Proxy({}, { get: () => '#888888' }) }) }));
let mockUser: Record<string, unknown> = {};
jest.mock('@/lib/store', () => ({
  useUnfoldStore: (selector: (state: unknown) => unknown) => selector({ user: { writingStyle: mockStyle, ...mockUser }, updateUser: mockUpdateUser }),
}));

import { WritingStyleRows } from '../WritingStyleSection';

beforeEach(() => { mockUpdateUser.mockClear(); });

it('shows each current choice, and opens one list at a time', () => {
  render(<WritingStyleRows />);
  for (const choice of ['With beauty', 'Keep it simple', 'I’m exploring', 'I’m a student']) expect(screen.getByText(choice)).toBeTruthy();
  fireEvent.press(screen.getByLabelText('Tone'));
  expect(screen.getAllByRole('radio')).toHaveLength(3);
  fireEvent.press(screen.getByLabelText('Life stage'));
  expect(screen.getAllByRole('radio')).toHaveLength(4);
});

it('changes one choice and keeps the others', () => {
  render(<WritingStyleRows />);
  fireEvent.press(screen.getByLabelText('Depth'));
  expect(screen.getByLabelText(/^Keep it simple,/).props.accessibilityState.checked).toBe(true);
  fireEvent.press(screen.getByLabelText(/^Take me deeper,/));
  expect(mockUpdateUser).toHaveBeenCalledWith({
    writingStyle: { tone: 'poetic', depth: 'theological', faithBackground: 'new', lifeStage: 'student' },
  });
});

it('saves the usual choices beside the first one a reader makes', () => {
  mockStyle = undefined;
  render(<WritingStyleRows />);
  fireEvent.press(screen.getByLabelText('Tone'));
  fireEvent.press(screen.getByLabelText(/^Straight to the point,/));
  expect(mockUpdateUser).toHaveBeenCalledWith({ writingStyle: { tone: 'direct', depth: 'balanced', faithBackground: 'growing' } });
});

it('shows and changes how long readings are and which Bible they quote', () => {
  mockUser = { readingDuration: 30, bibleTranslation: 'KJV' };
  render(<WritingStyleRows />);
  expect(screen.getByText('30 minutes')).toBeTruthy();
  expect(screen.getByText('King James Version')).toBeTruthy();
  fireEvent.press(screen.getByLabelText('Length'));
  fireEvent.press(screen.getByLabelText(/^5 minutes,/));
  expect(mockUpdateUser).toHaveBeenLastCalledWith({ readingDuration: 5 });
  fireEvent.press(screen.getByLabelText('Bible translation'));
  fireEvent.press(screen.getByLabelText(/^Berean Standard Bible,/));
  expect(mockUpdateUser).toHaveBeenLastCalledWith({ bibleTranslation: 'BSB' });
});
