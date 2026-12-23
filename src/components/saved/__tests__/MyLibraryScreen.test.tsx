import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';

import MyContentScreen from '@/app/(tabs)/(you)/my-content';

let mockParams: Record<string, string> = {};
const mockPush = jest.fn();
const mockRemoveBookmark = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, navigate: jest.fn() }),
  useLocalSearchParams: () => mockParams,
  useFocusEffect: (effect: () => void) => jest.requireActual('react').useEffect(effect, [effect]),
}));
jest.mock('expo-haptics', () => ({
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success' },
  impactAsync: jest.fn(),
  notificationAsync: jest.fn(),
  selectionAsync: jest.fn(),
}));
jest.mock('@shopify/flash-list', () => ({ FlashList: jest.requireActual('react-native').FlatList }));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: jest.requireActual('react-native').View }));
jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: { View: jest.requireActual('react-native').View },
  FadeIn: { duration: () => ({ easing: () => undefined }) },
  Easing: { bezier: () => undefined, inOut: () => undefined, out: () => undefined, cubic: undefined, ease: undefined },
  useReducedMotion: () => true,
}));
jest.mock('@/components/icons', () => ({ HighlighterIcon: () => null, MagnifyingGlassIcon: () => null, XIcon: () => null }));
jest.mock('@/components/ui/ScreenHeader', () => ({ ScreenHeader: () => null }));
jest.mock('@/components/ui/Input', () => ({ Input: () => null }));
jest.mock('@/hooks/useAdaptiveLayout', () => ({ useAdaptiveLayout: () => ({ clusterMaxWidth: 600 }) }));
jest.mock('@/hooks/useCrossTabBack', () => ({ useCrossTabBack: () => ({ handleBack: jest.fn() }) }));
jest.mock('@/lib/theme', () => ({
  useTheme: () => ({ colors: jest.requireActual('@/constants/colors').Colors, isDark: true }),
}));
jest.mock('@/components/UndoToast', () => {
  const { Text } = jest.requireActual('react-native');
  return { UndoToast: ({ visible, message }: { visible: boolean; message: string }) => (visible ? <Text>{message}</Text> : null) };
});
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
    devotionals: [],
    highlights: [{ id: 'devotional-line', devotionalId: 'd1', dayNumber: 1, highlightedText: 'A line', color: 'gold', createdAt: at }],
    bibleHighlights: [{ id: 'bible-verse', bookId: 19, bookName: 'Psalms', chapter: 27, verseStart: 14, verseEnd: 14, text: 'Wait', color: 'yellow', createdAt: at }],
    bookmarks: [{ id: 'bookmark', devotionalId: 'd1', dayNumber: 2, dayTitle: 'Bread', scriptureReference: 'Psalm 27', scriptureText: 'Wait', savedAt: at }],
    removeHighlight: jest.fn(),
    removeBibleHighlight: jest.fn(),
    removeBookmark: (id: string) => mockRemoveBookmark(id),
  };
  return { useUnfoldStore: (selector: (value: unknown) => unknown) => selector(state) };
});

beforeEach(() => {
  mockParams = {};
  jest.clearAllMocks();
});

it('lists highlights, verses and bookmarks together', () => {
  const view = render(<MyContentScreen />);
  for (const id of ['devotional-line', 'bible-verse', 'bookmark']) expect(view.getByText(id)).toBeTruthy();
});

it.each([
  [{ tab: 'bookmarks', from: 'home' }, ['bookmark']],
  [{ tab: 'highlights', source: 'bible', from: 'bible' }, ['bible-verse']],
  [{ tab: 'highlights', source: 'devotional' }, ['devotional-line', 'bookmark']],
  [{ tab: 'highlights', type: 'highlights' }, ['devotional-line', 'bible-verse']],
  [{ tab: 'nonsense', source: 'nonsense' }, ['devotional-line', 'bible-verse', 'bookmark']],
])('opens the link %j on the right filter', (params, shown) => {
  mockParams = params as Record<string, string>;
  const view = render(<MyContentScreen />);
  expect(['devotional-line', 'bible-verse', 'bookmark'].filter((id) => view.queryByText(id))).toEqual(shown);
});

it('follows a second link while it is already open', () => {
  mockParams = { tab: 'bookmarks' };
  const view = render(<MyContentScreen />);
  mockParams = { tab: 'highlights', source: 'bible' };
  view.rerender(<MyContentScreen />);
  expect(view.queryByText('bookmark')).toBeNull();
  expect(view.getByText('bible-verse')).toBeTruthy();
});

it("opens a bookmark in the reader of the tab it was opened from", () => {
  const view = render(<MyContentScreen hostTab="(study)" />);
  fireEvent.press(view.getByText('bookmark'));
  expect(mockPush).toHaveBeenCalledWith({
    pathname: '/(tabs)/(study)/reading',
    params: { devotionalId: 'd1', dayNumber: '2', bookmarkId: 'bookmark' },
  });
});

it('removes a saved thing and offers Undo', () => {
  jest.useFakeTimers();
  const view = render(<MyContentScreen />);
  fireEvent(view.getByText('bookmark'), 'longPress');
  expect(mockRemoveBookmark).toHaveBeenCalledWith('bookmark');
  expect(view.getByText('Bookmark removed')).toBeTruthy();
  act(() => jest.runOnlyPendingTimers());
  jest.useRealTimers();
});
