jest.mock('@/components/ProfileEntryButton', () => ({ ProfileEntryButton: () => null }));
jest.mock('@/components/WayBackRow', () => ({ WayBackRow: () => null }));

import React from 'react';
import { StyleSheet, Text } from 'react-native';
import { DarkColors, LightColors } from '@/constants/colors';
import { BIBLE_BOOKS, CATEGORY_LABELS } from '@/lib/bible-constants';
import { bibleHubBookChrome } from '@/constants/bible-hub-category-palette';
import BibleHomeScreen from '../../../app/(tabs)/(bible)/index';

const renderer = jest.requireActual('react-test-renderer');
const { act } = renderer;
import type { FoundVerse } from '@/hooks/useBibleSearch';

const mockBibleWindow = { width: 402, height: 874, scale: 3, fontScale: 1 };
const mockRouter = { push: jest.fn(), replace: jest.fn() };
const mockThemeState = { isDark: true, accent: DarkColors.accent };
const mockBibleDbState = { isReady: true };
const mockStoreState = {
  chaptersRead: [] as number[],
  lastPosition: null as { bookId: number; chapter: number; bookName: string; verse?: number } | null,
  /** Read before the last position. */
  earlier: [] as { bookId: number; chapter: number; bookName: string; verse?: number }[],
};
const mockBibleSearchState = {
  query: '',
  results: [] as Partial<FoundVerse>[],
  reference: null,
  books: [],
  counts: [],
  isSearching: false,
  isError: false,
};
const mockSetBibleQuery = jest.fn((query: string) => { mockBibleSearchState.query = query; });

jest.spyOn(jest.requireActual('react-native'), 'useWindowDimensions').mockImplementation(() => ({
  ...mockBibleWindow,
}));

jest.mock('@shopify/flash-list', () => ({ FlashList: jest.requireActual('react-native').FlatList }));
jest.mock('expo-router', () => ({
  useIsFocused: () => true,
  useRouter: () => mockRouter,
}));

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: 'light' },
}));

jest.mock('react-native-mmkv', () => {
  const store = new Map<string, string | boolean>();
  (globalThis as typeof globalThis & { __bibleHomeMeta: Map<string, string | boolean> }).__bibleHomeMeta = store;
  return {
    MMKV: jest.fn().mockImplementation(() => ({
      getBoolean: (key: string) => {
        const value = store.get(key);
        return typeof value === 'boolean' ? value : true;
      },
      getString: (key: string) => {
        const value = store.get(key);
        return typeof value === 'string' ? value : undefined;
      },
      set: (key: string, value: string | boolean) => {
        store.set(key, value);
      },
      delete: (key: string) => {
        store.delete(key);
      },
    })),
  };
});

jest.mock('react-native-reanimated', () => {
  const { View } = jest.requireActual('react-native');
  return {
    __esModule: true,
    default: { View },
    FadeIn: { duration: () => ({ easing: () => undefined }) },
    FadeInDown: { duration: () => ({ easing: () => undefined }) },
    useReducedMotion: () => true,
    Easing: { bezier: () => (value: number) => value,
      out: jest.fn((value) => value),
      in: jest.fn((value) => value),
      inOut: jest.fn((value) => value),
      cubic: 'cubic',
    },
  };
});

jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual('react-native');
  return { SafeAreaView: View, useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) };
});

jest.mock('@/lib/theme', () => {
  const { DarkColors: dark, LightColors: light } = jest.requireActual('@/constants/colors');
  return {
    useTheme: () => {
      const base = mockThemeState.isDark ? dark : light;
      return {
        colors: { ...base, accent: mockThemeState.accent },
        isDark: mockThemeState.isDark,
      };
    },
  };
});

jest.mock('@/lib/store', () => ({
  useUnfoldStore: (selector: (state: {
    bibleReadingHistory: NonNullable<typeof mockStoreState.lastPosition>[];
    bibleReaderSettings: { translation: 'BSB' };
    bibleChaptersRead: number[];
  }) => unknown) => selector({
    bibleReadingHistory: mockStoreState.lastPosition ? [mockStoreState.lastPosition, ...mockStoreState.earlier] : [],
    bibleReaderSettings: { translation: 'BSB' },
    bibleChaptersRead: mockStoreState.chaptersRead,
  }),
}));

jest.mock('@/components/light/LightPool', () => ({ LightPool: () => null }));
jest.mock('@/lib/useReadingFont', () => ({ useReadingFont: () => ({ body: 'SourceSerif' }) }));
jest.mock('@/hooks/useBibleChapter', () => ({
  useBibleChapter: () => ({ verses: [{ verse: 16, text: 'For God so loved the world.' }] }),
}));

jest.mock('@/hooks/useBibleDb', () => ({
  useBibleDb: () => ({
    isReady: mockBibleDbState.isReady,
    isDownloading: false,
    progress: null,
    download: jest.fn(),
    error: null,
  }),
}));

jest.mock('@/hooks/useBibleSearch', () => ({
  useBibleSearch: () => ({ ...mockBibleSearchState, setQuery: mockSetBibleQuery }),
}));

jest.mock('@/components/bible/DownloadBibleSheet', () => ({
  DownloadBibleSheet: () => {
    const { Text } = jest.requireActual('react-native');
    return <Text>Download the Bible</Text>;
  },
}));

jest.mock('@/components/ui', () => ({
  alpha: jest.requireActual('@/components/ui/utils/alpha').alpha,
  Sheet: ({ visible, children }: { visible: boolean; children: React.ReactNode }) => (visible ? children : null),
}));

jest.mock('@/components/icons', () =>
  new Proxy({}, { get: (_target, prop) => (typeof prop === 'string' ? prop : undefined) }),
);

jest.mock('@/constants/shadows', () => ({
  elevated: () => ({}),
}));

function bibleHomeMeta() {
  return (globalThis as typeof globalThis & { __bibleHomeMeta: Map<string, string | boolean> }).__bibleHomeMeta;
}

function createHome() {
  let tree: { root: any; unmount: () => void; update: (element: React.ReactElement) => void };
  act(() => {
    tree = renderer.create(<BibleHomeScreen />);
  });
  return tree!;
}

function flatten(style: unknown) {
  return StyleSheet.flatten(style) as Record<string, unknown>;
}

const BOOK_NAMES = new Set(BIBLE_BOOKS.map((book) => book.name));

function bookTarget(tree: { root: any }, name: string) {
  return tree.root.findByProps({ accessibilityLabel: name, accessibilityRole: 'button' });
}

function renderedBookNames(tree: { root: any }): string[] {
  const names: string[] = [];
  const seen = new Set<string>();
  for (const node of tree.root.findAll((candidate: { props?: { accessibilityRole?: string; accessibilityLabel?: string; onPress?: unknown } }) => (
    candidate.props?.accessibilityRole === 'button'
    && typeof candidate.props.onPress === 'function'
    && typeof candidate.props.accessibilityLabel === 'string'
    && BOOK_NAMES.has(candidate.props.accessibilityLabel)
  ))) {
    const name = node.props.accessibilityLabel as string;
    if (seen.has(name)) continue;
    seen.add(name);
    names.push(name);
  }
  return names;
}

describe('Bible hub overview restoration', () => {
  beforeEach(() => {
    mockRouter.push.mockReset();
    mockRouter.replace.mockReset();
    mockBibleWindow.width = 402;
    mockBibleWindow.fontScale = 1;
    mockThemeState.isDark = true;
    mockThemeState.accent = DarkColors.accent;
    mockBibleDbState.isReady = true;
    mockStoreState.lastPosition = null;
    mockStoreState.chaptersRead = [];
    mockBibleSearchState.query = '';
    mockBibleSearchState.results = [];
    mockBibleSearchState.isSearching = false;
    mockBibleSearchState.isError = false;
    mockSetBibleQuery.mockClear();
    bibleHomeMeta().clear();
  });

  it('names all 66 books in their order, in groups', () => {
    const tree = createHome();
    expect(renderedBookNames(tree)).toEqual(BIBLE_BOOKS.map((book) => book.name));
    for (const book of BIBLE_BOOKS) {
      const pill = bookTarget(tree, book.name);
      const label = pill.findAllByType(Text)[0];
      expect(label.props.children).toBe(book.name);
      expect(label.props.numberOfLines).toBeUndefined();
      expect(label.props.maxFontSizeMultiplier).toBe(0);
      expect(pill.props.accessibilityState).toEqual({ selected: false });
      expect(flatten(pill.props.style).minHeight).toBeGreaterThanOrEqual(44);
    }
    expect(bookTarget(tree, 'Genesis').props.accessibilityHint).toBe('Law, 50 chapters');
    expect(bookTarget(tree, 'Obadiah').props.accessibilityHint).toBe('Minor Prophets, 1 chapter');
    const words = tree.root.findAllByType(Text).map((node: { props: { children?: unknown } }) => node.props.children);
    expect(words).toEqual(expect.arrayContaining(['Law', CATEGORY_LABELS.paulineEpistles]));
  });

  it('applies single-accent chrome', () => {
    const tree = createHome();
    const genesis = bookTarget(tree, 'Genesis');
    const acts = bookTarget(tree, 'Acts');
    const expectedGenesis = bibleHubBookChrome({
      isDark: true,
      isSelected: false,
      background: DarkColors.background,
      accent: DarkColors.accent,
      text: DarkColors.text,
      inputBackground: DarkColors.inputBackground,
    });
    const expectedActs = bibleHubBookChrome({
      isDark: true,
      isSelected: false,
      background: DarkColors.background,
      accent: DarkColors.accent,
      text: DarkColors.text,
      inputBackground: DarkColors.inputBackground,
    });
    expect(flatten(genesis.props.style).backgroundColor).toBe(expectedGenesis.backgroundColor);
    expect(flatten(genesis.findAllByType(Text)[0].props.style).color).toBe(expectedGenesis.color);
    expect(flatten(acts.findAllByType(Text)[0].props.style).color).toBe(expectedActs.color);
    expect(expectedGenesis.color).toBe(DarkColors.text);
    expect(expectedActs.color).toBe(DarkColors.text);

    act(() => {
      genesis.props.onPress();
    });
    const selected = bookTarget(tree, 'Genesis');
    expect(selected.props.accessibilityState).toEqual({ selected: true });
    expect(flatten(selected.props.style).borderColor).toBe(DarkColors.accent);
    expect(flatten(selected.findAllByType(Text)[0].props.style).color).toBe(DarkColors.accent);

    act(() => {
      tree.unmount();
    });

    mockThemeState.isDark = false;
    const lightNames = createHome();
    const lightGenesis = bookTarget(lightNames, 'Genesis');
    expect(flatten(lightGenesis.findAllByType(Text)[0].props.style).color).toBe(LightColors.text);
    expect(flatten(lightGenesis.props.style).minHeight).toBeGreaterThanOrEqual(44);
  });

  it('uses light-theme ink for selected text so accent fills stay at 4.5:1', () => {
    mockThemeState.isDark = false;
    mockThemeState.accent = LightColors.accent;
    const tree = createHome();
    act(() => {
      bookTarget(tree, 'Genesis').props.onPress();
    });
    const selected = bookTarget(tree, 'Genesis');
    const chrome = bibleHubBookChrome({
      isDark: false,
      isSelected: true,
      background: LightColors.background,
      accent: LightColors.accent,
      text: LightColors.text,
      inputBackground: LightColors.inputBackground,
    });
    expect(flatten(selected.findAllByType(Text)[0].props.style).color).toBe(LightColors.text);
    expect(flatten(selected.props.style).backgroundColor).toBe(chrome.backgroundColor);
    expect(flatten(selected.props.style).borderColor).toBe(LightColors.accent);
  });

  it('opens Genesis chapters and routes one-chapter Obadiah', () => {
    const tree = createHome();
    act(() => { bookTarget(tree, 'Genesis').props.onPress(); });
    expect(bookTarget(tree, 'Genesis').props.accessibilityState).toEqual({ selected: true });
    expect(mockRouter.push).not.toHaveBeenCalled();
    act(() => { tree.root.findByProps({ accessibilityLabel: 'Chapter 3', accessibilityRole: 'button' }).props.onPress(); });
    expect(mockRouter.push).toHaveBeenCalledWith('/(tabs)/(bible)/reader?bookId=1&chapter=3&verse=1');
    act(() => { bookTarget(tree, 'Obadiah').props.onPress(); });
    expect(mockRouter.push).toHaveBeenCalledWith('/(tabs)/(bible)/reader?bookId=31&chapter=1&verse=1');
  });

  it('fills a book as its chapters are read, and lights it once it is finished', () => {
    // Ruth has four chapters, from the 233rd of the Bible.
    mockStoreState.chaptersRead = [233, 234];
    const half = createHome();
    expect(bookTarget(half, 'Ruth').props.accessibilityHint).toContain('2 of 4 chapters read');
    expect(flatten(bookTarget(half, 'Ruth').findAllByType(Text)[0].props.style).color).toBe(DarkColors.text);
    act(() => half.unmount());

    mockStoreState.chaptersRead = [233, 234, 235, 236];
    const whole = createHome();
    expect(flatten(bookTarget(whole, 'Ruth').findAllByType(Text)[0].props.style).color).toBe(DarkColors.accent);
    act(() => bookTarget(whole, 'Ruth').props.onPress());
    expect(whole.root.findAllByProps({ accessibilityLabel: 'Chapter 3, read' }).length).toBeGreaterThan(0);
    act(() => whole.unmount());
  });

  it('shows the words where the reader stopped', () => {
    mockStoreState.lastPosition = { bookId: 43, chapter: 3, bookName: 'John', verse: 16 };
    const tree = createHome();
    const card = tree.root.findByProps({ testID: 'bible-continue', accessibilityRole: 'button' });
    expect(card.findAllByType(Text).map((node: { props: { children?: unknown } }) => node.props.children)).toContain('For God so loved the world.');
    act(() => tree.unmount());
  });

  it('goes back to another book at the verse where it was left', () => {
    mockStoreState.lastPosition = { bookId: 43, chapter: 3, bookName: 'John', verse: 16 };
    mockStoreState.earlier = [{ bookId: 43, chapter: 1, bookName: 'John', verse: 1 }, { bookId: 19, chapter: 23, bookName: 'Psalms', verse: 4 }];
    const tree = createHome();
    act(() => tree.root.findAll((node: { props: { accessibilityLabel?: string; onPress?: unknown } }) =>
      node.props.accessibilityLabel === 'Continue reading Psalm 23' && typeof node.props.onPress === 'function')[0].props.onPress());
    expect(mockRouter.push).toHaveBeenLastCalledWith('/(tabs)/(bible)/reader?bookId=19&chapter=23&verse=4');
    act(() => tree.unmount());
    mockStoreState.earlier = [];
  });

  it('keeps search inline and routes a result to its exact verse', () => {
    mockStoreState.lastPosition = { bookId: 43, chapter: 3, bookName: 'John', verse: 16 };
    mockBibleSearchState.query = 'John 3:16';
    mockBibleSearchState.results = [{
      id: 1,
      bookId: 43,
      chapter: 3,
      verse: 16,
      text: 'For God so loved the world.',
      translation: 'BSB',
      runs: [{ text: 'For God so loved the world.', isLit: false }],
      reference: 'John 3:16',
    }];
    const tree = createHome();
    expect(tree.root.findByProps({ accessibilityLabel: 'Search the Bible' }).props.value).toBe('John 3:16');
    expect(tree.root.findAllByProps({ accessibilityLabel: 'Genesis' })).toHaveLength(0);
    act(() => {
      tree.root.findByProps({ accessibilityLabel: 'John 3:16 BSB. For God so loved the world.' }).props.onPress();
    });
    expect(mockRouter.push).toHaveBeenCalledWith('/(tabs)/(bible)/reader?bookId=43&chapter=3&verse=16&fromSearch=true');

    mockBibleSearchState.query = '';
    mockBibleSearchState.results = [];
    act(() => tree.update(<BibleHomeScreen />));
    expect(renderedBookNames(tree)).toContain('Genesis');
    act(() => {
      tree.root.findByProps({ accessibilityLabel: 'Continue reading John 3 BSB' }).props.onPress();
    });
    expect(mockRouter.push).toHaveBeenCalledWith('/(tabs)/(bible)/reader?bookId=43&chapter=3&verse=16');
  });

  it('updates the continue route when reading history changes while the hub is mounted', () => {
    mockStoreState.lastPosition = { bookId: 43, chapter: 3, bookName: 'John', verse: 2 };
    const tree = createHome();

    mockStoreState.lastPosition = { bookId: 24, chapter: 16, bookName: 'Jeremiah', verse: 18 };
    act(() => {
      tree.update(<BibleHomeScreen />);
    });
    act(() => {
      tree.root.findByProps({ accessibilityLabel: 'Continue reading Jeremiah 16' }).props.onPress();
    });

    expect(mockRouter.push).toHaveBeenCalledWith('/(tabs)/(bible)/reader?bookId=24&chapter=16&verse=18');
  });

  it('keeps first-open reader redirect and the download sheet off the book grid', () => {
    bibleHomeMeta().set('hasSeenBibleHome', false);
    const firstOpen = createHome();
    expect(mockRouter.replace).toHaveBeenCalledWith('/(tabs)/(bible)/reader?bookId=1&chapter=1&verse=1');
    expect(firstOpen.root.findAllByProps({ accessibilityLabel: 'Genesis' })).toHaveLength(0);
    act(() => {
      firstOpen.unmount();
    });

    mockRouter.replace.mockReset();
    bibleHomeMeta().clear();
    mockBibleDbState.isReady = false;
    const downloading = createHome();
    expect(downloading.root.findAllByType(Text).some((node: { props: { children?: unknown } }) => node.props.children === 'Download the Bible')).toBe(true);
    expect(downloading.root.findAllByProps({ accessibilityLabel: 'Genesis' })).toHaveLength(0);
    expect(mockRouter.replace).not.toHaveBeenCalled();
  });
});
