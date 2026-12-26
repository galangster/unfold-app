import type { ReactNode } from 'react';
import renderer, { act, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';
import { SearchPrompt } from '@/components/bible/search/SearchPrompt';
import { SearchResults, submitSearch } from '@/components/bible/search/SearchResults';
import type { BibleSearch, FoundVerse } from '@/hooks/useBibleSearch';
import { keepSearch, forgetSearches, recentSearches } from '@/lib/bible-recent-searches';
import { BOOK_BY_ID } from '@/lib/bible-constants';

jest.mock('@shopify/flash-list', () => ({ FlashList: jest.requireActual('react-native').FlatList }));
jest.mock('@/lib/mmkv-storage', () => {
  const kept = new Map<string, string>();
  return { mmkvStorage: { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => kept.set(key, value), removeItem: (key: string) => kept.delete(key) } };
});
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ isDark: true, colors: { text: '#ffffff', accent: '#ddaa55' } }) }));
jest.mock('@/lib/useReadingFont', () => ({ useReadingFont: () => ({ body: 'Reading' }) }));
jest.mock('@/components/icons', () => new Proxy({}, { get: (_target, name) => (name === '__esModule' ? true : () => null) }));
jest.mock('react-native-reanimated', () => ({ __esModule: true, default: { View: jest.requireActual('react-native').View } }));
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ reducedMotion: true, entering: () => undefined, exiting: () => undefined }) }));
jest.mock('@/lib/arrive', () => ({ Arrive: { quick: () => undefined } }));
jest.mock('@/components/ui', () => ({
  Sheet: ({ visible, onClose, children }: { visible: boolean; onClose: () => void; children: (dismiss: () => void) => ReactNode }) => (visible ? children(onClose) : null),
}));

const loved: FoundVerse = {
  id: 1, bookId: 43, chapter: 3, verse: 16, translation: 'BSB', text: 'God so loved the world', marked: '', reference: 'John 3:16',
  runs: [{ text: 'God so ', isLit: false }, { text: 'loved', isLit: true }, { text: ' the world', isLit: false }],
};
const search = (more: Partial<BibleSearch> = {}): BibleSearch => ({
  isReady: true, query: 'love', setQuery: jest.fn(), searched: 'love', results: [loved], reference: null, books: [],
  counts: [{ bookId: 19, count: 1201 }, { bookId: 43, count: 40 }], total: 1241,
  place: 'all', setPlace: jest.fn(), order: 'best', setOrder: jest.fn(),
  readMore: jest.fn(), isSearching: false, isError: false, isIncomplete: false, retry: jest.fn(), ...more,
});

const onOpen = jest.fn();
const onOpenBook = jest.fn();
let tree: ReactTestRenderer;
const show = (given: BibleSearch) => act(() => {
  tree = renderer.create(<SearchResults search={given} onOpen={onOpen} onOpenBook={onOpenBook} bottom={0} />);
});
const press = (label: string) => act(() => {
  tree.root.findAll((node) => node.props.accessibilityLabel === label && typeof node.props.onPress === 'function')[0].props.onPress();
});
const shown = () => tree.root.findAll((node) => typeof node.props.children === 'string').map((node) => node.props.children).join('|');

beforeEach(() => { jest.clearAllMocks(); forgetSearches(); });
afterEach(() => act(() => tree.unmount()));

it('lights the words that were looked for and opens the verse', () => {
  show(search());
  const lit = tree.root.findAll((node) => node.props.children === 'loved' && node.props.style);
  expect(lit[0].props.style).toEqual({ color: '#ddaa55' });
  // A long verse is not cut, or its lit words could be past the end.
  expect(tree.root.findAll((node) => node.props.numberOfLines !== undefined && node.findAll((inner: ReactTestInstance) => inner === lit[0]).length > 0)).toHaveLength(0);
  press('John 3:16 BSB. God so loved the world');
  expect(onOpen).toHaveBeenCalledWith(43, 3, 16);
  expect(recentSearches()).toEqual(['love']);
});

it('says how many there are and goes to a testament, a book or the order of the Bible', () => {
  const given = search();
  show(given);
  expect(shown()).toContain('1,241 verses');
  press('New Testament, 40 verses');
  expect(given.setPlace).toHaveBeenLastCalledWith('new');
  press('Choose a book');
  press('Psalms, 1,201 verses');
  expect(given.setPlace).toHaveBeenLastCalledWith(19);
  expect(shown()).not.toContain('by book');
  press('In Bible order');
  expect(given.setOrder).toHaveBeenCalledWith('bible');
});

it('leaves out a testament without the words', () => {
  show(search({ counts: [{ bookId: 1, count: 2 }, { bookId: 2, count: 1 }], total: 3 }));
  expect(shown()).toContain('Old Testament');
  expect(shown()).not.toContain('New Testament');
});

it('offers the book or the place that the words name, above the verses', () => {
  show(search({ query: 'mark', books: [BOOK_BY_ID[41]] }));
  press('Go to Mark');
  expect(onOpenBook).toHaveBeenCalledWith(BOOK_BY_ID[41]);
  act(() => tree.unmount());
  show(search({ query: 'ps 23', reference: { bookId: 19, chapter: 23 }, counts: [], results: [] }));
  expect(shown()).not.toContain('No verses found');
  press('Go to Psalm 23');
  expect(onOpen).toHaveBeenCalledWith(19, 23, undefined);
});

it('tells nothing found from a search that failed', () => {
  const none = { results: [], counts: [], total: 0 };
  show(search(none));
  expect(shown()).toContain('No verses found');
  act(() => tree.unmount());
  const failed = search({ ...none, isError: true });
  show(failed);
  press('Try again');
  expect(failed.retry).toHaveBeenCalled();
  act(() => tree.unmount());
  for (const nothingAsked of [{ query: 'l' }, { isReady: false }]) {
    show(search({ ...none, ...nothingAsked }));
    expect(shown()).not.toContain('No verses found');
    act(() => tree.unmount());
  }
});

it('offers what was looked for lately until it is cleared', () => {
  keepSearch('steadfast love');
  const onPick = jest.fn();
  act(() => { tree = renderer.create(<SearchPrompt onPick={onPick} />); });
  press('Search for steadfast love');
  expect(onPick).toHaveBeenCalledWith('steadfast love');
  press('Clear recent searches');
  expect(shown()).not.toContain('steadfast love');
  expect(recentSearches()).toEqual([]);
  expect(shown()).toContain('Try a word or a theme');
});

it('keeps the verses when a part failed, and offers to try again', () => {
  const partly = search({ isIncomplete: true });
  show(partly);
  expect(shown()).toContain('loved');
  press('Try again');
  expect(partly.retry).toHaveBeenCalled();
});

it('keeps the words when the search key is pressed, and goes to the place they name', () => {
  show(search());
  submitSearch(search({ query: 'l' }), onOpen);
  expect(recentSearches()).toEqual([]);
  submitSearch(search({ query: ' hope ' }), onOpen);
  expect(onOpen).not.toHaveBeenCalled();
  submitSearch(search({ query: 'ps 23', reference: { bookId: 19, chapter: 23 } }), onOpen);
  expect(onOpen).toHaveBeenCalledWith(19, 23, undefined);
  expect(recentSearches()).toEqual(['ps 23', 'hope']);
});

it('goes back to the top for other words, and stays where it is while the same ones load on', () => {
  show(search());
  const list = tree.root.findByProps({ testID: 'bible-search-results' });
  expect(list.props.maintainVisibleContentPosition).toEqual({ disabled: true });
  const toTop = jest.spyOn(jest.requireActual('react-native').FlatList.prototype, 'scrollToOffset').mockImplementation(() => undefined);
  const again = (given: BibleSearch) => act(() => tree.update(<SearchResults search={given} onOpen={onOpen} onOpenBook={onOpenBook} bottom={0} />));
  again(search({ results: [loved, { ...loved, id: 2 }] }));
  expect(toTop).not.toHaveBeenCalled();
  again(search({ query: 'mercy' }));
  expect(toTop).toHaveBeenCalledWith({ offset: 0, animated: false });
  toTop.mockRestore();
});
