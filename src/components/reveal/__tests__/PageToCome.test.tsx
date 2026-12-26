import { StyleSheet } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import type { DevotionalDay } from '@/lib/store';
import { FacingPanes } from '@/components/ui/FacingPanes';
import { PageToCome } from '../PageToCome';

const mockWindow = { width: 390, height: 844, insetTop: 59, insetBottom: 34 };
jest.mock('@/hooks/useAdaptiveLayout', () => ({
  useAdaptiveLayout: () => jest.requireActual('@/lib/adaptive-layout').resolveAdaptiveLayout(mockWindow),
}));
const mockInject = jest.fn();
jest.mock('react-native-webview', () => {
  const ReactActual = require('react');
  return { WebView: (props: { ref?: unknown }) => {
    ReactActual.useImperativeHandle(props.ref, () => ({ injectJavaScript: mockInject }));
    return ReactActual.createElement('WebView', props);
  } };
});
jest.mock('react-native-reanimated', () => {
  const { View } = require('react-native');
  return {
    __esModule: true, default: { View }, Easing: new Proxy({}, { get: () => () => (value: number) => value }),
    useAnimatedStyle: (make: () => unknown) => make(), useReducedMotion: () => false, useSharedValue: (value: unknown) => ({ value }),
    withTiming: (to: unknown) => to, withDelay: (_: number, to: unknown) => to, withSpring: (to: unknown) => to,
  };
});
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 59, right: 0, bottom: 34, left: 0 }) }));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ isDark: true, colors: new Proxy({}, { get: () => '#888888' }) }) }));
jest.mock('@/lib/bible-api', () => ({ fetchVerse: jest.fn(async () => null), fetchVerseLocal: jest.fn(async () => null) }));
jest.mock('@/lib/useReadingFont', () => ({ useReadingFont: () => ({ body: 'Body', bodyItalic: 'BodyItalic', display: 'Display', displayItalic: 'DisplayItalic' }) }));
jest.mock('@/lib/devotional-web-fonts', () => ({ useDevotionalWebFont: () => ({ family: 'Body', css: '' }) }));
jest.mock('@/hooks/useSideRail', () => ({ useSideRail: () => null }));
jest.mock('@/components/icons', () => new Proxy({}, { get: (_, name) => (name === '__esModule' ? true : () => null) }));
jest.mock('@/components/reading/InlineReflectionJournal', () => ({ InlineReflectionJournal: () => null }));
const mockStore = { devotionals: [], bookmarks: [], bibleReaderSettings: { translation: 'BSB' }, readingPages: { upright: 'one', sideways: 'reading-first' }, readingMargin: 'medium', user: {} };
jest.mock('@/lib/store', () => ({
  ...jest.requireActual('@/lib/reading-size'),
  HIGHLIGHT_COLOR_LABELS: {},
  useUnfoldStore: Object.assign((select: (state: unknown) => unknown) => select(mockStore), { getState: () => mockStore }),
}));
jest.mock('@/components/reading/ScriptureVerseBlock', () => ({ ScriptureVerseBlock: () => null }));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn() }));
jest.mock('expo-haptics', () => ({ ImpactFeedbackStyle: {}, selectionAsync: jest.fn(), impactAsync: jest.fn() }));
jest.mock('@/lib/quoted-translation', () => ({ quotedTranslation: jest.fn(async () => null) }));
jest.mock('@/lib/logger', () => ({ logger: { error: jest.fn(), warn: jest.fn(), log: jest.fn() } }));

const day = {
  id: 'day-1', dayNumber: 1, title: 'A Quiet Path', scriptureReference: 'Psalm 23:1', scriptureText: 'The Lord is my shepherd.',
  bodyText: 'The next faithful step is enough for today.', quotableLine: '', reflectionQuestions: [], isRead: false,
} as unknown as DevotionalDay;

it('stands where the reader keeps the reading', async () => {
  const at = async (sideways: string) => {
    Object.assign(mockWindow, { width: 1210, height: 834 });
    mockStore.readingPages.sideways = sideways;
    let tree!: renderer.ReactTestRenderer;
    await act(async () => { tree = renderer.create(<PageToCome ref={null} day={day} devotionalId="a" fontSize="medium" onTitle={jest.fn()} onReady={jest.fn()} />); });
    const { panes } = tree.root.findByType(FacingPanes).props;
    act(() => tree.unmount());
    return panes;
  };
  const left = await at('reading-first');
  expect(left).toMatchObject({ axis: 'row' });
  expect(await at('reading-second')).toMatchObject({ axis: 'row', swapped: true, first: left.second });
  expect(await at('one')).toBeNull();
  Object.assign(mockWindow, { width: 390, height: 844 });
  mockStore.readingPages.sideways = 'reading-first';
});

it.each([['narrow', 12, 736], ['medium', 24, 672], ['wide', 48, 464]])('has the reader’s margins: %s', async (margin, side, measure) => {
  mockStore.readingMargin = margin;
  let tree!: renderer.ReactTestRenderer;
  await act(async () => { tree = renderer.create(<PageToCome ref={null} day={day} devotionalId="a" fontSize="medium" onTitle={jest.fn()} onReady={jest.fn()} />); });
  const styles = tree.root.findAll((node) => typeof node.type === 'string').map((node) => StyleSheet.flatten(node.props.style) ?? {});
  expect(styles.filter(({ paddingHorizontal }) => paddingHorizontal === side).length).toBeGreaterThan(0);
  expect(styles.filter(({ maxWidth }) => maxWidth === Math.min(measure, 390 - side * 2))).toHaveLength(1);
  act(() => tree.unmount());
  mockStore.readingMargin = 'medium';
});

it('says that the page stands once the words in it are laid out, and again when they change', async () => {
  jest.useFakeTimers();
  const onReady = jest.fn();
  let tree!: renderer.ReactTestRenderer;
  await act(async () => { tree = renderer.create(<PageToCome ref={null} day={day} devotionalId="a" fontSize="medium" onTitle={jest.fn()} onReady={onReady} />); });
  const web = () => tree.root.findAll((node) => (node.type as unknown) === 'WebView')[0].props;
  const docId = (web().source.html as string).match(/data-doc-id="(\d+)"/)![1];
  // The page tells its height as it loads, and once more when it is asked for the layout it stands in.
  const tell = async (layoutGeneration: number) => {
    await act(async () => {
      web().onMessage({ nativeEvent: { data: JSON.stringify({ type: 'HEIGHT_CHANGE', height: 900, docId, layoutGeneration }) } });
    });
    act(() => jest.advanceTimersByTime(50));
  };
  await tell(0);
  const asked = mockInject.mock.calls.map(([script]) => String(script).match(/__unfoldLayoutGeneration = (\d+)/)?.[1]).filter(Boolean);
  expect(asked).toEqual(['1']);
  expect(onReady).not.toHaveBeenCalled();
  await tell(Number(asked[0]));
  expect(onReady).toHaveBeenCalledTimes(1);

  const words = tree.root.findAll((node) => (node.type as unknown) === 'View' && node.props.onLayout && node.findAll((inner) => (inner.type as unknown) === 'WebView').length > 0);
  act(() => words[0].props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 354, height: 700 } } }));
  expect(onReady).toHaveBeenCalledTimes(2);
  act(() => tree.unmount());
  jest.useRealTimers();
});
