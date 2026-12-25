import { act, renderHook } from '@testing-library/react-native';
import { buildSavedEntries } from '@/lib/saved-items';
import { useUnfoldStore, type BibleHighlight, type Bookmark, type Highlight } from '@/lib/store';
import { useSavedUndo } from '../SavedSegment';

jest.mock('@/lib/haptics', () => ({ Touch: { success: jest.fn() } }));
jest.mock('@/lib/sync-outbox', () => ({ enqueueSyncChanges: jest.fn(), removeSyncChangesForRecords: jest.fn() }));
jest.mock('expo-router', () => ({ useRouter: jest.fn() }));
jest.mock('@/lib/theme', () => ({ useTheme: jest.fn() }));
jest.mock('@/components/icons', () => ({}));
jest.mock('../SavedRows', () => ({}));
jest.mock('../SwipeToDeleteRow', () => ({}));
jest.mock('react-native-reanimated', () => ({ Easing: new Proxy({}, { get: () => () => (value: number) => value }) }));
jest.mock('@/lib/store', () => {
  const { create } = jest.requireActual('zustand');
  return {
    useUnfoldStore: create((set: (change: (state: Record<string, { id: string }[]>) => Record<string, { id: string }[]>) => void) => {
      const without = (list: string) => (id: string) => set((state) => ({ [list]: state[list].filter((item) => item.id !== id) }));
      return { removeHighlight: without('highlights'), removeBibleHighlight: without('bibleHighlights'), removeBookmark: without('bookmarks') };
    }),
  };
});
jest.mock('@/components/WayBackRow', () => ({ WayBackRow: () => null }));

const at = '2026-12-20T08:00:00.000Z';
const highlight = { id: 'line', devotionalId: 'd1', devotionalTitle: 'Peace', dayNumber: 1, dayTitle: 'One', highlightedText: 'A line', color: 'yellow', createdAt: at } as Highlight;
const verse = { id: 'verse', bookId: 19, bookName: 'Psalms', chapter: 27, verseStart: 14, verseEnd: 14, text: 'Wait', color: 'yellow', createdAt: at } as unknown as BibleHighlight;
const bookmark = { id: 'mark', devotionalId: 'd1', devotionalTitle: 'Peace', dayNumber: 2, dayTitle: 'Bread', scriptureReference: 'Psalm 27', scriptureText: 'Wait', savedAt: at } as Bookmark;

const saved = () => {
  const { highlights, bibleHighlights, bookmarks } = useUnfoldStore.getState();
  return [...highlights, ...bibleHighlights, ...bookmarks].map(({ id }) => id).sort();
};
const entry = (id: string) => {
  const { highlights, bibleHighlights, bookmarks } = useUnfoldStore.getState();
  return buildSavedEntries(highlights, bibleHighlights, bookmarks, []).find((candidate) => candidate.id === id)!;
};

beforeEach(() => {
  jest.useFakeTimers();
  useUnfoldStore.setState({ highlights: [highlight], bibleHighlights: [verse], bookmarks: [bookmark], devotionals: [] });
});
afterEach(() => jest.useRealTimers());

it.each(['line', 'verse', 'mark'])('removes a saved %s, and Undo brings it back', (id) => {
  const { result } = renderHook(() => useSavedUndo());
  act(() => result.current.remove(entry(id)));
  expect(saved()).toEqual(['line', 'mark', 'verse'].filter((kept) => kept !== id));
  expect(result.current.visible).toBe(true);
  act(() => result.current.undo());
  expect(saved()).toEqual(['line', 'mark', 'verse']);
  expect(result.current.visible).toBe(false);
});

it('brings back all that was removed one after another, until the offer has passed', () => {
  const { result } = renderHook(() => useSavedUndo());
  act(() => result.current.remove(entry('line')));
  act(() => result.current.remove(entry('mark')));
  act(() => result.current.undo());
  expect(saved()).toEqual(['line', 'mark', 'verse']);
  act(() => result.current.remove(entry('verse')));
  act(() => { jest.advanceTimersByTime(result.current.duration); });
  act(() => result.current.undo());
  expect(saved()).toEqual(['line', 'mark']);
});
