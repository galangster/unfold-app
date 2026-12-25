/**
 * On two pages the notebook's list stands beside the open note, and another
 * note takes its place on the same screen. Nothing written may be lost on the
 * way. This drives the real screen with the native editor's path.
 */
import React from 'react';
import { FlatList, Text, TextInput } from 'react-native';

const renderer = require('react-test-renderer');
const { act } = renderer;

(globalThis as any).__editorMounts = [] as string[];
let mockWindow = { width: 1210, height: 834 };
let mockMayBegin = true;
let mockParams: Record<string, string | undefined> = {};
let mockRedraw: () => void = () => {};
const mockBack = jest.fn();
const mockSetParams = jest.fn((next: Record<string, string | undefined>) => {
  mockParams = { ...mockParams, ...next };
  mockRedraw();
});

jest.mock('expo-router', () => {
  const ReactActual = require('react');
  const router = { push: jest.fn(), replace: jest.fn() };
  const navigation = { setParams: (next: any) => mockSetParams(next) };
  return {
    useRouter: () => router,
    useNavigation: () => navigation,
    useIsFocused: () => true,
    useLocalSearchParams: () => {
      const [, redraw] = ReactActual.useReducer((count: number) => count + 1, 0);
      mockRedraw = redraw;
      return mockParams;
    },
    useFocusEffect: (callback: () => void | (() => void)) => ReactActual.useEffect(callback, [callback]),
  };
});
jest.mock('@/hooks/useGuardedBack', () => ({ useGuardedBack: () => mockBack }));
jest.mock('@/hooks/useAdaptiveLayout', () => ({
  useAdaptiveLayout: () => jest.requireActual('@/lib/adaptive-layout').resolveAdaptiveLayout({ ...mockWindow, fontScale: 1 }),
}));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: require('react-native').View,
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

jest.mock('react-native-reanimated', () => {
  const { View, Text: RNText } = require('react-native');
  const chainable = () => {
    const anim: Record<string, unknown> = {};
    for (const method of ['duration', 'delay', 'easing', 'springify', 'damping', 'build']) {
      anim[method] = () => anim;
    }
    return anim;
  };
  return {
    __esModule: true,
    default: { View, Text: RNText, createAnimatedComponent: (c: unknown) => c },
    FadeIn: chainable(),
    FadeInDown: chainable(),
    FadeOut: chainable(),
    LinearTransition: chainable(),
    Easing: {
      out: () => 'out',
      in: () => 'in',
      inOut: () => 'inOut',
      cubic: 'cubic',
      quad: 'quad',
      linear: 'linear',
      ease: 'ease',
      bezier: () => 'bezier',
    },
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

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(),
  notificationAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
}));

// Every icon renders as a host component named after itself.
jest.mock('@/components/icons', () =>
  new Proxy({}, { get: (_target, prop) => (typeof prop === 'string' ? prop : undefined) }),
);

// The native editor answers with the text it holds, as it does on a phone.
jest.mock('unfold-editor', () => {
  const ReactActual = require('react');
  const { View } = require('react-native');
  return {
    UnfoldEditor: function UnfoldEditorMock(props: any) {
      const text = ReactActual.useRef(props.initialHtml);
      ReactActual.useImperativeHandle(props.ref, () => ({ getHtml: async () => text.current, focus: async () => {}, blur: async () => {} }));
      ReactActual.useEffect(() => { (globalThis as any).__editorMounts.push(props.initialHtml); }, []);
      return ReactActual.createElement(View, { testID: 'editor', ...props, holds: (html: string) => { text.current = html; } });
    },
  };
});

// tentap is inert on the native path but its hooks still run.
jest.mock('@10play/tentap-editor', () => {
  const editor = {
    getHTML: async () => '',
    setContent: jest.fn(),
    focus: jest.fn(),
    blur: jest.fn(),
    injectCSS: jest.fn(),
    injectJS: jest.fn(),
    updateScrollThresholdAndMargin: jest.fn(),
    undo: jest.fn(),
    redo: jest.fn(),
    toggleBold: jest.fn(),
    toggleItalic: jest.fn(),
    toggleBulletList: jest.fn(),
    toggleOrderedList: jest.fn(),
    toggleTaskList: jest.fn(),
    toggleHeading: jest.fn(),
    lift: jest.fn(),
    sink: jest.fn(),
  };
  return {
    useEditorBridge: () => editor,
    useBridgeState: () => ({ isReady: false }),
    useKeyboard: () => ({ keyboardHeight: 320, isKeyboardUp: false }),
    RichText: () => null,
    TenTapStartKit: [],
    TaskListBridge: {},
    HeadingBridge: {},
    ListItemBridge: {},
    BlockquoteBridge: {},
    PlaceholderBridge: { configureExtension: () => ({}) },
  };
});

jest.mock('@/lib/theme', () => ({
  useTheme: () => ({
    colors: new Proxy({}, { get: (_target, prop) => (typeof prop === 'string' ? '#888888' : undefined) }),
    isDark: true,
  }),
}));
// The phone is never asked. The tests open the lock themselves.
jest.mock('@/lib/journal-lock', () => ({ ...jest.requireActual('@/lib/journal-lock'), openJournal: jest.fn(async () => {}) }));
jest.mock('@/hooks/useUnlocksWith', () => ({ useUnlocksWith: () => 'Face ID' }));
jest.mock('@/lib/logger', () => ({ logger: { log: jest.fn(), warn: jest.fn(), error: jest.fn() } }));
jest.mock('@/components/notebook/ScriptureRefPill', () => ({ ScriptureRefPill: () => null }));
jest.mock('@/components/notebook/ScriptureSearchSheet', () => ({ ScriptureSearchSheet: () => null }));
jest.mock('@/components/notebook/MoveFolderSheet', () => ({ MoveFolderSheet: () => null }));
jest.mock('@/components/notebook/CreateFolderSheet', () => ({ CreateFolderSheet: () => null }));
jest.mock('@/components/notebook/NoteDetailSaveIndicator', () => ({ NoteDetailSaveIndicator: () => null }));
jest.mock('@/components/ExclusiveOfferSheet', () => ({ ExclusiveOfferSheet: () => null }));
jest.mock('@/components/ui', () => ({ alpha: (color: string) => color }));
jest.mock('@/hooks/useCreationGate', () => ({
  useCreationGate: () => ({
    policy: mockMayBegin ? 'granted' : 'denied',
    isPremium: true,
    gate: () => mockMayBegin,
    showExclusiveOffer: false,
    dismissOffer: jest.fn(),
  }),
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

import NoteDetailScreen from '../../app/(tabs)/(journal)/note-detail';
import { JournalGate } from '@/components/journal/JournalGate';
import { NoteCard } from '@/components/notebook/NoteCard';
import { NotesPage } from '@/components/notebook/NotesPage';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { useJournalLock } from '@/lib/journal-lock';
import { useUnfoldStore, type Note } from '@/lib/store';

const note = (id: string, day: string, extra: Partial<Note> = {}): Note => ({
  id, title: `Title ${id}`, content: `<p>Words of ${id}</p>`, createdAt: `2026-09-${day}T12:00:00.000Z`, updatedAt: `2026-09-${day}T12:00:00.000Z`,
  category: 'general', tags: [], isFavorite: false, scriptureRefs: [], ...extra,
});
const stored = (id: string) => useUnfoldStore.getState().notes.find((kept) => kept.id === id);

let tree: any;
const settle = () => act(async () => { for (let turn = 0; turn < 8; turn += 1) await Promise.resolve(); });
const render = async (params: typeof mockParams, size = { width: 1210, height: 834 }) => {
  mockParams = params;
  mockWindow = size;
  act(() => { tree = renderer.create(<NoteDetailScreen />); });
  await settle();
};
const labelled = (label: string) => tree.root.findAll((node: any) => node.props.accessibilityLabel === label && typeof node.props.onPress === 'function');
const press = async (label: string) => { act(() => { labelled(label)[0].props.onPress(); }); await settle(); };
const cards = () => tree.root.findAllByType((NoteCard as any).type);
const listed = () => cards().map((card: any) => card.props.note.id);
const lit = () => cards().filter((card: any) => card.props.open).map((card: any) => card.props.note.id);
const pick = async (id: string) => {
  act(() => { cards().find((card: any) => card.props.note.id === id).props.onPress(stored(id)); });
  await settle();
};
const remove = async () => {
  await press('More options');
  await press('Delete note');
  await press('Confirm delete note');
};
const title = () => tree.root.findByType(TextInput);
const texts = () => tree.root.findAllByType(Text).map((node: any) => node.props.children);

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  mockMayBegin = true;
  (globalThis as any).__editorMounts = [];
  useUnfoldStore.setState({
    notes: [note('a', '03', { folderId: 'f' }), note('b', '02', { isFavorite: true }), note('c', '01', { folderId: 'f' })],
    folders: [{ id: 'f', name: 'Sermons', sortOrder: 0, createdAt: '', updatedAt: '' }] as any,
    deletedNotes: [],
  });
  useJournalLock.setState({ enabled: false, opened: false });
});
afterEach(() => {
  act(() => tree.unmount());
  jest.useRealTimers();
});

describe('a note on two pages', () => {
  it('stands beside the list, which has the only way back, and is alone on one page', async () => {
    await render({ noteId: 'b' });
    expect(listed()).toEqual(['a', 'b', 'c']);
    expect(lit()).toEqual(['b']);
    expect(tree.root.findAllByType(ScreenHeader).filter((header: any) => header.props.onBack)).toHaveLength(1);
    await press('Go back');
    expect(mockBack).toHaveBeenCalledTimes(1);

    act(() => tree.unmount());
    await render({ noteId: 'b' }, { width: 834, height: 1210 });
    expect(cards()).toHaveLength(0);
    await press('Go back');
    expect(mockBack).toHaveBeenCalledTimes(2);
  });

  it('keeps the same editor and its unsaved words through a turn of the window', async () => {
    await render({ noteId: 'b' });
    act(() => title().props.onChangeText('Being written'));
    mockWindow = { width: 834, height: 1210 };
    act(() => tree.update(<NoteDetailScreen />));
    expect(cards()).toHaveLength(0);
    expect(title().props.value).toBe('Being written');
    mockWindow = { width: 1210, height: 834 };
    act(() => tree.update(<NoteDetailScreen />));
    expect(title().props.value).toBe('Being written');
    expect((globalThis as any).__editorMounts).toHaveLength(1);
  });

  it('saves what the editor holds, sent or not, before another note takes its place', async () => {
    await render({ noteId: 'b', bookId: 'LUK' });
    tree.root.findAllByProps({ testID: 'editor' })[0].props.holds('<p>The last letters</p>');
    await pick('c');
    expect(stored('b')?.content).toBe('<p>The last letters</p>');
    expect(mockParams).toMatchObject({ noteId: 'c', bookId: undefined });
    expect(title().props.value).toBe('Title c');
    expect(lit()).toEqual(['c']);
    expect(stored('c')?.updatedAt).toBe('2026-09-01T12:00:00.000Z');
  });

  it('gives a note begun on verses those verses, so that they lead back to it', async () => {
    await render({ startEditing: 'true', bookId: '43', chapter: '3', reference: 'John 3:16, 18-19' });
    act(() => title().props.onChangeText('Begun on two places'));
    await pick('b');
    const begun = useUnfoldStore.getState().notes.find(({ title: named }) => named === 'Begun on two places');
    expect(begun?.scriptureRefs).toMatchObject([{ bookId: 43, chapter: 3, verse: 16 }, { bookId: 43, chapter: 3, verse: 18, verseEnd: 19 }]);
  });

  it('goes to the last of two notes pressed in a row, and nowhere for the open one', async () => {
    await render({ noteId: 'b' });
    act(() => {
      const [a, , c] = cards();
      a.props.onPress(stored('a'));
      c.props.onPress(stored('c'));
    });
    await settle();
    expect(mockSetParams).toHaveBeenCalledTimes(1);
    expect(title().props.value).toBe('Title c');
    await pick('c');
    expect(mockSetParams).toHaveBeenCalledTimes(1);
  });

  it('stays when the open note is pressed before the other one has taken its place', async () => {
    await render({ noteId: 'b' });
    act(() => {
      const [a, b] = cards();
      a.props.onPress(stored('a'));
      b.props.onPress(stored('b'));
    });
    await settle();
    expect(mockSetParams).not.toHaveBeenCalled();
    expect(title().props.value).toBe('Title b');
  });

  it('closes the open menu, and no longer waits to delete, when the list is touched', async () => {
    await render({ noteId: 'b' });
    const cover = () => tree.root.findAll((node: any) => node.props.testID === 'notes-beside-tap-away' && node.props.onPress);
    expect(cover()).toHaveLength(0);
    await press('More options');
    await press('Delete note');
    act(() => cover()[0].props.onPress());
    expect(cover()).toHaveLength(0);
    expect(labelled('Confirm delete note')).toHaveLength(0);
    await press('More options');
    expect(labelled('Confirm delete note')).toHaveLength(0);
    expect(labelled('Delete note').length).toBeGreaterThan(0);
    expect(stored('b')).toBeDefined();
  });

  it('holds the folder or the starred notes it was opened from', async () => {
    await render({ noteId: 'a', folderId: 'f' });
    expect(listed()).toEqual(['a', 'c']);
    expect(texts()).toContain('Sermons');
    act(() => tree.unmount());
    await render({ noteId: 'b', favorites: 'true' });
    expect(listed()).toEqual(['b']);
    expect(texts()).toContain('Favorites');
    await press('Create new note');
    expect(texts()).toContain('Notes');
    expect(listed()).toEqual(['a', 'b', 'c']);
  });

  it('begins one new note after another, each in its folder and lit once it has words', async () => {
    jest.setSystemTime(new Date('2026-09-04T12:00:00.000Z'));
    await render({ noteId: 'a', folderId: 'f' });
    await press('Create new note');
    expect(title().props.value).toBe('');
    expect(lit()).toEqual([]);
    act(() => title().props.onChangeText('First'));
    await settle();
    const [first] = lit();
    expect(stored(first)).toMatchObject({ title: 'First', folderId: 'f' });
    expect(listed()[0]).toBe(first);

    jest.setSystemTime(new Date('2026-09-04T12:01:00.000Z'));
    await press('Create new note');
    expect(title().props.value).toBe('');
    act(() => title().props.onChangeText('Second'));
    await settle();
    expect(useUnfoldStore.getState().notes.map((kept) => kept.title)).toEqual(expect.arrayContaining(['First', 'Second']));
    expect(stored(first)?.title).toBe('First');
  });

  it('takes a folder that is gone for none, in the list and for a new note', async () => {
    await render({ noteId: 'b', folderId: 'gone' });
    expect(texts()).toContain('Notes');
    expect(listed()).toEqual(['a', 'b', 'c']);
    await press('Create new note');
    act(() => title().props.onChangeText('Kept in sight'));
    await settle();
    expect(stored(lit()[0])).toMatchObject({ title: 'Kept in sight' });
    expect(stored(lit()[0])?.folderId).toBeUndefined();
    act(() => tree.unmount());

    await render({ folderId: 'gone' });
    act(() => title().props.onChangeText('Begun with it'));
    await settle();
    expect(stored(lit()[0])).toMatchObject({ title: 'Begun with it' });
    expect(stored(lit()[0])?.folderId).toBeUndefined();
  });

  it('says so when the folder holds no notes', async () => {
    useUnfoldStore.setState({ notes: [] });
    await render({ folderId: 'f' });
    expect(texts()).toContain('Empty folder');
  });

  it('covers both pages when the journal is locked, and keeps them as they were', async () => {
    mockParams = { noteId: 'b' };
    mockWindow = { width: 1210, height: 834 };
    act(() => { tree = renderer.create(<JournalGate><NoteDetailScreen /></JournalGate>); });
    await settle();
    act(() => title().props.onChangeText('Being written'));

    const named = (testID: string) => tree.root.findAll((node: any) => node.props.testID === testID && typeof node.type === 'string');
    act(() => useJournalLock.setState({ enabled: true, opened: false }));
    const [hidden] = tree.root.findAll((node: any) => node.props.accessibilityElementsHidden === true && typeof node.type === 'string');
    expect(hidden.props.pointerEvents).toBe('none');
    expect(hidden.findAllByType((NoteCard as any).type)).toHaveLength(3);
    expect(hidden.findAllByType(TextInput)).toHaveLength(1);
    expect(named('journal-cover')).toHaveLength(1);
    expect(hidden.findAllByProps({ testID: 'journal-cover' })).toHaveLength(0);

    act(() => useJournalLock.setState({ opened: true }));
    expect(named('journal-cover')).toHaveLength(0);
    expect(lit()).toEqual(['b']);
    expect(title().props.value).toBe('Being written');
    expect((globalThis as any).__editorMounts).toHaveLength(1);
  });

  it('begins no note for a reader who may not', async () => {
    mockMayBegin = false;
    await render({ noteId: 'a' });
    await press('Create new note');
    expect(mockSetParams).not.toHaveBeenCalled();
  });

  it('opens the next note when one is deleted, and leaves after the last', async () => {
    await render({ noteId: 'a', folderId: 'f' });
    await remove();
    expect(stored('a')).toBeUndefined();
    expect(title().props.value).toBe('Title c');
    await remove();
    expect(stored('c')).toBeUndefined();
    expect(mockBack).toHaveBeenCalledTimes(1);
  });

  it('opens the note above when the last one in the list is deleted', async () => {
    await render({ noteId: 'c' });
    await remove();
    expect(title().props.value).toBe('Title b');
    expect(mockBack).not.toHaveBeenCalled();
  });

  it('gets to a note a long way down in two moves, and stays with a reader who scrolls first', async () => {
    const toRow = jest.spyOn(FlatList.prototype, 'scrollToIndex').mockImplementation(() => {});
    const toPlace = jest.spyOn(FlatList.prototype, 'scrollToOffset').mockImplementation(() => {});
    const list = () => tree.root.findByType(FlatList).props;
    const measure = () => act(() => list().onLayout({ nativeEvent: { layout: { height: 700 } } }));
    await render({ noteId: 'c' });
    measure();
    act(() => list().onScrollToIndexFailed({ index: 2, averageItemLength: 120 }));
    expect(toPlace).toHaveBeenLastCalledWith({ offset: 240, animated: false });
    act(() => list().onContentSizeChange(400, 5000));
    expect(toRow).toHaveBeenCalledTimes(2);
    act(() => tree.unmount());

    toRow.mockClear();
    await render({ noteId: 'c' });
    act(() => list().onScrollBeginDrag());
    measure();
    expect(toRow).not.toHaveBeenCalled();
    toRow.mockRestore();
    toPlace.mockRestore();
  });

  it('goes to a new note in the list once it has its first words', async () => {
    const toRow = jest.spyOn(FlatList.prototype, 'scrollToIndex').mockImplementation(() => {});
    jest.setSystemTime(new Date('2026-09-04T12:00:00.000Z'));
    await render({ noteId: 'c' });
    act(() => tree.root.findByType(FlatList).props.onLayout({ nativeEvent: { layout: { height: 700 } } }));
    await press('Create new note');
    toRow.mockClear();
    act(() => title().props.onChangeText('First'));
    await settle();
    expect(toRow).toHaveBeenCalledWith(expect.objectContaining({ index: 0 }));
    toRow.mockRestore();
  });

  it('opens the list where the note is, and follows it to the top when an edit moves it', async () => {
    const toRow = jest.spyOn(FlatList.prototype, 'scrollToIndex').mockImplementation(() => {});
    await render({ noteId: 'c' });
    const list = () => tree.root.findByType(FlatList);
    act(() => list().props.onContentSizeChange(400, 900));
    expect(toRow).not.toHaveBeenCalled();
    act(() => list().props.onLayout({ nativeEvent: { layout: { height: 700 } } }));
    expect(toRow).toHaveBeenLastCalledWith({ index: 2, viewPosition: 0.5, animated: false });
    act(() => list().props.onContentSizeChange(400, 1200));
    expect(toRow).toHaveBeenCalledTimes(1);

    act(() => useUnfoldStore.getState().updateNote('c', { title: 'Edited' }));
    expect(listed()[0]).toBe('c');
    expect(toRow).toHaveBeenLastCalledWith(expect.objectContaining({ index: 0 }));

    toRow.mockRestore();
  });

  it('leaves the list where the reader is looking when they pick a note, or when other notes come in', async () => {
    const toRow = jest.spyOn(FlatList.prototype, 'scrollToIndex').mockImplementation(() => {});
    const [a, b, c] = useUnfoldStore.getState().notes;
    const page = (notes: Note[]) => (
      <NotesPage title="Notes" empty="No notes yet" notes={notes} order="edited" openId="c" onBack={jest.fn()} onOpen={jest.fn()} onNew={jest.fn()} />
    );
    act(() => { tree = renderer.create(page([a, b, c])); });
    act(() => tree.root.findByType(FlatList).props.onLayout({ nativeEvent: { layout: { height: 700 } } }));
    toRow.mockClear();
    act(() => tree.update(page([note('d', '04'), a, b, c])));
    expect(toRow).not.toHaveBeenCalled();
    // The press saves the open note, which moves it before the picked one opens.
    act(() => cards()[1].props.onPress(a));
    act(() => tree.update(page([{ ...c, title: 'Saved on the way' }, a, b])));
    expect(toRow).not.toHaveBeenCalled();
    toRow.mockRestore();
  });

  it('keeps words written in a note that another device deleted, lights them, and moves on when they are deleted too', async () => {
    await render({ noteId: 'b' });
    act(() => title().props.onChangeText('Kept words'));
    act(() => useUnfoldStore.setState({ notes: useUnfoldStore.getState().notes.filter(({ id }) => id !== 'b') }));
    await act(async () => { jest.advanceTimersByTime(10_000); });
    await settle();
    const [kept] = lit();
    expect(stored(kept)?.title).toBe('Kept words');
    await remove();
    expect(stored(kept)).toBeUndefined();
    expect(stored(mockParams.noteId!)).toBeDefined();
  });
});
