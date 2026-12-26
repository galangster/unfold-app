import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { BackHandler, View } from 'react-native';
import { PassageUnfolds, type UnfoldFrom } from '../PassageUnfolds';

jest.mock('react-native-reanimated', () => {
  const { useRef } = jest.requireActual<typeof import('react')>('react');
  const native = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    __esModule: true,
    default: { View: native.View, ScrollView: native.ScrollView },
    Easing: new Proxy({}, { get: () => () => (value: number) => value }),
    runOnJS: (run: unknown) => run,
    useAnimatedStyle: (style: () => object) => style(),
    useSharedValue: (value: unknown) => useRef({ value }).current,
    withDelay: (_wait: number, to: unknown) => to,
    withTiming: (to: unknown, _move: unknown, done?: (finished: boolean) => void) => { done?.(true); return to; },
  };
});
let mockInFront = true;
jest.mock('expo-router', () => ({
  useFocusEffect: (work: () => () => void) => jest.requireActual<typeof import('react')>('react').useEffect(() => (mockInFront ? work() : undefined), [work, mockInFront]),
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 59, right: 0, bottom: 34, left: 0 }) }));
jest.mock('@/hooks/useHiddenTabBar', () => ({ useHiddenTabBar: () => {} }));
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ reducedMotion: false }) }));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ isDark: true, colors: new Proxy({}, { get: () => '#888888' }) }) }));
jest.mock('@/lib/haptics');
jest.mock('@/components/icons', () => new Proxy({}, { get: (_target, name) => (name === '__esModule' ? true : () => null) }));
jest.mock('@/components/light/LightPool', () => ({ LightPool: () => null }));
jest.mock('@/components/light/useLight', () => ({ useLight: () => ({ light: '#c8a55c', mode: 'dark' }) }));
jest.mock('@/components/ui/PressScale', () => ({ PressScale: jest.requireActual('react-native').TouchableOpacity }));
jest.mock('@/components/ui/CloseButton', () => ({ CloseButton: jest.requireActual('react-native').TouchableOpacity }));
jest.mock('@/components/ui/Button', () => ({
  Button: ({ label, onPress }: { label: string; onPress: () => void }) => {
    const { Text } = jest.requireActual<typeof import('react-native')>('react-native');
    return <Text onPress={onPress}>{label}</Text>;
  },
}));
jest.mock('../ScriptureVerseBlock', () => ({
  ScriptureVerseBlock: () => { const { Text } = jest.requireActual<typeof import('react-native')>('react-native'); return <Text>The passage</Text>; },
}));
const words = (verse: number) => ({ id: verse, bookId: 43, chapter: 3, verse, text: `Words of ${verse}.`, translation: 'BSB' });
let mockChapter: { data?: object[]; isError: boolean };
jest.mock('@/hooks/useBibleChapter', () => ({ useBibleChapter: () => mockChapter }));

const from: UnfoldFrom = {
  top: 300, left: 24, width: 345, height: 90,
  passage: { bookId: 43, bookName: 'John', chapter: 3, translation: 'BSB', verses: [{ verse: 16, text: 'Words of 16.' }, { verse: 17, text: 'Words of 17.' }] },
  textStyle: { fontFamily: 'Serif', fontSize: 20, lineHeight: 35, color: '#fff' },
};
const calls = { onClosed: jest.fn(), onOpenBible: jest.fn(), onMore: jest.fn(), onFailed: jest.fn() };
let place = { x: 0, y: 59, width: 393, height: 793 };
const draw = () => render(<PassageUnfolds from={from} readableWidth={672} pageSide={24} {...calls} />);
const layout = () => fireEvent(screen.getByTestId('passage-unfolds'), 'layout', { nativeEvent: { layout: place } });
const scroll = () => screen.getByTestId('unfold-chapter', { includeHiddenElements: true });
/** What the phone tells once the verses before the passage have been set. */
const settle = (above = 500) => {
  layout();
  fireEvent(screen.getByTestId('unfold-before', { includeHiddenElements: true }), 'layout', { nativeEvent: { layout: { height: above } } });
  fireEvent(scroll(), 'contentSizeChange', 393, above + place.height);
};

beforeEach(() => {
  jest.clearAllMocks();
  mockInFront = true;
  place = { x: 0, y: 59, width: 393, height: 793 };
  mockChapter = { data: [15, 16, 17, 18].map(words), isError: false };
  jest.spyOn(View.prototype, 'measureInWindow').mockImplementation((tell) => tell(place.x, place.y, place.width, place.height));
});

it('keeps the passage where it stood, with the chapter on both sides', () => {
  draw();
  settle();
  expect(scroll().props.contentContainerStyle).toMatchObject({ paddingTop: 300 - 59, paddingLeft: 24, width: 24 + 345, minHeight: 500 + 793 });
  expect(screen.getByText('John 3')).toBeTruthy();
  expect(screen.getByText(/Words of 15/)).toBeTruthy();
  expect(screen.getByText(/Words of 18/)).toBeTruthy();
  expect(screen.queryByText(/Words of 1[67]/)).toBeNull();
});

it('stands inside its own page where the reading has one of two', () => {
  place = { x: 605, y: 24, width: 565, height: 800 };
  draw();
  settle();
  expect(scroll().props.contentContainerStyle).toMatchObject({ paddingTop: 276, paddingLeft: 24 - 605 });
});

it('is not seen until it stands where the reading does', () => {
  draw();
  layout();
  expect(scroll().props.style).toMatchObject({ opacity: 0 });
  // The reading under it can still be touched.
  expect(screen.getByTestId('passage-unfolds').props.pointerEvents).toBe('none');
  settle();
  expect(screen.getByTestId('passage-unfolds').props.pointerEvents).toBe('auto');
  expect(scroll().props.style).toMatchObject({ opacity: 1 });
});

it('sets the passage in the middle of the page once the device is turned', () => {
  draw();
  settle();
  place = { x: 0, y: 24, width: 1000, height: 600 };
  layout();
  const { paddingLeft, width } = scroll().props.contentContainerStyle;
  expect(width - paddingLeft).toBe(672);
  expect(paddingLeft).toBe((1000 - 672) / 2);
});

it('takes the new margins when they change while it is open', () => {
  const view = draw();
  settle();
  view.rerender(<PassageUnfolds from={from} readableWidth={297} pageSide={48} {...calls} />);
  expect(scroll().props.contentContainerStyle).toMatchObject({ paddingLeft: 48, width: 48 + 297 });
});

it('closes with its button and with the phone’s own way back, once', () => {
  let goBack: (() => unknown) | undefined;
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_name, handler) => { goBack = () => handler({} as never); return { remove: () => {} }; });
  draw();
  settle();
  fireEvent.press(screen.getByTestId('unfold-close'));
  act(() => { expect(goBack?.()).toBe(true); });
  expect(calls.onClosed).toHaveBeenCalledTimes(1);
});

it('leaves the phone’s way back to the tab that was opened over it', () => {
  const remove = jest.fn();
  const listen = jest.spyOn(BackHandler, 'addEventListener').mockReturnValue({ remove });
  const view = draw();
  settle();
  mockInFront = false;
  listen.mockClear();
  view.rerender(<PassageUnfolds from={from} readableWidth={672} pageSide={24} {...calls} />);
  expect(remove).toHaveBeenCalled();
  expect(listen).not.toHaveBeenCalled();
});

it('leads on to the Bible and to what else can be done with the passage', () => {
  draw();
  settle();
  fireEvent.press(screen.getByText('Read on in the Bible'));
  fireEvent.press(screen.getByTestId('unfold-more'));
  expect(calls.onOpenBible).toHaveBeenCalled();
  expect(calls.onMore).toHaveBeenCalled();
});

it.each([[{ data: [], isError: false }], [{ data: undefined, isError: true }]])('gives up where the chapter can’t be read', (chapter) => {
  mockChapter = chapter;
  draw();
  expect(calls.onFailed).toHaveBeenCalledTimes(1);
});
