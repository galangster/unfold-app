import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';

import { SavedEmpty, SavedMoreHint, SavedSegment, useSavedList } from '../SavedSegment';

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
jest.mock('@/components/icons', () => ({ HighlighterIcon: () => null, MagnifyingGlassIcon: () => null }));
jest.mock('@/lib/theme', () => ({
  useTheme: () => ({ colors: jest.requireActual('@/constants/colors').Colors, isDark: true }),
}));
jest.mock('@/lib/store', () => ({
  useUnfoldStore: (selector: (state: unknown) => unknown) =>
    selector({ highlights: [], bibleHighlights: [], bookmarks: mockBookmarks, devotionals: [] }),
}));
jest.mock('../SavedRows', () => ({ BookmarkRow: () => null, bookmarkAccessibilityLabel: () => 'Bookmark' }));
jest.mock('../SwipeToDeleteRow', () => ({ SwipeToDeleteRow: () => null }));

/** The Saved page while something is typed in its search. */
function Searched({ query }: { query: string }) {
  const list = useSavedList(query);
  return <><SavedMoreHint list={list} searching />{list.visible.length === 0 ? <SavedEmpty list={list} searching /> : null}</>;
}

it('gives a reader with nothing saved a way to go and read', () => {
  const view = render(<SavedSegment onRemove={jest.fn()} />);
  fireEvent.press(view.getByText('Open today’s reading'));
  expect(mockNavigate).toHaveBeenCalledWith('/(tabs)/(today)');
});

it('does not offer it for a search with no match', () => {
  const view = render(<Searched query="hope" />);
  expect(view.getByText('No matches')).toBeTruthy();
  expect(view.queryByText('Open today’s reading')).toBeNull();
});

describe('how to save more', () => {
  const hint = 'Highlight a line or tap the bookmark while reading, and it lands here.';
  afterEach(() => { mockBookmarks = []; });

  it('shows under a short list, and not while searching', () => {
    mockBookmarks = [bookmark(1)];
    const view = render(<SavedSegment onRemove={jest.fn()} />);
    expect(view.getByText(hint)).toBeTruthy();
    view.unmount();
    expect(render(<Searched query="day" />).queryByText(hint)).toBeNull();
  });

  it('is left out once the list is longer', () => {
    mockBookmarks = [1, 2, 3, 4].map(bookmark);
    const view = render(<SavedSegment onRemove={jest.fn()} />);
    expect(view.queryByText(hint)).toBeNull();
  });
});
