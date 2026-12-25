jest.mock('@/components/ProfileEntryButton', () => ({ ProfileEntryButton: () => null }));

/**
 * Notebook search ran over the note's stored content, which is editor HTML —
 * so "div", "h2" or "br" matched every note while matching nothing the user
 * had written, and a word that only appeared inside markup was a false hit.
 * Search now runs over the plain text (memoised per note). This drives the
 * REAL hub screen.
 */
import React from 'react';
import { FlatList, TextInput, TouchableOpacity, View } from 'react-native';

// react-test-renderer types are not installed in this app; keep this aligned
// with the existing component-test pattern.
const renderer = require('react-test-renderer');
const { act } = renderer;

const mockPush = jest.fn();
let mockParams: Record<string, string> = {};
/** What the stand-ins for the folder parts were last given. */
const mockShown: Record<string, any> = {};

jest.mock('expo-router', () => ({
  useIsFocused: () => true,
  useLocalSearchParams: () => mockParams,
  useRouter: () => ({ canGoBack: () => true, push: (...args: unknown[]) => mockPush(...args),
  useSegments: () => [],
  useNavigation: () => ({ getState: () => ({ index: 1, routes: [] }) }),
    back: jest.fn(),
    replace: jest.fn(),
  }),
}));

jest.mock('react-native-safe-area-context', () => {
  const { View } = require('react-native');
  return {
    SafeAreaView: View,
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  };
});

jest.mock('@/hooks/useAccessibility', () => ({
  useAccessibleAnimation: () => ({
    reducedMotion: true,
    entering: () => undefined,
    exiting: () => undefined,
  }),
}));

jest.mock('react-native-reanimated', () => {
  const { View, Text: RNText, FlatList, ScrollView } = require('react-native');
  const chainable = () => {
    const anim: Record<string, unknown> = {};
    for (const method of ['duration', 'delay', 'easing', 'springify', 'damping', 'build']) {
      anim[method] = () => anim;
    }
    return anim;
  };
  return {
    __esModule: true,
    default: { View, Text: RNText, FlatList, ScrollView, createAnimatedComponent: (c: unknown) => c },
    FadeIn: chainable(),
    FadeInDown: chainable(),
    FadeOut: chainable(),
    Easing: { bezier: () => (value: number) => value, out: () => 'out', in: () => 'in', inOut: () => 'inOut', cubic: 'cubic' },
    runOnJS: (fn: unknown) => fn,
    useSharedValue: (value: unknown) => ({ value }),
    useAnimatedStyle: () => ({}),
    withSpring: (value: unknown) => value,
    withTiming: (value: unknown) => value,
    withSequence: (value: unknown) => value,
    withDelay: (_delay: number, value: unknown) => value,
    interpolateColor: () => '#000000',
    useReducedMotion: () => true,
  };
});

jest.mock('react-native-gesture-handler', () => {
  const chainable = (): any => {
    const chain: any = new Proxy({}, { get: (_target, prop) => (prop === 'then' ? undefined : () => chain) });
    return chain;
  };
  return {
    Gesture: { Pan: () => chainable(), Fling: () => chainable(), Exclusive: () => chainable() },
    GestureDetector: ({ children }: { children: React.ReactNode }) => children,
    Directions: { LEFT: 1, RIGHT: 2 },
  };
});

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(),
  notificationAsync: jest.fn(),
  selectionAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
}));

// Every icon renders as a host component named after itself.
jest.mock('@/components/icons', () =>
  new Proxy({}, { get: (_target, prop) => (typeof prop === 'string' ? prop : undefined) }),
);

jest.mock('@/lib/theme', () => ({
  useTheme: () => ({
    colors: new Proxy({}, { get: (_target, prop) => (typeof prop === 'string' ? '#888888' : undefined) }),
    isDark: true,
  }),
}));

jest.mock('@/components/notebook/NoteCard', () => ({ NoteCard: () => null }));
jest.mock('@/components/notebook/SwipeableNoteCard', () => ({ SwipeableNoteCard: () => null }));
jest.mock('@/components/notebook/FolderChips', () => ({ FolderChips: (props: Record<string, unknown>) => { mockShown.FolderChips = props; return null; } }));
jest.mock('@/components/notebook/CreateFolderSheet', () => ({ CreateFolderSheet: (props: Record<string, unknown>) => { mockShown.CreateFolderSheet = props; return null; } }));
jest.mock('@/components/notebook/MoveFolderSheet', () => ({ MoveFolderSheet: (props: Record<string, unknown>) => { mockShown.MoveFolderSheet = props; return null; } }));
jest.mock('@/components/ui/Toast', () => ({ Toast: () => null }));
jest.mock('@/components/saved/SavedSegment', () => ({
  SavedEntryRow: () => null,
  SavedSegment: (props: Record<string, unknown>) => { mockShown.SavedSegment = props; return null; },
  SavedMoreHint: () => null,
  useSavedList: jest.requireActual('@/components/saved/SavedSegment').useSavedList,
  useSavedUndo: () => ({ visible: false, message: '', duration: 3000, remove: jest.fn(), undo: jest.fn(), dismiss: jest.fn() }),
}));
jest.mock('@/components/ExclusiveOfferSheet', () => ({ ExclusiveOfferSheet: () => null }));
jest.mock('@/components/ui', () => ({ alpha: (color: string) => color, Sheet: (props: any) => { if (props.visible) mockShown.Sheet = props; return null; } }));
jest.mock('@/hooks/useCreationGate', () => ({
  useCreationGate: () => ({ gate: () => true, showExclusiveOffer: false, dismissOffer: jest.fn() }),
}));
jest.mock('@/lib/api-config', () => ({
  PRIMARY_BACKEND_URL: 'https://api.example.test',
  getAuthHeaders: jest.fn(async () => ({ 'Content-Type': 'application/json' })),
}));
jest.mock('@react-native-community/netinfo', () => ({ addEventListener: jest.fn(() => jest.fn()) }));
jest.mock('@/lib/bug-logger', () => ({ logBugError: jest.fn() }));
jest.mock('@/lib/sync-ids', () => ({
  newId: jest.fn(() => `test-id-${Math.random().toString(36).slice(2, 8)}`),
  compositeId: jest.fn((...parts: unknown[]) => parts.join(':')),
}));
jest.mock('@/lib/mmkv-storage', () => {
  const store = new Map<string, string>();
  return {
    mmkvStorage: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => { store.set(key, value); },
      removeItem: (key: string) => { store.delete(key); },
    },
    getDeviceId: () => 'test-device-id',
    getSharedEncryptionKey: () => 'test-key',
    isRecoverySession: () => false,
  };
});

let mockNow: Date | undefined;
jest.mock('@/hooks/useCalendarNow', () => {
  const { useCalendarNow } = jest.requireActual('@/hooks/useCalendarNow');
  return { useCalendarNow: () => { const now = useCalendarNow(); return mockNow ?? now; } };
});

import JournalHubScreen from '../../app/(tabs)/(journal)/index';
import type { SavedList } from '@/components/saved/SavedSegment';
import type { JournalMatch } from '@/lib/journal-search';
import { useUnfoldStore, type Note } from '@/lib/store';

const T0 = '2026-09-01T12:00:00.000Z';

function note(over: Partial<Note>): Note {
  return {
    id: 'n',
    title: '',
    content: '',
    createdAt: T0,
    updatedAt: T0,
    category: 'general',
    tags: [],
    isFavorite: false,
    scriptureRefs: [],
    ...over,
  };
}

const NOTES: Note[] = [
  note({
    id: 'sermon',
    title: 'Sunday sermon',
    content: '<div><h2>Shepherd</h2><p>He restores my soul</p><br></div>',
  }),
  note({
    id: 'study',
    title: 'Word study',
    content: '<p>Grace upon grace</p>',
    tags: ['greek'],
    scriptureRefs: [{ reference: 'John 1:16', bookId: 43, chapter: 1, verse: 16 }],
  }),
];

/** Open the Notebook segment with the search field showing, and type `query`. */
function searchNotebook(tree: any, query: string) {
  const tab = tree.root.findAll(
    (node: any) => node.type === TouchableOpacity && node.props.accessibilityLabel === 'Notebook tab, 2 of 3',
  )[0];
  act(() => { tab.props.onPress(); });

  const searchToggle = tree.root.findAll(
    (node: any) =>
      node.type === TouchableOpacity &&
      node.findAll((child: any) => child.type === 'MagnifyingGlassIcon').length > 0,
  )[0];
  act(() => { searchToggle.props.onPress(); });

  const input = tree.root.findAll(
    (node: any) => node.type === TextInput && node.props.placeholder === 'Search',
  )[0];
  act(() => { input.props.onChangeText(query); });
}

const listedNoteIds = (tree: any) =>
  (tree.root.findAllByType(FlatList)[0].props.data as JournalMatch[]).flatMap((row) => (row.kind === 'note' ? [row.note.id] : []));

describe('notebook search', () => {
  beforeEach(() => {
    useUnfoldStore.getState().reset();
    useUnfoldStore.setState({ notes: NOTES });
  });

  // Only tags that do not also occur inside the prose: search is a substring
  // match, so 'p' legitimately hits "Shepherd" and "upon".
  it.each(['div', 'h2', 'br'])('does not match the HTML tag %p', (query) => {
    let tree: any;
    act(() => { tree = renderer.create(<JournalHubScreen />); });
    searchNotebook(tree, query);
    expect(listedNoteIds(tree)).toEqual([]);
    act(() => tree.unmount());
  });

  it('matches words the user actually wrote', () => {
    let tree: any;
    act(() => { tree = renderer.create(<JournalHubScreen />); });
    searchNotebook(tree, 'restores my soul');
    expect(listedNoteIds(tree)).toEqual(['sermon']);
    act(() => tree.unmount());
  });

  it('still matches on title, tags and scripture references', () => {
    let tree: any;
    act(() => { tree = renderer.create(<JournalHubScreen />); });

    searchNotebook(tree, 'Sunday');
    expect(listedNoteIds(tree)).toEqual(['sermon']);

    const input = tree.root.findAll(
      (node: any) => node.type === TextInput && node.props.placeholder === 'Search',
    )[0];
    act(() => { input.props.onChangeText('greek'); });
    expect(listedNoteIds(tree)).toEqual(['study']);

    act(() => { input.props.onChangeText('John 1:16'); });
    expect(listedNoteIds(tree)).toEqual(['study']);
    act(() => tree.unmount());
  });

  it('matches text held in a heading, which stripping must keep', () => {
    let tree: any;
    act(() => { tree = renderer.create(<JournalHubScreen />); });
    searchNotebook(tree, 'shepherd');
    expect(listedNoteIds(tree)).toEqual(['sermon']);
    act(() => tree.unmount());
  });
});

describe('the list a note is opened from', () => {
  const openFirst = (tree: any) => {
    const list = tree.root.findAllByType(FlatList)[0].props;
    let row: any;
    act(() => { row = renderer.create(list.renderItem({ item: list.data[0], index: 0 })); });
    mockPush.mockClear();
    const { SwipeableNoteCard } = require('@/components/notebook/SwipeableNoteCard');
    act(() => row.root.findByType(SwipeableNoteCard).props.onPress(list.data[0].note));
    return mockPush.mock.calls[0][0].params;
  };

  it('goes along to stand beside the note: its folder, the starred ones, or neither from a search', () => {
    useUnfoldStore.getState().reset();
    useUnfoldStore.setState({
      notes: [{ ...NOTES[0], folderId: 'f', isFavorite: true }, NOTES[1]],
      folders: [{ id: 'f', name: 'Sermons', sortOrder: 0, createdAt: T0, updatedAt: T0 }],
    } as never);
    let tree: any;
    act(() => { tree = renderer.create(<JournalHubScreen />); });
    act(() => tree.root.findAll((node: any) => node.type === TouchableOpacity && node.props.accessibilityLabel === 'Notebook tab, 2 of 3')[0].props.onPress());
    expect(openFirst(tree)).toEqual({ noteId: 'sermon' });
    act(() => mockShown.FolderChips.favorites.onPress());
    expect(openFirst(tree)).toEqual({ noteId: 'sermon', favorites: 'true' });
    act(() => mockShown.FolderChips.onSelectFolder('f'));
    expect(openFirst(tree)).toEqual({ noteId: 'sermon', folderId: 'f' });
    searchNotebook(tree, 'Sunday');
    expect(openFirst(tree)).toEqual({ noteId: 'sermon' });
    act(() => tree.unmount());
  });
});

describe('one search', () => {
  let tree: any;
  const savedList = () => mockShown.SavedSegment.list as SavedList;
  const savedFilter = () => ({ source: savedList().source, type: savedList().type });
  const list = () => tree.root.findAllByType(FlatList)[0].props;
  const kinds = () => list().data.map((row: JournalMatch) => row.kind);
  const shows = (label: string) => tree.root.findAll((node: any) => node.props.accessibilityLabel === label).length > 0;
  const entry = {
    id: 'page', devotionalId: 'series', dayNumber: 3, createdAt: T0, updatedAt: T0,
    content: 'A quiet page.', prayerRequests: [{ id: 'p', text: 'Grace for Ruth', isAnswered: false }],
  };
  const verse = {
    id: 'verse', bookId: 45, bookName: 'Romans', chapter: 5, verseStart: 2, verseEnd: 2, text: 'This grace in which we stand.',
    note: 'Stand here', color: 'yellow', translation: 'BSB', createdAt: T0,
  };
  beforeEach(() => {
    useUnfoldStore.getState().reset();
    useUnfoldStore.setState({ notes: NOTES, journalEntries: [entry], bibleHighlights: [verse] } as never);
    act(() => { tree = renderer.create(<JournalHubScreen />); });
  });
  afterEach(() => act(() => tree.unmount()));

  it('looks through entries, notes and saved things from any tab, and heads what was saved', () => {
    searchNotebook(tree, 'grace');
    expect(kinds()).toEqual(['entry', 'note', 'saved']);
    const heading = (index: number) => {
      let row: any;
      act(() => { row = renderer.create(list().renderItem({ item: list().data[index], index })); });
      return row.root.findAll((node: any) => node.props.children === 'Saved').length > 0;
    };
    expect([0, 1, 2].map(heading)).toEqual([false, false, true]);
  });

  it('is all that shows while it is open, and starts with everything written', () => {
    expect(shows('Notebook tab, 2 of 3')).toBe(true);
    searchNotebook(tree, '');
    expect(kinds()).toEqual(['entry', 'note', 'note']);
    expect(shows('Notebook tab, 2 of 3')).toBe(false);
    expect(shows('Create new note')).toBe(false);
  });

  it('says when nothing matches', () => {
    searchNotebook(tree, 'zebra');
    expect(kinds()).toEqual([]);
    expect(tree.root.findAll((node: any) => node.props.message === 'Nothing in your journal matches “zebra”.').length).toBeGreaterThan(0);
  });

  it('opens a result on the first press while the keyboard is up', () => {
    expect(list().keyboardShouldPersistTaps).toBe('handled');
    searchNotebook(tree, 'ruth');
    let row: any;
    act(() => { row = renderer.create(list().renderItem({ item: list().data[0], index: 0 })); });
    const lit = row.root.findAll((node: any) => node.type === 'Text' && node.props.children === 'Ruth');
    expect(lit).toHaveLength(1);
    mockPush.mockClear();
    act(() => row.root.findAllByType(TouchableOpacity)[0].props.onPress());
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/(tabs)/(journal)/journal-detail', params: { entryId: 'page' } });
  });

  it('says nothing about matches before anything is typed', () => {
    act(() => useUnfoldStore.setState({ notes: [], journalEntries: [] }));
    searchNotebook(tree, '');
    expect(tree.root.findAll((node: any) => node.props.title === 'No matches')).toHaveLength(0);
  });

  it('steps aside for a link to one of the tabs', () => {
    searchNotebook(tree, 'grace');
    mockParams = { segment: 'saved', at: '2' };
    act(() => tree.update(<JournalHubScreen />));
    expect(shows('Search entries, notes and saved things')).toBe(false);
    expect(kinds()).toEqual(['saved']);
    mockParams = {};
  });

  it('gives back the filter of Saved when a search over it closes', () => {
    mockParams = { segment: 'saved', at: '2b' };
    act(() => tree.update(<JournalHubScreen />));
    act(() => savedList().setFilter('all', 'bookmarks'));
    expect(kinds()).toEqual([]);
    searchNotebook(tree, 'grace');
    expect(kinds()).toEqual(['entry', 'note', 'saved']);
    act(() => tree.root.findAll((node: any) => node.props.accessibilityLabel === 'Close journal search')[0].props.onPress());
    expect(savedFilter()).toEqual({ source: 'all', type: 'bookmarks' });
    mockParams = {};
  });

  it('opens Saved on what the link names, and on everything once the reader has been elsewhere', () => {
    const goTo = (segment: string) => act(() => {
      tree.root.findAll((node: any) => node.props.tabs && node.props.onChange)[0].props.onChange(segment);
    });
    mockParams = { segment: 'saved', source: 'bible', type: 'all', at: '3' };
    act(() => tree.update(<JournalHubScreen />));
    expect(savedFilter()).toEqual({ source: 'bible', type: 'all' });
    expect(kinds()).toEqual(['saved']);
    goTo('notebook');
    goTo('saved');
    expect(savedFilter()).toEqual({ source: 'all', type: 'all' });
    // From a reading it brings the way back, until that is taken.
    mockParams = { segment: 'saved', source: 'devotional', type: 'all', fromTab: '(study)', fromSeries: 'd1', fromDay: '5', at: '4' };
    act(() => tree.update(<JournalHubScreen />));
    expect(savedFilter()).toEqual({ source: 'devotional', type: 'all' });
    expect(kinds()).toEqual([]);
    act(() => savedList().setFilter('bible', 'notes'));
    expect(kinds()).toEqual(['saved']);
    expect(mockShown.SavedSegment.from).toEqual({ tab: '(study)', devotionalId: 'd1', dayNumber: 5 });
    act(() => (mockShown.SavedSegment.onWentBack as () => void)());
    expect(mockShown.SavedSegment.from).toBeUndefined();
    // The reader's own filter stays, over the one the link asked for.
    expect(savedFilter()).toEqual({ source: 'bible', type: 'notes' });
    // Nor is it offered after another tab, or by a link from elsewhere.
    mockParams = { ...mockParams, at: '4b' };
    act(() => tree.update(<JournalHubScreen />));
    expect(mockShown.SavedSegment.from).toBeDefined();
    goTo('notebook');
    goTo('saved');
    expect(mockShown.SavedSegment.from).toBeUndefined();
    mockParams = { ...mockParams, at: '4c' };
    act(() => tree.update(<JournalHubScreen />));
    expect(mockShown.SavedSegment.from).toBeDefined();
    mockParams = { segment: 'saved', source: 'all', type: 'all', at: '4d' };
    act(() => tree.update(<JournalHubScreen />));
    expect(mockShown.SavedSegment.from).toBeUndefined();
    mockParams = {};
  });

  it('shows what a second link names from the top of a list already scrolled down', () => {
    mockParams = { segment: 'saved', source: 'all', type: 'all', at: '5' };
    act(() => tree.update(<JournalHubScreen />));
    const scrollToOffset = jest.spyOn(tree.root.findAllByType(FlatList)[0].instance, 'scrollToOffset').mockImplementation(() => {});
    mockParams = { ...mockParams, at: '6' };
    act(() => tree.update(<JournalHubScreen />));
    expect(scrollToOffset).toHaveBeenCalledWith({ offset: 0, animated: false });
    mockParams = {};
  });

  it('offers the way back to a reading only on the day it was left', () => {
    mockParams = { segment: 'saved', source: 'bible', type: 'all', fromTab: '(today)', fromSeries: 'd1', fromDay: '5', at: '7' };
    act(() => tree.update(<JournalHubScreen />));
    act(() => savedList().setFilter('all', 'notes'));
    expect(mockShown.SavedSegment.from).toEqual({ tab: '(today)', devotionalId: 'd1', dayNumber: 5 });
    mockNow = new Date('2099-01-02T08:00:00');
    act(() => tree.update(<JournalHubScreen />));
    expect(mockShown.SavedSegment.from).toBeUndefined();
    expect(savedFilter()).toEqual({ source: 'all', type: 'notes' });
    mockNow = undefined;
    mockParams = {};
  });

  it('opens on the way back when the Journal itself is opened by the link', () => {
    act(() => tree.unmount());
    mockParams = { segment: 'saved', source: 'bible', type: 'all', fromTab: '(today)', fromSeries: 'd1', fromDay: '5', at: '8' };
    act(() => { tree = renderer.create(<JournalHubScreen />); });
    expect(savedFilter()).toEqual({ source: 'bible', type: 'all' });
    expect(mockShown.SavedSegment.from).toEqual({ tab: '(today)', devotionalId: 'd1', dayNumber: 5 });
    mockParams = {};
  });
});

describe('the order of notes', () => {
  it('changes from its menu, and has no months under a title order', () => {
    useUnfoldStore.getState().reset();
    useUnfoldStore.setState({ notes: [note({ id: 'b', title: 'Bread', updatedAt: '2026-09-03T12:00:00.000Z' }), note({ id: 'a', title: 'Ashes' })] });
    let tree: any;
    act(() => { tree = renderer.create(<JournalHubScreen />); });
    const { measureInWindow } = tree.root.findAllByType(View)[0].instance;
    measureInWindow.mockImplementation((done: (...at: number[]) => void) => done(24, 200, 90, 44));
    const press = (label: string) => {
      const button = tree.root.findAll((node: any) => node.type === TouchableOpacity && node.props.accessibilityLabel === label)[0];
      if (!button) throw new Error(`No button: ${label}`);
      act(() => button.props.onPress());
    };
    const months = () => {
      const { data, renderItem } = tree.root.findAllByType(FlatList)[0].props;
      let row: any;
      act(() => { row = renderer.create(renderItem({ item: data[0], index: 0 })); });
      return row.root.findAll((node: any) => node.props.children === 'September 2026').length;
    };
    press('Notebook tab, 2 of 3');
    expect(listedNoteIds(tree)).toEqual(['b', 'a']);
    expect(months()).toBeGreaterThan(0);
    press('Sort notes by last edited');
    press('Title');
    expect(listedNoteIds(tree)).toEqual(['a', 'b']);
    expect(months()).toBe(0);
    press('Sort notes by title');
    press('Last edited');
    act(() => tree.unmount());
  });
});

describe('folders', () => {
  const FOLDERS = [
    { id: 'sermons', name: 'Sermons', createdAt: T0, updatedAt: T0, sortOrder: 0 },
    { id: 'romans', name: 'Romans', parentId: 'sermons', createdAt: T0, updatedAt: T0, sortOrder: 0 },
  ];
  let tree: any;
  const rows = () => tree.root.findAllByType(FlatList)[0].props;
  const openNotebook = () => {
    act(() => { tree = renderer.create(<JournalHubScreen />); });
    act(() => {
      tree.root.findAll((node: any) => (
        node.type === TouchableOpacity && node.props.accessibilityLabel === 'Notebook tab, 2 of 3'
      ))[0].props.onPress();
    });
  };

  beforeEach(() => {
    useUnfoldStore.getState().reset();
    useUnfoldStore.setState({
      folders: FOLDERS,
      notes: [{ ...NOTES[0], folderId: 'sermons' }, { ...NOTES[1], isFavorite: true }],
    });
  });
  afterEach(() => act(() => tree.unmount()));

  it('searches the whole notebook from inside a folder', () => {
    openNotebook();
    act(() => mockShown.FolderChips.onSelectFolder('sermons'));
    expect(listedNoteIds(tree)).toEqual(['sermon']);
    searchNotebook(tree, 'grace');
    expect(listedNoteIds(tree)).toEqual(['study']);
  });

  it('shows the favorites, and everything again when the last star goes', () => {
    openNotebook();
    act(() => mockShown.FolderChips.favorites.onPress());
    expect(listedNoteIds(tree)).toEqual(['study']);
    act(() => useUnfoldStore.getState().updateNote('study', { isFavorite: false }));
    expect(mockShown.FolderChips.favorites).toBeUndefined();
    expect(listedNoteIds(tree).sort()).toEqual(['sermon', 'study']);
    // A star given later does not bring the filter back.
    act(() => useUnfoldStore.getState().updateNote('sermon', { isFavorite: true }));
    expect(listedNoteIds(tree).sort()).toEqual(['sermon', 'study']);
  });

  it('deletes a folder once its sheet has left', () => {
    jest.useFakeTimers();
    openNotebook();
    act(() => mockShown.FolderChips.onFolderLongPress(FOLDERS[1]));
    const { children, onClose } = mockShown.Sheet;
    let sheet: any;
    act(() => { sheet = renderer.create(children(onClose)); });
    const held = () => useUnfoldStore.getState().folders.some((folder) => folder.id === 'romans');
    act(() => sheet.root.findAll((node: any) => node.props?.title === 'Delete folder')[0].props.onPress());
    expect(held()).toBe(true);
    act(() => { jest.runOnlyPendingTimers(); });
    expect(held()).toBe(false);
    act(() => sheet.unmount());
    jest.useRealTimers();
  });

  it('counts notes as notes, and names the folder only where notes from several are listed', () => {
    openNotebook();
    const row = () => {
      const index = rows().data.findIndex((item: JournalMatch) => item.kind === 'note' && item.note.id === 'sermon');
      let card: any;
      act(() => { card = renderer.create(rows().renderItem({ item: rows().data[index], index })); });
      return card.root;
    };
    const { SwipeableNoteCard } = require('@/components/notebook/SwipeableNoteCard');
    expect(row().findByType(SwipeableNoteCard).props.folder.name).toBe('Sermons');
    act(() => mockShown.FolderChips.onSelectFolder('sermons'));
    expect(row().findByType(SwipeableNoteCard).props.folder).toBeUndefined();
    expect(row().findAll((node: any) => node.props.children === '1 note').length).toBeGreaterThan(0);
  });

  it('puts the note in the folder that was made while moving it', () => {
    openNotebook();
    const item = rows().data.find((row: JournalMatch) => row.kind === 'note' && row.note.id === 'study');
    let card: any;
    act(() => { card = renderer.create(rows().renderItem({ item, index: 0 })); });
    const { SwipeableNoteCard } = require('@/components/notebook/SwipeableNoteCard');
    act(() => card.root.findByType(SwipeableNoteCard).props.onMove(item.note));
    const { onCreateFolder, onClose } = mockShown.MoveFolderSheet;
    act(() => onClose());
    act(() => onCreateFolder('sermons'));
    expect(mockShown.CreateFolderSheet).toMatchObject({ visible: true, parentFolderId: 'sermons', parentFolderName: 'Sermons' });
    act(() => mockShown.CreateFolderSheet.onSubmit('Greek', undefined, 'sermons'));
    const made = useUnfoldStore.getState().folders.find((folder) => folder.name === 'Greek')!;
    expect(made.parentId).toBe('sermons');
    expect(useUnfoldStore.getState().notes.find((written) => written.id === 'study')?.folderId).toBe(made.id);

    // The next folder is only a folder.
    act(() => mockShown.CreateFolderSheet.onClose());
    act(() => mockShown.FolderChips.onCreateFolder());
    act(() => mockShown.CreateFolderSheet.onSubmit('Later'));
    expect(useUnfoldStore.getState().notes.find((written) => written.id === 'study')?.folderId).toBe(made.id);
  });
});
