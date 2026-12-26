/** The wall gathers every prayer, and one can be prayed for, answered and told about without leaving it. */
import renderer, { act, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';
import { BackHandler, StyleSheet } from 'react-native';

let mockParams: { prayer?: string } = {};
let mockLocked = false;
let mockGate = true;
/** What happens when another page comes over this one. */
let mockBlur: (() => void)[] = [];
const mockPush = jest.fn();
const mockLeave = jest.fn();
const mockSetOptions = jest.fn();
const mockSound = { play: jest.fn(), hold: jest.fn(), leave: jest.fn() };
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush }),
  useSegments: () => ['(tabs)', '(journal)', 'prayers'],
  useNavigation: () => ({ setOptions: mockSetOptions }),
  useLocalSearchParams: () => mockParams,
  useFocusEffect: (run: () => undefined | (() => void)) => jest.requireActual('react').useEffect(() => {
    const end = run();
    if (end) mockBlur.push(end);
    return end;
  }, [run]),
}));
let mockInsets = { top: 60, bottom: 34, left: 0, right: 0 };
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => mockInsets }));
jest.mock('@/components/ExclusiveOfferSheet', () => ({ ExclusiveOfferSheet: () => null }));
jest.mock('@/hooks/useCreationGate', () => ({
  useCreationGate: () => ({ policy: 'known', gate: () => mockGate, showExclusiveOffer: false, dismissOffer: jest.fn(), handleOfferVerifiedExit: jest.fn() }),
}));
jest.mock('@/hooks/useGuardedBack', () => ({ useGuardedBack: () => mockLeave }));
jest.mock('@/hooks/useHiddenTabBar', () => ({ useHiddenTabBar: jest.fn() }));
jest.mock('@/hooks/useAdaptiveLayout', () => ({ useAdaptiveLayout: () => ({ fontScale: 1 }) }));
jest.mock('@/lib/ambient-sound-chrome', () => ({ useAmbientPlayerScrollPadding: (base: number) => base }));
jest.mock('@/lib/journal-lock', () => ({ isLockedNow: () => mockLocked }));
jest.mock('@/lib/journal-today', () => ({ todayInJournal: () => mockPlace }));
jest.mock('@/lib/prayer-sounds', () => ({ prayerSound: () => mockSound }));
jest.mock('@/lib/haptics');
const mockKept = new Map<string, string>();
jest.mock('@/lib/mmkv-storage', () => ({
  mmkvStorage: { getItem: (key: string) => mockKept.get(key) ?? null, setItem: (key: string, value: string) => { mockKept.set(key, value); }, removeItem: (key: string) => { mockKept.delete(key); } },
  getDeviceId: () => 'phone',
}));
jest.mock('expo-application', () => ({}));
jest.mock('react-native-keyboard-controller', () => ({ KeyboardAvoidingView: 'KeyboardAvoidingView' }));
jest.mock('@react-native-community/netinfo', () => ({ addEventListener: jest.fn(() => jest.fn()) }));
jest.mock('@/lib/bug-logger', () => ({ logBugError: jest.fn(), logBugEvent: jest.fn() }));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ isDark: true, colors: jest.requireActual('@/constants/colors').DarkColors }) }));
jest.mock('react-native-reanimated', () => {
  const { View, ScrollView } = jest.requireActual('react-native');
  const { useRef } = jest.requireActual('react');
  // Every timed move is over at once, so a test sees where things end.
  return {
    __esModule: true,
    default: { View, ScrollView, createAnimatedComponent: (part: unknown) => part },
    Easing: new Proxy({}, { get: () => () => 0 }),
    ReduceMotion: { Never: 'never' },
    runOnJS: (run: unknown) => run,
    useAnimatedReaction: () => {},
    useAnimatedRef: () => useRef({ scrollTo: () => {} }).current,
    useAnimatedScrollHandler: () => () => {},
    useAnimatedStyle: (style: () => object) => style(),
    useDerivedValue: (read: () => unknown) => ({ value: read() }),
    useReducedMotion: () => true,
    useSharedValue: (first: unknown) => useRef({ value: first }).current,
    withTiming: (to: unknown) => to,
    cancelAnimation: () => {},
    interpolate: (at: number, [a, b]: number[], [from, to]: number[]) => from + Math.min(1, Math.max(0, (at - a) / (b - a))) * (to - from),
  };
});
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ reducedMotion: true }) }));
jest.mock('@/components/light/useFlow', () => ({ useFlow: () => ({ value: 0 }) }));

/* eslint-disable import/first -- imports must run after the module mocks are registered. */
import { PrayersPage } from '../PrayersPage';
import { Lamps } from '@/constants/light';
import { Touch } from '@/lib/haptics';
import { forgetPrayed, prayedOn, prayerDay } from '@/lib/prayed-today';
import { mmkvStorage } from '@/lib/mmkv-storage';
import { useUnfoldStore, type JournalEntry } from '@/lib/store';
import { readWritingDrafts, WRITING_DRAFTS_KEY } from '@/lib/writing-drafts';
/* eslint-enable import/first */

let mockPlace: { devotionalId: string; dayNumber: number } | null = { devotionalId: 's', dayNumber: 2 };
const prayer = (id: string, text: string, day: number, answeredAt?: string) => ({ id, text, createdAt: `2026-12-0${day}T08:00:00.000Z`, isAnswered: Boolean(answeredAt), answeredAt });
const entry = (id: string, dayNumber: number, prayerRequests: JournalEntry['prayerRequests']): JournalEntry => ({
  id, devotionalId: 's', dayNumber, content: '', createdAt: '2026-12-01T08:00:00.000Z', updatedAt: '2026-12-01T08:00:00.000Z', prayerRequests,
});

let tree: ReactTestRenderer;
const open = (width = 402, height = 874) => {
  act(() => { tree = renderer.create(<PrayersPage />); });
  const page = tree.root.findAll((node) => typeof node.props.onLayout === 'function')[0];
  act(() => { page.props.onLayout({ nativeEvent: { layout: { width, height } } }); });
};
const pressable = (match: (props: ReactTestInstance['props']) => boolean) => tree.root.findAll((node) => match(node.props) && typeof node.props.onPress === 'function')[0];
const labelled = (label: string) => pressable((props) => props.accessibilityLabel === label || props.label === label);
const press = (label: string) => act(() => { labelled(label).props.onPress({}); });
const niches = () => [...new Set(tree.root.findAll((node) => node.props.testID === 'prayer-niche' && typeof node.props.onPress === 'function').map((node) => node.props.accessibilityLabel as string))];
const has = (testID: string) => tree.root.findAll((node) => node.props.testID === testID).length > 0;
const says = (words: string) => tree.root.findAll((node) => node.props.children === words).length > 0;
const type = (text: string) => act(() => { tree.root.findAll((node) => typeof node.props.onChangeText === 'function')[0].props.onChangeText(text); });
const kept = (id: string) => useUnfoldStore.getState().journalEntries.flatMap((e) => e.prayerRequests ?? []).find((p) => p.id === id);
const lamp = () => tree.root.findAll((node) => node.props.testID === 'prayer-lamp' && node.props.onResponderGrant)[0].props;
const at = (pageX: number, pageY = 300) => ({ nativeEvent: { pageX, pageY } });

beforeEach(() => {
  jest.useFakeTimers({ now: new Date(2026, 11, 25, 9) });
  jest.clearAllMocks();
  forgetPrayed();
  mockParams = {};
  mockInsets = { top: 60, bottom: 34, left: 0, right: 0 };
  mockBlur = [];
  mmkvStorage.removeItem(WRITING_DRAFTS_KEY);
  mockLocked = false;
  mockGate = true;
  mockPlace = { devotionalId: 's', dayNumber: 2 };
  useUnfoldStore.setState({
    devotionals: [], currentDevotionalId: null,
    journalEntries: [
      entry('e1', 1, [prayer('dad', 'Dad’s surgery', 1), prayer('move', 'Peace about the move', 2, '2026-12-05T08:00:00.000Z')]),
      entry('e3', 3, [prayer('eli', 'Eli’s first week', 3)]),
    ],
  });
});
afterEach(() => {
  act(() => { tree.unmount(); });
  jest.useRealTimers();
});

it('stands every prayer in the wall and says which ones wait', () => {
  open();
  expect(niches()).toEqual(['Eli’s first week. Waiting', 'Dad’s surgery. Waiting', 'Peace about the move. Answered']);
  expect(has('empty-niche')).toBe(true);
});

it('keeps a prayer, its words and what is written beside the menu on a closed iPhone Duo', () => {
  mockInsets = { top: 20, bottom: 20, left: 0, right: 84 };
  open(466, 678);
  const clear = (testID: string) => {
    let part: ReactTestInstance | null = tree.root.findAll((node) => node.props.testID === testID)[0];
    while (part && StyleSheet.flatten(part.props.style)?.right !== 84) part = part.parent;
    return part !== null;
  };
  press('Dad’s surgery. Waiting');
  expect(clear('one-prayer')).toBe(true);
  press('All prayers');
  press('Write a prayer');
  expect(clear('prayer-words')).toBe(true);
  act(() => { tree.unmount(); });
  useUnfoldStore.setState({ journalEntries: [] });
  open(466, 678);
  expect(clear('no-prayers')).toBe(true);
});

it('counts a prayer once the lamp was held long enough, and not a touch', () => {
  open();
  press('Dad’s surgery. Waiting');
  expect(mockSound.play).toHaveBeenCalledWith('near');
  act(() => { lamp().onResponderGrant(at(200)); jest.advanceTimersByTime(80); });
  act(() => { lamp().onResponderRelease(at(200)); });
  expect(mockSound.hold).not.toHaveBeenCalled();
  expect(prayedOn(prayerDay(new Date()))).toEqual([]);

  act(() => { lamp().onResponderGrant(at(200)); });
  act(() => { jest.advanceTimersByTime(Lamps.prays + 200); });
  act(() => { lamp().onResponderRelease(at(200)); });
  expect(mockSound.hold.mock.calls).toEqual([[true], [false]]);
  expect(prayedOn(prayerDay(new Date()))).toEqual(['dad']);
  expect(says('Amen')).toBe(true);
});

it('goes to the next one that waits with a stroke, and round again', () => {
  open();
  press('Eli’s first week. Waiting');
  const stroke = (from: number, to: number) => {
    act(() => { lamp().onResponderGrant(at(from)); jest.advanceTimersByTime(100); });
    act(() => { lamp().onResponderRelease(at(to)); });
  };
  stroke(300, 150);
  expect(says('Dad’s surgery')).toBe(true);
  stroke(300, 150);
  expect(tree.root.findAll((node) => node.props.accessibilityRole === 'header' && node.props.children === 'Eli’s first week').length).toBeGreaterThan(0);
});

it('answers a prayer, asks how, and keeps the line and its place', () => {
  open();
  press('Dad’s surgery. Waiting');
  press('It was answered');
  expect(kept('dad')).toMatchObject({ isAnswered: true });
  act(() => { jest.advanceTimersByTime(Lamps.asks + 10); });
  expect(says('How was it answered?')).toBe(true);
  type('The surgeon came out smiling.');
  press('Keep it');
  expect(kept('dad')).toMatchObject({ how: 'The surgeon came out smiling.' });
  expect(says('The surgeon came out smiling.')).toBe(true);
  press('All prayers');
  // The window stands where the lamp stood.
  expect(niches()[1]).toBe('Dad’s surgery. Answered');
});

it('leaves the line alone when it is skipped, and keeps it when the page is left', () => {
  open();
  press('Dad’s surgery. Waiting');
  press('It was answered');
  act(() => { jest.advanceTimersByTime(Lamps.asks + 10); });
  type('No');
  press('Skip');
  expect(kept('dad')?.how).toBeUndefined();
  press('Say how it was answered');
  type('He slept through the night');
  act(() => { tree.unmount(); });
  expect(kept('dad')?.how).toBe('He slept through the night');
  open();
});

it('gives back the old line when a changed one is skipped, and keeps every letter until then', () => {
  useUnfoldStore.getState().setPrayerHow('e1', 'move', 'We signed.');
  open();
  press('Peace about the move. Answered');
  press('Change the line on how it was answered');
  type('We sig');
  expect(Object.values(readWritingDrafts().journal)).toEqual([expect.objectContaining({ field: 'how:move', base: 'We signed.', text: 'We sig' })]);
  press('Skip');
  expect(kept('move')?.how).toBe('We signed.');
  expect(readWritingDrafts().journal).toEqual({});
});

it('stays with the prayer when a sync gives its page another id', () => {
  open();
  press('Peace about the move. Answered');
  press('Say how it was answered');
  type('We signed.');
  act(() => { useUnfoldStore.setState((s) => ({ journalEntries: s.journalEntries.map((page) => (page.id === 'e1' ? { ...page, id: 'canonical' } : page)) })); });
  expect(says('How was it answered?')).toBe(true);
  press('Keep it');
  expect(kept('move')?.how).toBe('We signed.');
});

it('keeps what another phone added to the line in the meantime', () => {
  const change = (how: string) => act(() => {
    useUnfoldStore.setState((s) => ({ journalEntries: s.journalEntries.map((page) => ({ ...page, prayerRequests: page.prayerRequests?.map((p) => (p.id === 'move' ? { ...p, how } : p)) })) }));
  });
  open();
  change('We signed.');
  press('Peace about the move. Answered');
  press('Change the line on how it was answered');
  type('We signed. Mom cried.');
  change('We signed. The keys came Friday.');
  press('Keep it');
  expect(kept('move')?.how).toContain('Mom cried.');
  expect(kept('move')?.how).toContain('The keys came Friday.');
});

it('leaves the line in its draft when its page is deleted on another phone', () => {
  open();
  press('Peace about the move. Answered');
  press('Say how it was answered');
  type('We signed.');
  act(() => { useUnfoldStore.setState((s) => ({ journalEntries: s.journalEntries.filter(({ id }) => id !== 'e1') })); });
  expect(has('prayer-words')).toBe(false);
  expect(Object.values(readWritingDrafts().journal)).toEqual([expect.objectContaining({ field: 'how:move', text: 'We signed.' })]);
});

it('is felt once when back lights a new prayer', () => {
  open();
  press('Write a prayer');
  type('Rain');
  jest.mocked(Touch.tap).mockClear();
  press('All prayers');
  expect(Touch.lit).toHaveBeenCalledTimes(1);
  expect(Touch.tap).not.toHaveBeenCalled();
});

it('goes quiet and stops waiting to ask when another page comes over it', () => {
  open();
  press('Dad’s surgery. Waiting');
  press('It was answered');
  act(() => { mockBlur.forEach((end) => end()); });
  expect(mockSound.leave).toHaveBeenCalled();
  act(() => { jest.advanceTimersByTime(Lamps.asks + 10); });
  expect(says('How was it answered?')).toBe(false);
  expect(says('Say how')).toBe(true);
});

it('does not ask over the journal’s lock', () => {
  open();
  press('Dad’s surgery. Waiting');
  press('It was answered');
  mockLocked = true;
  act(() => { jest.advanceTimersByTime(Lamps.asks + 10); });
  expect(says('How was it answered?')).toBe(false);
  expect(has('one-prayer')).toBe(true);
});

it('lights a new one on today’s page, and nothing for a line that is let go', () => {
  open();
  press('Write a prayer');
  type('Anna’s interview');
  // Also once a subscription has run out in the middle of it.
  mockGate = false;
  press('Cancel');
  mockGate = true;
  expect(useUnfoldStore.getState().journalEntries).toHaveLength(2);
  expect(readWritingDrafts().journal).toEqual({});
  press('Write a prayer');
  type('Anna’s interview');
  press('Light it');
  const today = useUnfoldStore.getState().journalEntries.find(({ dayNumber }) => dayNumber === 2);
  expect(today?.prayerRequests).toEqual([expect.objectContaining({ text: 'Anna’s interview', isAnswered: false })]);
  expect(has('one-prayer')).toBe(true);
  press('All prayers');
  expect(niches().at(-1)).toBe('Anna’s interview. Waiting');
});

it('changes nothing without the subscription check', () => {
  mockGate = false;
  open();
  press('Dad’s surgery. Waiting');
  press('It was answered');
  expect(kept('dad')?.isAnswered).toBe(false);
});

it('goes back one step at a time, and straight out when it was opened for one prayer', () => {
  let hardware = (): unknown => false;
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_name, run) => { hardware = () => run({} as Parameters<typeof run>[0]); return { remove: jest.fn() }; });
  open();
  press('Dad’s surgery. Waiting');
  expect(mockSetOptions).toHaveBeenLastCalledWith({ gestureEnabled: false });
  let handled: unknown;
  act(() => { handled = hardware(); });
  expect(handled).toBe(true);
  expect(has('one-prayer')).toBe(false);
  expect(hardware()).toBe(false);
  act(() => { tree.unmount(); });

  mockParams = { prayer: 's/1/dad' };
  open();
  expect(says('Dad’s surgery')).toBe(true);
  expect(has('one-prayer')).toBe(true);
  press('Back');
  expect(mockLeave).toHaveBeenCalledTimes(1);
});

it('opens the day it was written on', () => {
  open();
  press('Eli’s first week. Waiting');
  act(() => { pressable((props) => /Opens the day you wrote it$/.test(props.accessibilityLabel ?? '')).props.onPress({}); });
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/(tabs)/(journal)/journal-detail', params: { entryId: 'e3' } });
});

it('returns to the wall when the open prayer is taken away on another phone', () => {
  open();
  press('Eli’s first week. Waiting');
  act(() => { useUnfoldStore.setState((s) => ({ journalEntries: s.journalEntries.filter(({ id }) => id !== 'e3') })); });
  expect(has('one-prayer')).toBe(false);
  expect(niches()).toHaveLength(2);
});

it('says what the wall is for before there is a prayer, and offers a place only when there is one', () => {
  useUnfoldStore.setState({ journalEntries: [] });
  open();
  expect(says('No prayers yet')).toBe(true);
  press('Write a prayer');
  expect(says('What are you praying for?')).toBe(true);
  act(() => { tree.unmount(); });
  mockPlace = null;
  open();
  expect(says('No prayers yet')).toBe(true);
  expect(labelled('Write a prayer')).toBeUndefined();
});

it('takes the page’s title and its plus away while one prayer is near, and brings them back', () => {
  open();
  const rest = () => tree.root.findAll((node) => typeof node.type === 'string' && node.props.accessibilityElementsHidden !== undefined && node.findAll((part) => part.props.children === 'Prayers').length > 0)[0].props;
  expect(rest().accessibilityElementsHidden).toBe(false);
  act(() => { pressable((props) => props.testID === 'prayer-niche').props.onPress({}); });
  expect(rest()).toMatchObject({ accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants', pointerEvents: 'none' });
  press('All prayers');
  expect(rest()).toMatchObject({ accessibilityElementsHidden: false, pointerEvents: 'auto' });
});
