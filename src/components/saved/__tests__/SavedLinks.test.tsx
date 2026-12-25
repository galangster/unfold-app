import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';

import { SavedTab } from './SavedTab';
import { savedFilterFromLink, savedHref, savedLinkFrom } from '@/lib/saved-link';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, navigate: jest.fn() }) }));
jest.mock('expo-haptics', () => ({
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
  impactAsync: jest.fn(),
  selectionAsync: jest.fn(),
}));
jest.mock('react-native-reanimated', () => ({ Easing: new Proxy({}, { get: () => () => (value: number) => value }) }));
jest.mock('@/components/icons', () => ({ HighlighterIcon: () => null }));
jest.mock('@/lib/theme', () => ({
  useTheme: () => ({ colors: jest.requireActual('@/constants/colors').Colors, isDark: true }),
}));
const mockTo = jest.fn();
jest.mock('@/components/WayBackRow', () => ({ WayBackRow: ({ to, onUsed }: { to: unknown; onUsed: () => void }) => { mockTo(to, onUsed); return null; } }));
jest.mock('../SavedRows', () => ({
  BookmarkRow: () => null,
  SavedRow: () => null,
  bookmarkAccessibilityLabel: (item: { id: string }) => item.id,
  savedItemAccessibilityLabel: (item: { id: string }) => item.id,
}));
jest.mock('../SwipeToDeleteRow', () => {
  const { Pressable, Text } = jest.requireActual('react-native');
  return {
    SwipeToDeleteRow: (props: { accessibilityLabel: string; onPress: () => void; onDelete: () => void }) => (
      <Pressable onPress={props.onPress} onLongPress={props.onDelete}>
        <Text>{props.accessibilityLabel}</Text>
      </Pressable>
    ),
  };
});
jest.mock('@/lib/store', () => {
  const at = '2026-12-20T08:00:00.000Z';
  const state = {
    devotionals: [{ id: 'd1', days: [{ dayNumber: 5, title: 'Named before you spoke' }] }],
    highlights: [{ id: 'devotional-line', devotionalId: 'd1', dayNumber: 1, highlightedText: 'A line', color: 'gold', createdAt: at }],
    bibleHighlights: [{ id: 'bible-verse', bookId: 19, bookName: 'Psalms', chapter: 27, verseStart: 14, verseEnd: 14, text: 'Wait', color: 'yellow', createdAt: at }],
    bookmarks: [{ id: 'bookmark', devotionalId: 'd1', dayNumber: 2, dayTitle: 'Bread', scriptureReference: 'Psalm 27', scriptureText: 'Wait', savedAt: at }],
    removeHighlight: jest.fn(),
    removeBibleHighlight: jest.fn(),
    removeBookmark: jest.fn(),
  };
  return { useUnfoldStore: (selector: (value: unknown) => unknown) => selector(state) };
});

const ALL = ['devotional-line', 'bible-verse', 'bookmark'];
const shownIn = (view: ReturnType<typeof render>) => ALL.filter((id) => view.queryByText(id));

it('lists highlights, verses and bookmarks together', () => {
  expect(shownIn(render(<SavedTab />))).toEqual(ALL);
});

it.each([
  [{ type: 'bookmarks' as const }, ['bookmark']],
  [{ source: 'bible' as const }, ['bible-verse']],
  [{ source: 'devotional' as const }, ['devotional-line', 'bookmark']],
  [{ type: 'highlights' as const }, ['devotional-line', 'bible-verse']],
  [{}, ALL],
])('opens a link for %j on the right filter', (filter, shown) => {
  const link = savedFilterFromLink(savedHref(filter).params);
  expect(shownIn(render(<SavedTab link={link} />))).toEqual(shown);
});

it('leads back to the reading it was opened from, and to none left over from an earlier link', () => {
  const from = { tab: '(today)' as const, devotionalId: 'd1', dayNumber: 5 };
  const onWentBack = jest.fn();
  const link = savedLinkFrom(savedHref({ source: 'devotional', from }).params);
  render(<SavedTab link={link} from={link.from} onWentBack={onWentBack} />);
  // The row tells the Journal when it has been used.
  expect(mockTo).toHaveBeenLastCalledWith(expect.objectContaining({
    title: 'Named before you spoke',
    href: { pathname: '/(tabs)/(today)/reading', params: { devotionalId: 'd1', dayNumber: '5' } },
  }), onWentBack);
  // An open Journal keeps the params that a new link doesn't name.
  const params = { ...savedHref({ from }).params, ...savedHref({ source: 'bible' }).params };
  expect(savedLinkFrom(params)).toEqual({ source: 'bible', type: 'all' });
});

it('reads the links of older versions, and ignores what it does not know', () => {
  expect(savedFilterFromLink({ tab: 'bookmarks' })).toEqual({ source: 'all', type: 'bookmarks' });
  expect(savedFilterFromLink({ tab: 'highlights', source: 'bible' })).toEqual({ source: 'bible', type: 'all' });
  expect(savedFilterFromLink({ tab: 'nonsense', source: 'nonsense' })).toEqual({ source: 'all', type: 'all' });
});

it('follows a second link while it is already open', () => {
  const view = render(<SavedTab link={{ source: 'all', type: 'bookmarks' }} />);
  view.rerender(<SavedTab link={{ source: 'bible', type: 'all' }} />);
  expect(shownIn(view)).toEqual(['bible-verse']);
});

it('starts from what the link asked for each time it is opened, and keeps the reader’s own filter while it is', () => {
  const link = { source: 'all', type: 'all' } as const;
  const view = render(<SavedTab link={link} />);
  fireEvent.press(view.getByLabelText('Bookmarks, 1 item'));
  view.rerender(<SavedTab link={link} />);
  expect(shownIn(view)).toEqual(['bookmark']);
  view.rerender(<SavedTab link={link} open={false} />);
  expect(shownIn(view)).toEqual([]);
  view.rerender(<SavedTab link={link} />);
  expect(shownIn(view)).toEqual(ALL);
});

it('opens a bookmark in the reader', () => {
  const view = render(<SavedTab />);
  fireEvent.press(view.getByText('bookmark'));
  expect(mockPush).toHaveBeenCalledWith({
    pathname: '/(tabs)/(today)/reading',
    params: { devotionalId: 'd1', dayNumber: '2', bookmarkId: 'bookmark' },
  });
});
