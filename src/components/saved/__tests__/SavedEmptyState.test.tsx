import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';

import { SavedSegment } from '../SavedSegment';

const mockNavigate = jest.fn();
jest.mock('react-native-reanimated', () => ({ Easing: new Proxy({}, { get: () => () => (value: number) => value }) }));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), navigate: mockNavigate }) }));
jest.mock('expo-haptics', () => ({
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
  impactAsync: jest.fn(),
  selectionAsync: jest.fn(),
}));
jest.mock('@/components/icons', () => ({ HighlighterIcon: () => null, MagnifyingGlassIcon: () => null }));
jest.mock('@/lib/theme', () => ({
  useTheme: () => ({ colors: jest.requireActual('@/constants/colors').Colors, isDark: true }),
}));
jest.mock('@/lib/store', () => ({
  useUnfoldStore: (selector: (state: unknown) => unknown) =>
    selector({ highlights: [], bibleHighlights: [], bookmarks: [], devotionals: [] }),
}));
jest.mock('../SavedRows', () => ({}));
jest.mock('../SwipeToDeleteRow', () => ({ SwipeToDeleteRow: () => null }));

it('gives a reader with nothing saved a way to go and read', () => {
  const view = render(<SavedSegment searchQuery="" onRemove={jest.fn()} />);
  fireEvent.press(view.getByText('Go to Today'));
  expect(mockNavigate).toHaveBeenCalledWith('/(tabs)/(today)');
});

it('does not offer it for a search with no match', () => {
  const view = render(<SavedSegment searchQuery="hope" onRemove={jest.fn()} />);
  expect(view.getByText('No matches')).toBeTruthy();
  expect(view.queryByText('Go to Today')).toBeNull();
});
