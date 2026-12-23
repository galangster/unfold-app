import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';

import { SavedSegment } from '../SavedSegment';

let mockState: Record<string, unknown> = {};

jest.mock('react-native-reanimated', () => ({ Easing: new Proxy({}, { get: () => () => (value: number) => value }) }));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('expo-haptics', () => ({
  ImpactFeedbackStyle: { Light: 'light' },
  NotificationFeedbackType: { Success: 'success' },
  impactAsync: jest.fn(),
  notificationAsync: jest.fn(),
  selectionAsync: jest.fn(),
}));
jest.mock('@/components/icons', () => ({ HighlighterIcon: () => null }));
jest.mock('@/lib/theme', () => ({
  useTheme: () => ({ colors: jest.requireActual('@/constants/colors').Colors, isDark: true }),
}));
jest.mock('@/lib/store', () => ({
  useUnfoldStore: (selector: (state: unknown) => unknown) => selector(mockState),
}));
jest.mock('../SavedRows', () => ({
  SAVED_CARD_GAP: 0,
  SAVED_CARD_RADIUS: 0,
  BookmarkRow: () => null,
  SavedRow: () => null,
  bookmarkAccessibilityLabel: () => 'bookmark row',
  savedItemAccessibilityLabel: (item: { source: string; kind: string }) => `${item.source} ${item.kind} row`,
}));
jest.mock('../SwipeToDeleteRow', () => {
  const { Text } = jest.requireActual('react-native');
  return { SwipeToDeleteRow: ({ accessibilityLabel }: { accessibilityLabel: string }) => <Text>{accessibilityLabel}</Text> };
});

const highlight = { id: 'h1', devotionalId: 'd1', devotionalTitle: 'Series', dayNumber: 1, dayTitle: 'Day', highlightedText: 'A line', color: 'gold', createdAt: '2026-12-20T00:00:00.000Z' };
const verse = { id: 'b1', bookId: 19, bookName: 'Psalms', chapter: 27, verseStart: 14, verseEnd: 14, text: 'Wait', color: 'yellow', translation: 'BSB', createdAt: '2026-12-21T00:00:00.000Z' };
const verseNote = { ...verse, id: 'b2', verseStart: 1, verseEnd: 1, note: 'Remember this', createdAt: '2026-12-22T00:00:00.000Z' };

const base = { highlights: [], bibleHighlights: [], bookmarks: [], devotionals: [] };
const chips = (view: ReturnType<typeof render>) =>
  view.getAllByRole('button').map((node) => node.props.accessibilityLabel);

it('shows one All chip, and only the choices that lead somewhere', () => {
  mockState = { ...base, highlights: [highlight], bibleHighlights: [verse, verseNote] };
  const view = render(<SavedSegment searchQuery="" onRemove={jest.fn()} />);
  expect(chips(view)).toEqual(['All, 3 items', 'Highlights, 2 items', 'Notes, 1 item', 'Devotional, 1 item', 'Bible, 2 items']);
});

it('leaves out a filter that everything shares', () => {
  mockState = { ...base, bibleHighlights: [verse] };
  const view = render(<SavedSegment searchQuery="" onRemove={jest.fn()} />);
  expect(chips(view)).toEqual(['All, 1 item']);
});

it('combines a kind with a source, and All clears both', () => {
  mockState = { ...base, highlights: [highlight], bibleHighlights: [verse, verseNote] };
  const view = render(<SavedSegment searchQuery="" onRemove={jest.fn()} />);
  fireEvent.press(view.getByLabelText('Highlights, 2 items'));
  fireEvent.press(view.getByLabelText('Bible, 1 item'));
  expect(view.getByText('bible highlight row')).toBeTruthy();
  expect(view.queryByText('devotional highlight row')).toBeNull();
  expect(view.queryByText('bible note row')).toBeNull();
  fireEvent.press(view.getByLabelText('All, 3 items'));
  expect(view.getByText('devotional highlight row')).toBeTruthy();
  expect(view.getByText('bible note row')).toBeTruthy();
});

it('turns a chosen filter off when it is tapped again', () => {
  mockState = { ...base, highlights: [highlight], bibleHighlights: [verse] };
  const view = render(<SavedSegment searchQuery="" onRemove={jest.fn()} />);
  fireEvent.press(view.getByLabelText('Bible, 1 item'));
  expect(view.queryByText('devotional highlight row')).toBeNull();
  fireEvent.press(view.getByLabelText('Bible, 1 item'));
  expect(view.getByText('devotional highlight row')).toBeTruthy();
});
