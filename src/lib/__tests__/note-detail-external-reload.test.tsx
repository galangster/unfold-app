/**
 * note-detail reads the note's content into the editor once per mount
 * (initialHtml on the native editor, initialContent on tentap). When the
 * store's copy changes underneath an open note — a push conflict resolved
 * to the server's version, or a pull — the screen kept showing the stale
 * text, and its next autosave wrote that stale text back over the server's.
 * The editor now reloads from the store when updatedAt changes and no local
 * edit is pending. This drives the REAL NoteDetailScreen (iOS/native path).
 */
import React from 'react';
import { Alert, Keyboard, Share, TextInput } from 'react-native';

// react-test-renderer types are not installed in this app; keep this aligned
// with the existing component-test pattern.
const renderer = require('react-test-renderer');
const { act } = renderer;

(globalThis as any).__noteParams = { noteId: 'note-1' };
(globalThis as any).__editorMounts = [] as string[];
(globalThis as any).__noteKeyboard = { keyboardHeight: 320, isKeyboardUp: false };
(globalThis as any).__toggleBold = jest.fn();
(globalThis as any).__toggleUnderline = jest.fn();
(globalThis as any).__toggleStrikethrough = jest.fn();
(globalThis as any).__setBlockType = jest.fn(async () => {});
for (const name of ['__setList', '__indentList', '__outdentList', '__toggleItalic']) (globalThis as any)[name] = jest.fn(async () => {});
(globalThis as any).__blurEditor = jest.fn().mockResolvedValue(undefined);

const mockPush = jest.fn();
jest.mock('expo-router', () => {
  const ReactActual = require('react');
  return {
    useRouter: () => ({ canGoBack: () => true, back: jest.fn(), replace: jest.fn(), push: mockPush }),
  useSegments: () => [],
  useNavigation: () => ({ getState: () => ({ index: 1, routes: [] }) }),
    useLocalSearchParams: () => (globalThis as any).__noteParams,
    useFocusEffect: (callback: () => void | (() => void)) => {
      ReactActual.useEffect(callback, [callback]);
    },
  };
});

jest.mock('react-native-safe-area-context', () => {
  const { View } = require('react-native');
  return {
    SafeAreaView: View,
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  };
});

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

// The native editor: records every mount's initialHtml (the native view
// applies initialHtml exactly once per mount — a reload IS a remount).
jest.mock('unfold-editor', () => {
  const ReactActual = require('react');
  const { View } = require('react-native');
  const UnfoldEditor = ReactActual.forwardRef(function UnfoldEditorMock(props: any, ref: any) {
    ReactActual.useImperativeHandle(ref, () => ({
      getHtml: () => (globalThis as any).__getHtml(),
      focus: async () => {},
      blur: (globalThis as any).__blurEditor,
      getSelectionState: async () => ({
        bold: false, italic: false, underline: false, strikethrough: false, code: false,
        hasLink: false, linkUrl: null, blockType: 'p', listType: null, start: 0, end: 0,
      }),
      toggleBold: (globalThis as any).__toggleBold,
      toggleUnderline: (globalThis as any).__toggleUnderline,
      toggleStrikethrough: (globalThis as any).__toggleStrikethrough,
      setBlockType: (globalThis as any).__setBlockType,
      setList: (globalThis as any).__setList,
      indentList: (globalThis as any).__indentList,
      outdentList: (globalThis as any).__outdentList,
      toggleItalic: (globalThis as any).__toggleItalic,
    }));
    ReactActual.useEffect(() => {
      (globalThis as any).__editorMounts.push(props.initialHtml);
    }, []);
    return ReactActual.createElement(View, { testID: 'unfold-editor-mock', ...props });
  });
  return { UnfoldEditor };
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
    useKeyboard: () => (globalThis as any).__noteKeyboard,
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
jest.mock('@/lib/logger', () => ({ logger: { log: jest.fn(), warn: jest.fn(), error: jest.fn() } }));
jest.mock('@/components/notebook/ScriptureRefPill', () => ({ ScriptureRefPill: () => null }));
jest.mock('@/components/notebook/ScriptureSearchSheet', () => ({ ScriptureSearchSheet: () => null }));
jest.mock('@/components/notebook/MoveFolderSheet', () => ({ MoveFolderSheet: (props: unknown) => { (globalThis as any).__moveSheet = props; return null; } }));
jest.mock('@/components/notebook/CreateFolderSheet', () => ({ CreateFolderSheet: (props: unknown) => { (globalThis as any).__folderSheet = props; return null; } }));
jest.mock('@/components/notebook/NoteDetailSaveIndicator', () => ({ NoteDetailSaveIndicator: () => null }));
jest.mock('@/components/ExclusiveOfferSheet', () => ({ ExclusiveOfferSheet: () => null }));
jest.mock('@/components/ui', () => ({ alpha: (color: string) => color }));
jest.mock('@/hooks/useCreationGate', () => ({
  useCreationGate: () => ({
    policy: 'granted',
    isPremium: true,
    gate: () => true,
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
import { resolveExternalNoteReload } from '@/lib/note-detail-editor';
import { AUTOSAVE_DEBOUNCE_MS } from '@/lib/autosave-controller';
import { shareNote } from '@/lib/share-note';
import { useUnfoldStore, type Note } from '@/lib/store';

const T0 = '2026-09-01T12:00:00.000Z';
const T1 = '2026-09-01T12:00:30.000Z';

const NOTE: Note = {
  id: 'note-1',
  title: 'Shared note',
  content: '<p>DEVICE A VERSION</p>',
  createdAt: T0,
  updatedAt: T0,
  category: 'general',
  tags: [],
  isFavorite: false,
  scriptureRefs: [],
};

const editorMounts = () => (globalThis as any).__editorMounts as string[];

function landServerVersion(content: string, title = NOTE.title) {
  // What a resolved push conflict / a pull writes into the store.
  useUnfoldStore.setState((state) => ({
    notes: state.notes.map((n) => (n.id === NOTE.id ? { ...n, content, title, updatedAt: T1 } : n)),
  }));
}

function editorNode(tree: any) {
  return tree.root.findAll((node: any) => node.props.testID === 'unfold-editor-mock' && typeof node.type === 'string')[0];
}

function titleInput(tree: any) {
  return tree.root.findAll((node: any) => node.type === TextInput && node.props.testID === 'note-title-input')[0];
}

describe('note-detail: an external version of the open note', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    (globalThis as any).__editorMounts = [];
    (globalThis as any).__noteKeyboard = { keyboardHeight: 320, isKeyboardUp: false };
    (globalThis as any).__toggleBold.mockClear();
    (globalThis as any).__blurEditor.mockClear();
    useUnfoldStore.getState().reset();
    useUnfoldStore.setState({ notes: [NOTE] });
    (globalThis as any).__noteParams = { noteId: 'note-1' };
    (globalThis as any).__getHtml = () => new Promise(() => {});
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('reloads the editor and title when the store changes and nothing local is pending', () => {
    let tree: any;
    act(() => { tree = renderer.create(<NoteDetailScreen />); });
    expect(editorMounts()).toEqual(['<p>DEVICE A VERSION</p>']);
    expect(titleInput(tree).props.value).toBe('Shared note');

    act(() => { landServerVersion('<p>DEVICE B VERSION (newer)</p>', 'Shared note (B)'); });

    expect(editorMounts()).toEqual(['<p>DEVICE A VERSION</p>', '<p>DEVICE B VERSION (newer)</p>']);
    expect(titleInput(tree).props.value).toBe('Shared note (B)');
    act(() => tree.unmount());
  });

  it('keeps the edit being typed, and what the other device wrote as a note of its own', async () => {
    let tree: any;
    act(() => { tree = renderer.create(<NoteDetailScreen />); });

    act(() => {
      editorNode(tree).props.onChangeHtml({ nativeEvent: { html: '<p>typing on A</p>' } });
    });
    await act(async () => { landServerVersion('<p>DEVICE B VERSION</p>'); });
    expect(editorMounts()).toHaveLength(1);

    act(() => { jest.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS + 10); });
    const { notes } = useUnfoldStore.getState();
    expect(notes).toHaveLength(2);
    expect(notes.find((note) => note.id === NOTE.id)?.content).toBe('<p>typing on A</p>');
    expect(notes.find((note) => note.id !== NOTE.id)).toMatchObject({
      title: 'Shared note (other copy)', content: '<p>DEVICE B VERSION</p>',
    });
    expect(editorMounts()).toHaveLength(1);
    act(() => tree.unmount());
  });

  const back = (tree: any) => tree.root.findAll(
    (node: any) => node.props.accessibilityLabel === 'Go back' && typeof node.type !== 'string',
  )[0].props.onPress();
  const type = (tree: any, html: string) => act(() => {
    editorNode(tree).props.onChangeHtml({ nativeEvent: { html } });
  });
  const landAt = (id: string, content: string) => act(() => {
    useUnfoldStore.setState((state) => ({
      notes: state.notes.map((note) => (note.id === id ? { ...note, content, updatedAt: '2099-01-01T00:00:00.000Z' } : note)),
    }));
  });

  it('follows another device in a note begun on this screen', () => {
    (globalThis as any).__noteParams = {};
    useUnfoldStore.setState({ notes: [] });
    let tree: any;
    act(() => { tree = renderer.create(<NoteDetailScreen />); });
    type(tree, '<p>one</p>');
    const [{ id, content }] = useUnfoldStore.getState().notes;
    expect(content).toBe('<p>one</p>'); // saved from the first words

    landAt(id, '<p>one</p><p>from the phone</p>');
    expect(editorMounts().at(-1)).toBe('<p>one</p><p>from the phone</p>');
    act(() => tree.unmount());
    expect(useUnfoldStore.getState().notes).toHaveLength(1);
  });

  it('shares what is on the page, line by line, before it is saved', async () => {
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' });
    (globalThis as any).__getHtml = async () => '<p>one</p><p>and the line just typed</p>';
    const press = (tree: any, testID: string) => act(async () => {
      tree.root.findAll((node: any) => node.props.testID === testID && node.props.onPress)[0].props.onPress();
    });
    let tree: any;
    act(() => { tree = renderer.create(<NoteDetailScreen />); });
    type(tree, '<p>one</p>');
    await press(tree, 'note-more-button');
    await press(tree, 'note-more-share');
    expect(share).toHaveBeenLastCalledWith({ title: 'Shared note', message: 'Shared note\n\none\nand the line just typed' });
    act(() => tree.unmount());

    // A note begun here, with nothing in the store yet.
    (globalThis as any).__noteParams = {};
    useUnfoldStore.setState({ notes: [] });
    act(() => { tree = renderer.create(<NoteDetailScreen />); });
    await press(tree, 'note-more-button');
    await press(tree, 'note-more-share');
    expect(share).toHaveBeenLastCalledWith({ title: 'Note', message: 'one\nand the line just typed' });
    act(() => tree.unmount());
    share.mockRestore();
  });

  it('names the folder a new note is begun in', () => {
    (globalThis as any).__noteParams = { folderId: 'family' };
    useUnfoldStore.setState({ notes: [], folders: [{ id: 'family', name: 'Family', sortOrder: 0, createdAt: T0, updatedAt: T0 }] });
    let tree: any;
    act(() => { tree = renderer.create(<NoteDetailScreen />); });
    expect(tree.root.findAll((node: any) => node.props.children === 'Family').length).toBeGreaterThan(0);
    expect((globalThis as any).__moveSheet.currentFolderId).toBe('family');
    act(() => tree.unmount());
  });

  it('makes a new folder where the folder sheet was looking, and puts the note in it', async () => {
    useUnfoldStore.setState({ folders: [{ id: 'family', name: 'Family', sortOrder: 0, createdAt: T0, updatedAt: T0 }] });
    let tree: any;
    act(() => { tree = renderer.create(<NoteDetailScreen />); });
    act(() => (globalThis as any).__moveSheet.onCreateFolder('family'));
    const sheet = (globalThis as any).__folderSheet;
    expect(sheet).toMatchObject({ visible: true, parentFolderId: 'family', parentFolderName: 'Family' });
    await act(async () => { await sheet.onSubmit('Dad', undefined, sheet.parentFolderId); });
    const made = useUnfoldStore.getState().folders.find((folder) => folder.name === 'Dad')!;
    expect(made.parentId).toBe('family');
    expect(useUnfoldStore.getState().notes[0].folderId).toBe(made.id);
    act(() => tree.unmount());
  });

  it('says so when there are no words to share', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' });
    await shareNote({ title: '', content: '<p></p><img src="x">' });
    expect(share).not.toHaveBeenCalled();
    expect(alert).toHaveBeenCalled();
    alert.mockRestore();
    share.mockRestore();
  });

  it('waits for typing the editor has not sent yet, then keeps both', async () => {
    let tree: any;
    act(() => { tree = renderer.create(<NoteDetailScreen />); });
    act(() => { editorNode(tree).props.onEditorSelectionChange({ nativeEvent: { start: 3, end: 3 } }); });
    landAt(NOTE.id, '<p>DEVICE B VERSION</p>');
    expect(editorMounts()).toHaveLength(1);
    type(tree, '<p>DEVICE A typed on</p>');
    act(() => { jest.advanceTimersByTime(5000); });
    expect(useUnfoldStore.getState().notes.map((note) => note.content).sort())
      .toEqual(['<p>DEVICE A typed on</p>', '<p>DEVICE B VERSION</p>']);
    act(() => tree.unmount());
  });

  it('shows the other version once the reader is only looking', () => {
    let tree: any;
    act(() => { tree = renderer.create(<NoteDetailScreen />); });
    act(() => { editorNode(tree).props.onEditorSelectionChange({ nativeEvent: { start: 3, end: 3 } }); });
    landAt(NOTE.id, '<p>DEVICE B VERSION</p>');
    act(() => { jest.advanceTimersByTime(1000); });
    expect(editorMounts().at(-1)).toBe('<p>DEVICE B VERSION</p>');
    act(() => tree.unmount());
  });

  it('keeps a version that lands while the editor answers on the way out', async () => {
    let answer = (_html: string) => {};
    (globalThis as any).__getHtml = () => new Promise<string>((resolve) => { answer = resolve; });
    let tree: any;
    act(() => { tree = renderer.create(<NoteDetailScreen />); });
    act(() => { titleInput(tree).props.onChangeText('Renamed here'); });
    let leaving: Promise<void> = Promise.resolve();
    act(() => { leaving = back(tree); });
    landAt(NOTE.id, '<p>DEVICE B VERSION</p>');
    await act(async () => { answer(NOTE.content); await leaving; });
    expect(useUnfoldStore.getState().notes).toMatchObject([{ title: 'Renamed here', content: '<p>DEVICE B VERSION</p>' }]);
    act(() => tree.unmount());
  });

  it('leaves an unread change alone: opening and closing a note saves nothing', async () => {
    (globalThis as any).__getHtml = async () => NOTE.content;
    let tree: any;
    act(() => { tree = renderer.create(<NoteDetailScreen />); });
    await act(async () => { await back(tree); });
    expect(useUnfoldStore.getState().notes[0]).toBe(NOTE);
    act(() => tree.unmount());
  });

  it('stores the verses it finds with the first edit, not when a note is opened', () => {
    let tree: any;
    act(() => { tree = renderer.create(<NoteDetailScreen />); });
    act(() => {
      editorNode(tree).props.onScriptureRefs({ nativeEvent: { refs: [{ rawText: 'John 3:16', start: 0, end: 9 }] } });
    });
    act(() => { jest.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS + 200); });
    expect(useUnfoldStore.getState().notes[0]).toBe(NOTE);
    type(tree, '<p>John 3:16 and more</p>');
    act(() => { jest.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS + 200); });
    expect(useUnfoldStore.getState().notes[0].scriptureRefs).toMatchObject([{ chapter: 3, verse: 16 }]);
    act(() => tree.unmount());
  });

  it('saves a note the reader emptied, and leaves when the editor cannot answer', async () => {
    (globalThis as any).__getHtml = async () => { throw new Error('Synthetic bridge failure'); };
    let tree: any;
    act(() => { tree = renderer.create(<NoteDetailScreen />); });
    act(() => { titleInput(tree).props.onChangeText(''); });
    type(tree, '<p></p>');
    await act(async () => { await back(tree); });
    expect(useUnfoldStore.getState().notes).toMatchObject([{ title: '', content: '<p></p>' }]);
    act(() => tree.unmount());
  });

  it('does not merge over letters the editor has not sent yet', () => {
    let tree: any;
    act(() => { tree = renderer.create(<NoteDetailScreen />); });
    act(() => { titleInput(tree).props.onChangeText('Renamed here'); });
    landAt(NOTE.id, '<p>DEVICE B VERSION</p>');
    act(() => { jest.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS - 50); });
    act(() => { editorNode(tree).props.onEditorSelectionChange({ nativeEvent: { start: 3, end: 3 } }); });
    act(() => { jest.advanceTimersByTime(100); });
    expect(editorMounts()).toHaveLength(1);
    type(tree, '<p>DEVICE A typed on</p>');
    act(() => { jest.advanceTimersByTime(5000); });
    expect(useUnfoldStore.getState().notes.map((note) => note.content).sort())
      .toEqual(['<p>DEVICE A typed on</p>', '<p>DEVICE B VERSION</p>']);
    act(() => tree.unmount());
  });

  it('leaves a note deleted elsewhere deleted when nothing was written since', async () => {
    (globalThis as any).__getHtml = async () => '<p>my edit</p>';
    let tree: any;
    act(() => { tree = renderer.create(<NoteDetailScreen />); });
    type(tree, '<p>my edit</p>');
    act(() => { jest.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS + 200); });
    act(() => { useUnfoldStore.setState({ notes: [] }); });
    expect(editorNode(tree)).toBeTruthy();
    await act(async () => { await back(tree); });
    expect(useUnfoldStore.getState().notes).toEqual([]);
    act(() => tree.unmount());
  });

  it('keeps the verses another device added when only the title changed here', () => {
    const ref = { bookId: 'john', bookName: 'John', chapter: 3, verseStart: 16 } as never;
    let tree: any;
    act(() => { tree = renderer.create(<NoteDetailScreen />); });
    act(() => { titleInput(tree).props.onChangeText('Renamed here'); });
    act(() => {
      useUnfoldStore.setState((state) => ({
        notes: state.notes.map((note) => ({ ...note, content: '<p>John 3:16</p>', scriptureRefs: [ref], updatedAt: T1 })),
      }));
    });
    act(() => { jest.advanceTimersByTime(3000); });
    expect(useUnfoldStore.getState().notes).toMatchObject([
      { title: 'Renamed here', content: '<p>John 3:16</p>', scriptureRefs: [ref] },
    ]);
    act(() => tree.unmount());
  });

  it('keeps words being typed when another device deletes the note', () => {
    let tree: any;
    act(() => { tree = renderer.create(<NoteDetailScreen />); });
    type(tree, '<p>still writing</p>');
    act(() => { useUnfoldStore.setState({ notes: [] }); });
    act(() => { jest.advanceTimersByTime(1000); });
    expect(useUnfoldStore.getState().notes).toMatchObject([{ content: '<p>still writing</p>' }]);
    expect(editorMounts()).toHaveLength(1);
    act(() => tree.unmount());
  });

  it('does not reload on its own save (updatedAt moves, content already matches)', () => {
    let tree: any;
    act(() => { tree = renderer.create(<NoteDetailScreen />); });

    act(() => {
      editorNode(tree).props.onChangeHtml({ nativeEvent: { html: '<p>own edit</p>' } });
    });
    act(() => { jest.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS + 200); });
    expect(useUnfoldStore.getState().notes[0].content).toBe('<p>own edit</p>');
    expect(editorMounts()).toHaveLength(1);
    act(() => tree.unmount());
  });

  it('keeps the editor mounted while Formatting opens and applies Bold to its selection', () => {
    (globalThis as any).__noteKeyboard = { keyboardHeight: 320, isKeyboardUp: true };
    let tree: any;
    act(() => { tree = renderer.create(<NoteDetailScreen />); });

    const formatting = tree.root.findByProps({ accessibilityLabel: 'Formatting' });
    act(() => formatting.props.onPress());
    expect(editorMounts()).toHaveLength(1);

    const toolbar = tree.root.findByProps({ testID: 'note-editor-toolbar' });
    act(() => toolbar.props.onLayout({ nativeEvent: { layout: { height: 184 } } }));
    expect(editorNode(tree).props.keyboardToolbarHeight).toBe(184);

    const bold = tree.root.findByProps({ accessibilityLabel: 'Bold' });
    act(() => bold.props.onPress());
    expect((globalThis as any).__toggleBold).toHaveBeenCalledTimes(1);
    expect(editorMounts()).toHaveLength(1);
    act(() => tree.unmount());
  });

  it('makes a quote and lines through words, and lights what they already are', async () => {
    (globalThis as any).__noteKeyboard = { keyboardHeight: 320, isKeyboardUp: true };
    let tree: any;
    act(() => { tree = renderer.create(<NoteDetailScreen />); });
    act(() => tree.root.findByProps({ accessibilityLabel: 'Formatting' }).props.onPress());
    const button = (label: string) => tree.root.findByProps({ accessibilityLabel: label });

    await act(async () => { button('Quote').props.onPress(); });
    expect((globalThis as any).__setBlockType).toHaveBeenLastCalledWith('blockquote');
    act(() => button('Strikethrough').props.onPress());
    act(() => button('Underline').props.onPress());
    expect((globalThis as any).__toggleStrikethrough).toHaveBeenCalledTimes(1);
    expect((globalThis as any).__toggleUnderline).toHaveBeenCalledTimes(1);

    const inQuote = { bold: false, italic: false, underline: true, strikethrough: false, code: false, hasLink: false, linkUrl: null, blockType: 'blockquote', listType: null, start: 1, end: 1 };
    act(() => editorNode(tree).props.onEditorSelectionChange({ nativeEvent: inQuote }));
    const lit = ['Bold', 'Underline', 'Strikethrough', 'Heading 1', 'Quote', 'Bullets'].filter((label) => button(label).props.accessibilityState.selected);
    expect(lit).toEqual(['Underline', 'Quote']);
    act(() => tree.unmount());
  });

  it('sends every formatting button to its own command', async () => {
    (globalThis as any).__noteKeyboard = { keyboardHeight: 320, isKeyboardUp: true };
    let tree: any;
    act(() => { tree = renderer.create(<NoteDetailScreen />); });
    act(() => tree.root.findByProps({ accessibilityLabel: 'Formatting' }).props.onPress());
    const button = (label: string) => tree.root.findByProps({ accessibilityLabel: label });
    const press = (label: string) => act(async () => { button(label).props.onPress(); });
    const { __setBlockType: setBlockType, __setList: setList, __indentList: indent, __outdentList: outdent, __toggleItalic: italic } = globalThis as any;

    expect(button('Bold').findAll((node: any) => node.props.accessibilityLargeContentTitle === 'Bold' && node.props.accessibilityShowsLargeContentViewer && node.props.collapsable === false)).not.toHaveLength(0);
    await press('Italic');
    expect(italic).toHaveBeenCalledTimes(1);
    for (const [label, type] of [['Heading 1', 'h1'], ['Heading 2', 'h2'], ['Heading 3', 'h3']]) {
      await press(label);
      expect(setBlockType).toHaveBeenLastCalledWith(type);
    }
    for (const [label, type] of [['Bullets', 'bullet'], ['Numbered', 'ordered'], ['Checklist', 'checklist']]) {
      await press(label);
      expect(setList).toHaveBeenLastCalledWith(type);
    }

    await press('Indent');
    expect([indent.mock.calls.length, outdent.mock.calls.length]).toEqual([1, 0]);
    await press('Outdent');
    expect([indent.mock.calls.length, outdent.mock.calls.length]).toEqual([1, 1]);
    act(() => tree.unmount());
  });

  it.each([
    ['', null],
    ['<p>Amen</p>', '1 word'],
    ['<p>Mercy grows</p><blockquote>in rows</blockquote>', '4 words'],
  ])('counts the words of %p beside the date', (content, label) => {
    useUnfoldStore.setState({ notes: [{ ...NOTE, content }] });
    let tree: any;
    act(() => { tree = renderer.create(<NoteDetailScreen />); });
    const said = JSON.stringify(tree.toJSON());
    if (label) expect(said).toContain(`\u00B7 ${label}"`);
    else expect(said).not.toMatch(/\d words?"/);
    act(() => tree.unmount());
  });

  it('awaits the native editor blur before dismissing the keyboard', async () => {
    (globalThis as any).__noteKeyboard = { keyboardHeight: 320, isKeyboardUp: true };
    const dismiss = jest.spyOn(Keyboard, 'dismiss').mockImplementation(() => {});
    let tree: any;
    act(() => { tree = renderer.create(<NoteDetailScreen />); });

    const done = tree.root.findByProps({ accessibilityLabel: 'Done editing' });
    await act(async () => { await done.props.onPress(); });

    expect((globalThis as any).__blurEditor).toHaveBeenCalledTimes(1);
    expect(dismiss).toHaveBeenCalledTimes(1);
    expect((globalThis as any).__blurEditor.mock.invocationCallOrder[0])
      .toBeLessThan(dismiss.mock.invocationCallOrder[0]);
    dismiss.mockRestore();
    act(() => tree.unmount());
  });
});

describe('resolveExternalNoteReload', () => {
  const base = { storeTitle: 'T', storeHtml: '<p>a</p>', editorTitle: 'T', editorHtml: '<p>a</p>', hasPendingEdit: false };

  it('is null while an edit is pending or when the store already matches the editor', () => {
    expect(resolveExternalNoteReload({ ...base, storeHtml: '<p>b</p>', hasPendingEdit: true })).toBeNull();
    expect(resolveExternalNoteReload(base)).toBeNull();
    // Visually-empty HTML on either side is the same empty note.
    expect(resolveExternalNoteReload({ ...base, storeHtml: '<p></p>', editorHtml: '' })).toBeNull();
  });

  it('returns only the parts that differ', () => {
    expect(resolveExternalNoteReload({ ...base, storeHtml: '<p>b</p>' })).toEqual({ html: '<p>b</p>' });
    expect(resolveExternalNoteReload({ ...base, storeTitle: 'New' })).toEqual({ title: 'New' });
    expect(resolveExternalNoteReload({ ...base, storeTitle: 'New', storeHtml: '<p>b</p>' })).toEqual({
      title: 'New',
      html: '<p>b</p>',
    });
  });

  it('opens the Bible at a verse tapped above the note', () => {
    let tree: any;
    act(() => { tree = renderer.create(<NoteDetailScreen />); });
    act(() => { editorNode(tree).props.onScripturePress({ nativeEvent: { rawText: 'John 3:16' } }); });
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/(tabs)/(bible)/reader',
      params: { bookId: '43', chapter: '3', verse: '16' },
    });
    act(() => tree.unmount());
  });
});
