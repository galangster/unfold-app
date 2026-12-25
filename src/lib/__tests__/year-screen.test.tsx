/** The year as a circle: turning to a day, opening it, reading its chapter, and choosing how to keep the year. */
import renderer, { act } from 'react-test-renderer';
import { BackHandler } from 'react-native';
import YearScreen from '@/app/year';
import { YEAR_CHOICE_DEFAULTS, useYearChoice } from '@/lib/church-year-choice';

const mockElement = (...given: unknown[]) => require('react').createElement(...given);
const mockRouter = { dismissTo: jest.fn(), push: jest.fn() };
const mockLeave = jest.fn();
let mockParams: { ask?: string } = {};
let mockShared: { value: number }[] = [];
let mockReaction: ((now: number, before: number | null) => void) | undefined;
const mockSound = { day: jest.fn(), near: jest.fn(), far: jest.fn(), stop: jest.fn() };

jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => mockParams,
  useFocusEffect: (run: () => void) => require('react').useEffect(run, [run]),
}));
jest.mock('react-native-reanimated', () => {
  const { View } = require('react-native');
  const { useRef } = require('react');
  return {
    __esModule: true,
    default: { View },
    runOnJS: (call: unknown) => call,
    useAnimatedReaction: (_read: unknown, then: typeof mockReaction) => { mockReaction = then; },
    useAnimatedStyle: () => ({}),
    useSharedValue: (value: number) => {
      const made = useRef(null);
      if (!made.current) { made.current = { value }; mockShared.push(made.current); }
      return made.current;
    },
    withTiming: (value: unknown) => value,
  };
});
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 59, bottom: 34, left: 0, right: 0 }) }));
jest.mock('@/constants/animations', () => ({ Passage: {} }));
jest.mock('@/constants/light', () => ({ LightMove: {}, YearMove: { near: { duration: 0 }, rests: 260 } }));
jest.mock('@/lib/arrive', () => ({ Arrive: { linger: () => undefined, page: () => undefined }, Leave: { quick: () => undefined } }));
let mockLayout: import('@/lib/church-year-ring').YearLayout;
jest.mock('@/components/year/YearCircle', () => ({ YearCircle: ({ layout }: { layout: typeof mockLayout }) => { mockLayout = layout; return null; } }));
jest.mock('@/components/ui/Button', () => ({
  Button: ({ label, onPress, testID }: { label: string; onPress: () => void; testID: string }) => mockElement(require('react-native').TouchableOpacity, { onPress, testID }, mockElement(require('react-native').Text, null, label)),
}));
jest.mock('@/components/ui/CloseButton', () => ({ CloseButton: require('react-native').TouchableOpacity }));
jest.mock('@/components/ui/SegmentButton', () => ({ SegmentButton: require('react-native').TouchableOpacity }));
jest.mock('@/components/ui/OptionRow', () => ({ OptionRow: require('react-native').TouchableOpacity }));
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ reducedMotion: true, entering: () => undefined, exiting: () => undefined }) }));
let mockNow = new Date(2026, 11, 25, 19);
jest.mock('@/hooks/useCalendarNow', () => ({ useCalendarNow: () => mockNow }));
const mockWindow = { width: 402, height: 874, fontScale: 1, insetLeft: 0, insetRight: 0 };
jest.mock('@/hooks/useAdaptiveLayout', () => ({ useAdaptiveLayout: () => jest.requireActual('@/lib/adaptive-layout').resolveAdaptiveLayout(mockWindow) }));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ colors: {} }) }));
jest.mock('@/lib/haptics');
jest.mock('@/lib/navigation', () => ({ dismissOr: () => mockLeave() }));
jest.mock('@/lib/year-sounds', () => ({ startYearSound: () => mockSound }));
jest.mock('@/lib/mmkv-storage', () => ({ mmkvStorage: { getItem: () => null, setItem: () => undefined, removeItem: () => undefined } }));

let page: renderer.ReactTestRenderer;
const open = () => { act(() => { page = renderer.create(<YearScreen />); }); };
const at = (testID: string) => page.root.findAll((node) => node.props.testID === testID && typeof node.type !== 'string')[0];
const press = (testID: string) => act(() => { at(testID).props.onPress(); });
const words = () => JSON.stringify(page.toJSON());
/** The ring is turned to a day, counted from today. */
const turn = (to: number) => act(() => { mockReaction?.(to, 0); });
const dial = () => page.root.findAll((node) => node.props.accessibilityRole === 'adjustable')[0];
const step = (actionName: string) => act(() => { dial().props.onAccessibilityAction({ nativeEvent: { actionName } }); });

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  mockParams = {};
  mockNow = new Date(2026, 11, 25, 19);
  Object.assign(mockWindow, { width: 402, height: 874, insetLeft: 0, insetRight: 0 });
  mockShared = [];
  useYearChoice.setState(YEAR_CHOICE_DEFAULTS);
});
afterEach(() => {
  act(() => page.unmount());
  jest.useRealTimers();
});

it('opens on today, with its verse', () => {
  open();
  expect(words()).toContain('The year, from here');
  expect(words()).toContain('Christmas Day');
  expect(words()).toContain('a Savior has been born to you');
  expect(words()).toContain('See today');
});

it('says the day it is turned to, and its verse once it rests', () => {
  open();
  turn(12);
  expect(words()).toContain('Epiphany');
  expect(words()).toContain('January 6');
  expect(words()).toContain('a Savior has been born to you');
  act(() => { jest.advanceTimersByTime(300); });
  expect(words()).not.toContain('a Savior has been born to you');
  expect(mockSound.day).toHaveBeenLastCalledWith(expect.objectContaining({ name: 'Epiphany', feast: true }));
});

it('opens the day and reads its chapter in the Bible that is already there', () => {
  open();
  press('year-see');
  expect(mockSound.near).toHaveBeenCalledTimes(1);
  expect(words()).toContain('Read Luke 2');
  press('year-read');
  expect(mockRouter.dismissTo).toHaveBeenCalledWith({ pathname: '/(tabs)/(bible)/reader', params: { bookId: '42', chapter: '2', verse: '11' } });
  expect(mockRouter.push).not.toHaveBeenCalled();
});

it('offers the way back to today only on another day', () => {
  open();
  press('year-see');
  expect(at('year-today')).toBeUndefined();
  turn(3);
  press('year-today');
  expect(mockShared[0].value).toBe(0);
});

it('goes back one step at a time', () => {
  const listen = jest.spyOn(BackHandler, 'addEventListener');
  const back = () => act(() => { (listen.mock.calls[listen.mock.calls.length - 1][1] as () => boolean)(); });
  open();
  press('year-see');
  back();
  expect(at('year-see')).toBeDefined();
  expect(mockLeave).not.toHaveBeenCalled();
  back();
  expect(mockLeave).toHaveBeenCalledTimes(1);
});

it('goes from one great day to the next with VoiceOver, and day by day from near', () => {
  open();
  expect(dial().props.accessibilityValue).toEqual({ text: 'Christmas Day, December 25' });
  step('increment');
  expect(mockShared[0].value).toBe(12);
  step('activate');
  step('increment');
  expect(mockShared[0].value).toBe(1);
});

it('keeps only the two great days, or the Orthodox Easter', () => {
  mockParams = { ask: '1' };
  open();
  const pick = (find: (props: Record<string, unknown>) => boolean) => act(() => { page.root.findAll((node) => find(node.props) && typeof node.props.onPress === 'function')[0].props.onPress(); });
  pick((props) => props.label === 'Orthodox, May 2');
  expect(useYearChoice.getState().easter).toBe('eastern');
  pick((props) => props.label === 'Christmas and Easter');
  expect(useYearChoice.getState().keep).toBe('two');
  press('year-keep');
  expect(at('year-see')).toBeDefined();
});

it('asks again when nothing is kept, and closes if that stays so', () => {
  useYearChoice.setState({ keep: 'none' });
  open();
  expect(words()).toContain('How do you keep the year?');
  expect(words()).not.toContain('Orthodox');
  press('year-keep');
  expect(mockLeave).toHaveBeenCalledTimes(1);
});

it('stops its sound as it goes', () => {
  open();
  act(() => page.unmount());
  expect(mockSound.stop).toHaveBeenCalledTimes(1);
  open();
});

it('brings the verse back when the choice changes while it is away', () => {
  open();
  turn(12);
  // The last of the page's shared values is how much of the verse is seen.
  const read = mockShared[4];
  expect(read.value).toBe(0);
  act(() => { useYearChoice.setState({ easter: 'eastern' }); });
  act(() => { jest.advanceTimersByTime(1000); });
  expect(read.value).toBe(1);
});

it('stays with the day someone is looking at past midnight, and goes along with today', () => {
  open();
  mockShared[0].value = 12;
  turn(12);
  mockNow = new Date(2026, 11, 26, 8);
  act(() => { page.update(<YearScreen />); });
  expect(mockShared[0].value).toBe(11);
  expect(words()).toContain('Epiphany');
  // Nobody turned the ring, so nothing is heard.
  expect(mockSound.day).toHaveBeenCalledTimes(1);
  mockShared[0].value = 0;
  act(() => { mockReaction?.(0, 11); });
  mockSound.day.mockClear();
  mockNow = new Date(2026, 11, 27, 8);
  act(() => { page.update(<YearScreen />); });
  expect(words()).toContain('December 27');
  expect(mockSound.day).not.toHaveBeenCalled();
  expect(mockShared[0].value).toBe(0);
});

const footPlace = () => require('react-native').StyleSheet.flatten(page.root.findAll((node) => node.props.testID === 'year-foot')[0].props.style);

it.each([
  ['with no insets', { width: 900, height: 760 }],
  ['with something at both sides', { width: 951, height: 669, insetLeft: 68, insetRight: 80 }],
])('keeps the ring on the first page and the words on the second of an open folding phone %s', (_name, window) => {
  Object.assign(mockWindow, window);
  open();
  const { middle, half, whole, names } = mockLayout;
  expect(middle + half).toBeLessThan(footPlace().left);
  expect(middle + whole.radius + whole.length + names).toBeLessThan(middle + half);
});

it.each([
  ['a closed folding phone', { width: 466, height: 678, insetRight: 84 }],
  ['an open one with too little room for two pages', { width: 840, height: 678, insetRight: 84 }],
])('keeps the ring over the words, in one line with them, on %s', (_name, window) => {
  Object.assign(mockWindow, window);
  open();
  const { left, width } = footPlace();
  expect(mockLayout.middle).toBeCloseTo(left + width / 2);
  expect(mockLayout.whole.top + mockLayout.whole.radius * 2).toBeLessThan(window.height - 250);
});

it('leaves from the choice when nothing is kept', () => {
  const listen = jest.spyOn(BackHandler, 'addEventListener');
  useYearChoice.setState({ keep: 'none' });
  open();
  act(() => { (listen.mock.calls[listen.mock.calls.length - 1][1] as () => boolean)(); });
  expect(mockLeave).toHaveBeenCalledTimes(1);
});
