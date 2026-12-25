import { AccessibilityInfo, FlatList } from 'react-native';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';
import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { getVersesAt } from '@/lib/bible-db';
import { getOriginalWord, getVerseStudy } from '@/lib/bible-study-db';
import { Study } from '../study/StudySheet';

jest.mock('react-native/Libraries/ReactNative/RendererProxy', () => ({
  ...jest.requireActual('react-native/Libraries/ReactNative/RendererProxy'),
  findNodeHandle: (part: { props: { children?: unknown } } | null) => part?.props.children ?? null,
}));
jest.mock('react-native-gesture-handler', () => ({ GestureDetector: ({ children }: { children: unknown }) => children }));
jest.mock('react-native-reanimated', () => ({ __esModule: true, default: { View: jest.requireActual('react-native').View } }));
jest.mock('@/lib/arrive', () => ({ Arrive: { soft: () => undefined } }));
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ reducedMotion: true, entering: () => undefined }) }));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ isDark: false, colors: new Proxy({}, { get: () => '#888888' }) }) }));
jest.mock('@/lib/useReadingFont', () => ({ useReadingFont: () => ({ body: 'Serif' }) }));
jest.mock('@/lib/haptics', () => ({ Touch: { tap: jest.fn() } }));
jest.mock('@/components/icons', () => new Proxy({}, { get: (_target, name) => (name === '__esModule' ? true : () => null) }));
jest.mock('@/components/ui/EmptyState', () => {
  const { Text, TouchableOpacity } = jest.requireActual('react-native');
  return { EmptyState: ({ title, onAction }: { title: string; onAction?: () => void }) => <TouchableOpacity accessibilityLabel={title} onPress={onAction}><Text>{title}</Text></TouchableOpacity> };
});
jest.mock('@/components/ui/PressScale', () => ({ PressScale: jest.requireActual('react-native').TouchableOpacity }));
jest.mock('@/components/light/TravelingLine', () => ({ TravelingLine: () => null }));
jest.mock('@/components/ui/SheetFrame', () => ({ SheetFrame: ({ children }: { children: unknown }) => children }));
jest.mock('@/components/ui/useSheetMotion', () => ({ useSheetDrag: () => ({}), useSheetMotion: () => ({ slideOut: (after: () => void) => { setTimeout(after, 5); } }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 59, right: 0, bottom: 34, left: 0 }) }));
jest.mock('@/lib/bible-db', () => ({
  getBibleDbStatus: () => ({ status: 'ready' }),
  getVersesAt: jest.fn(async (places: { bookId: number; chapter: number; verse: number }[], translation: string) =>
    places.map((place) => ({ ...place, id: 1, translation, text: place.bookId === 43 ? 'For God so loved the world' : 'But God proves His love for us' }))),
}));
let mockChapterFails = false;
const mockReadAgain = jest.fn();
jest.mock('@/hooks/useBibleChapter', () => ({
  useBibleChapter: ({ translation }: { translation: string }) => ({ verses: mockChapterFails ? [] : [{ verse: 16, text: `${translation} words` }], isLoading: false, refetch: mockReadAgain }),
}));
jest.mock('@/lib/bible-study-db', () => ({
  getVerseStudy: jest.fn(async (ids: number[]) => ids.map((id) => ({ id, passages: [{ start: 45005008, end: 45005008 }], notes: ['Or “only begotten”'] }))),
  getWordSpans: jest.fn(async (ids: number[]) => new Map(ids.map((id) => [id, id === 43003016 ? [{ from: 3, to: 3, strong: 'G25' }, { from: 4, to: 4, strong: 'G3588' }] : [{ from: 4, to: 4, strong: 'G25' }]]))),
  getWordMeanings: jest.fn(async () => new Map([['G25', { strong: 'G25', word: 'ἀγαπάω', sound: 'agapáō', meaning: 'to love', count: 141 }]])),
  getOriginalWord: jest.fn(async () => ({ strong: 'G25', word: 'ἀγαπάω', sound: 'agapáō', meaning: 'to love', count: 141, renderings: [{ said: 'love', times: 78 }], verses: [43003016, 45005008] })),
}));

const passage = { bookId: 43, chapter: 3, verses: [16], reference: 'John 3:16' };
const onGo = jest.fn();
const onClose = jest.fn();
let tree: ReactTestRenderer;
let client: QueryClient;

const wait = (ms: number) => act(async () => { await new Promise((done) => { setTimeout(done, ms); }); });
/** Until the sheet has left, if it was leaving, and nothing is being read any more. */
const settle = async () => {
  await wait(20);
  for (let quiet = 0; quiet < 2;) {
    quiet = client.isFetching() === 0 ? quiet + 1 : 0;
    await wait(5);
  }
};
const pressable = (match: (props: Record<string, unknown>) => boolean) =>
  tree.root.findAll((node) => typeof node.props.onPress === 'function' && match(node.props))[0];
const press = async (match: (props: Record<string, unknown>) => boolean) => {
  await act(async () => { (pressable(match).props.onPress as () => void)(); });
  await settle();
};
const words = (node: ReactTestInstance | string): string => (typeof node === 'string' ? node : node.children.map(words).join(''));
const shown = () => words(tree.root);
const labelled = (start: string) => (props: Record<string, unknown>) => String(props.accessibilityLabel ?? '').startsWith(start);

const study = (studied: typeof passage, beside: { width: number; bottom: number } | null) => (
  <QueryClientProvider client={client}>
    <Study passage={studied} translation="BSB" visible onClose={onClose} onGo={onGo} beside={beside} />
  </QueryClientProvider>
);
const sheet = (verses = passage.verses) => study({ ...passage, verses }, null);
const pane = (studied: typeof passage) => study(studied, { width: 512, bottom: 0 });
const open = async () => {
  await act(async () => { tree = create(sheet()); });
  await settle();
};

beforeEach(() => {
  jest.clearAllMocks();
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
});
afterEach(() => { act(() => tree.unmount()); client.clear(); onlineManager.setOnline(true); mockChapterFails = false; });

it('opens on the linked passages, and goes to the one that is tapped once it has closed', async () => {
  await open();
  expect(shown()).toContain('But God proves His love for us');
  await press(labelled('Romans 5:8'));
  expect(onClose).toHaveBeenCalledTimes(1);
  expect(onGo).toHaveBeenCalledWith({ bookId: 45, chapter: 5, verse: 8 });
});

it('opens the word behind a word, and comes back to the verse', async () => {
  await open();
  await press(labelled('Words tab'));
  // "The" says nothing about the verse, so it has no row.
  expect(pressable((props) => props.testID === 'bible-study-word-G3588')).toBeUndefined();
  await press((props) => props.testID === 'bible-study-word-G25');
  expect(shown()).toContain('141 times in the Berean New Testament');
  expect(pressable(labelled('Romans 5:8'))).toBeDefined();
  await press((props) => props.testID === 'bible-study-word-back');
  expect(shown()).not.toContain('141 times in the Berean New Testament');
});

it('shows both translations and the translators’ notes', async () => {
  await open();
  await press(labelled('Compare tab'));
  expect(shown()).toContain('BSB words');
  expect(shown()).toContain('KJV words');
  expect(shown()).toContain('Or “only begotten”');
});

it('opens without a connection', async () => {
  onlineManager.setOnline(false);
  await open();
  expect(shown()).toContain('But God proves His love for us');
  await press(labelled('Words tab'));
  await press((props) => props.testID === 'bible-study-word-G25');
  expect(shown()).toContain('to love');
});

it('keeps the words of a passage when other verses lead to the same one', async () => {
  jest.mocked(getVerseStudy).mockImplementation(async (ids) => ids.map((id) => ({ id, passages: id === 43003016 ? [{ start: 45005008, end: 45005008 }] : [], notes: [] })));
  await open();
  await act(async () => { tree.update(sheet([16, 17])); });
  await settle();
  expect(shown()).toContain('But God proves His love for us');
});

it('reads a word again after it failed', async () => {
  jest.mocked(getOriginalWord).mockRejectedValueOnce(new Error('disk'));
  await open();
  await press(labelled('Words tab'));
  await press((props) => props.testID === 'bible-study-word-G25');
  expect(shown()).toContain('This didn’t open');
  await press(labelled('This didn’t open'));
  expect(shown()).toContain('141 times');
});

it('says so when the Bible can’t be read, and never that a verse is missing', async () => {
  jest.mocked(getVersesAt).mockRejectedValueOnce(new Error('disk')).mockRejectedValueOnce(new Error('disk'));
  await open();
  expect(shown()).toContain('This didn’t open');
  await press(labelled('Words tab'));
  expect(shown()).toContain('This didn’t open');
  expect(shown()).not.toContain('leaves this verse out');
});

it('goes once, however often a passage is tapped as the sheet leaves', async () => {
  await open();
  const row = pressable(labelled('Romans 5:8')).props.onPress as () => void;
  act(() => { row(); row(); });
  await settle();
  expect(onGo).toHaveBeenCalledTimes(1);
});

it('offers a translation again when its chapter didn’t open', async () => {
  mockChapterFails = true;
  await open();
  await press(labelled('Compare tab'));
  expect(shown()).toContain('This chapter didn’t open.');
  await press(labelled('Try again'));
  expect(mockReadAgain).toHaveBeenCalledTimes(1);
});

it('keeps the verses it has when the next ones don’t come, and reads on after', async () => {
  const verses = Array.from({ length: 31 }, (_, index) => 45005001 + index);
  const word = await getOriginalWord('G25');
  jest.mocked(getOriginalWord).mockResolvedValueOnce({ ...word!, verses });
  await open();
  await press(labelled('Words tab'));
  await press((props) => props.testID === 'bible-study-word-G25');
  const list = () => tree.root.findAll((node) => node.props.testID === 'bible-study-word' && typeof node.props.onEndReached === 'function')[0];
  jest.mocked(getVersesAt).mockRejectedValueOnce(new Error('disk'));
  await act(async () => { (list().props.onEndReached as () => void)(); });
  await settle();
  expect(list().props.data).toHaveLength(30);
  await press(labelled('This didn’t open'));
  expect(list().props.data).toHaveLength(31);
  expect(shown()).not.toContain('This didn’t open');
});

it('stays open beside the page when a passage is opened, and leaves a word for the next verse', async () => {
  await act(async () => { tree = create(pane(passage)); });
  await settle();
  await press(labelled('Romans 5:8'));
  expect(onGo).toHaveBeenCalledWith({ bookId: 45, chapter: 5, verse: 8 });
  expect(onClose).not.toHaveBeenCalled();
  expect(shown()).toContain('John 3:16');

  await press(labelled('Words tab'));
  await press((props) => props.testID === 'bible-study-word-G25');
  expect(shown()).toContain('141 times');
  await act(async () => { tree.update(pane({ ...passage, verses: [17], reference: 'John 3:17' })); });
  await settle();
  expect(shown()).toContain('John 3:17');
  expect(shown()).not.toContain('141 times');
  await press(labelled('Close'));
  expect(onClose).toHaveBeenCalledTimes(1);
});

it('keeps its page and its open word when the window turns', async () => {
  await act(async () => { tree = create(pane(passage)); });
  await settle();
  await press(labelled('Words tab'));
  await press((props) => props.testID === 'bible-study-word-G25');
  await act(async () => { tree.update(study(passage, null)); });
  await settle();
  expect(tree.root.findAll((node) => node.props.testID === 'bible-study-pane')).toHaveLength(0);
  expect(shown()).toContain('141 times');
  // The reader says the same verses anew as Study moves beside the page.
  await act(async () => { tree.update(pane({ ...passage })); });
  await settle();
  expect(shown()).toContain('141 times');
  await press((props) => props.testID === 'bible-study-word-back');
  expect(pressable((props) => props.testID === 'bible-study-word-G25')).toBeDefined();
});

it('brings VoiceOver over to Study beside the page', async () => {
  const focus = jest.spyOn(AccessibilityInfo, 'setAccessibilityFocus').mockImplementation(() => {});
  await act(async () => { tree = create(pane(passage)); });
  await settle();
  expect(focus.mock.calls).toEqual([['John 3:16']]);
  await act(async () => { tree.update(pane({ ...passage, verses: [17], reference: 'John 3:17' })); });
  await settle();
  // Choosing another verse leaves the reader's finger on the page.
  expect(focus).toHaveBeenCalledTimes(1);
});

it('opens on the list again for a verse that was closed on a word', async () => {
  await act(async () => { tree = create(pane(passage)); });
  await settle();
  await press(labelled('Words tab'));
  await press((props) => props.testID === 'bible-study-word-G25');
  await press(labelled('Close'));
  expect(shown()).not.toContain('141 times');
});

it('begins at the top of the list for other verses', async () => {
  await act(async () => { tree = create(pane(passage)); });
  await settle();
  const list = () => tree.root.findByType(FlatList).instance;
  const first = list();
  await act(async () => { tree.update(pane({ ...passage })); });
  expect(list()).toBe(first);
  await act(async () => { tree.update(pane({ ...passage, verses: [16, 17], reference: 'John 3:16-17' })); });
  await settle();
  expect(list()).not.toBe(first);
});
