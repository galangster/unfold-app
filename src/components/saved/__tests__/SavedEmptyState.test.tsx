import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';

import { SavedSegment } from '../SavedSegment';

const mockNavigate = jest.fn();
jest.mock('react-native-reanimated', () => ({ Easing: new Proxy({}, { get: () => () => (value: number) => value }) }));
let mockBookmarks: object[] = [];
const bookmark = (n: number) => ({
  id: `b${n}`, devotionalId: 'd1', devotionalTitle: 'Series', dayNumber: n, dayTitle: `Day ${n}`,
  scriptureReference: 'Psalm 27:14', scriptureText: 'Wait for the Lord.', savedAt: '2026-12-01T00:00:00.000Z',
});
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), navigate: mockNavigate }) }));
jest.mock('expo-haptics', () => ({
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
  impactAsync: jest.fn(),
  selectionAsync: jest.fn(),
}));
jest.mock('@/components/icons', () => ({ HighlighterIcon: () => null }));
jest.mock('@/lib/theme', () => ({
  useTheme: () => ({ colors: jest.requireActual('@/constants/colors').Colors, isDark: true }),
}));
jest.mock('@/lib/store', () => ({
  useUnfoldStore: (selector: (state: unknown) => unknown) =>
    selector({ highlights: [], bibleHighlights: [], bookmarks: mockBookmarks, devotionals: [] }),
}));
jest.mock('../SavedRows', () => ({ BookmarkRow: () => null, bookmarkAccessibilityLabel: () => 'Bookmark' }));
jest.mock('../SwipeToDeleteRow', () => ({ SwipeToDeleteRow: () => null }));

it('gives a reader with nothing saved a way to go and read', () => {
  const view = render(<SavedSegment onRemove={jest.fn()} />);
  fireEvent.press(view.getByText('Open today’s reading'));
  expect(mockNavigate).toHaveBeenCalledWith('/(tabs)/(today)');
});

describe('how to save more', () => {
  const hint = 'Highlight a line or tap the bookmark while reading, and it lands here.';
  afterEach(() => { mockBookmarks = []; });

  it('shows under a short list', () => {
    mockBookmarks = [bookmark(1)];
    const view = render(<SavedSegment onRemove={jest.fn()} />);
    expect(view.getByText(hint)).toBeTruthy();
  });

  it('is left out once the list is longer', () => {
    mockBookmarks = [1, 2, 3, 4].map(bookmark);
    const view = render(<SavedSegment onRemove={jest.fn()} />);
    expect(view.queryByText(hint)).toBeNull();
  });
});
