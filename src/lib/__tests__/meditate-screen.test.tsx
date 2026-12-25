/** The guided meditation page: a feeling or a door, one meditation, and Begin. */
import renderer, { act } from 'react-test-renderer';

const mockBack = jest.fn();
let mockQa = true;
let mockAsked: Record<string, string> = {};
const mockRouter = { dismissTo: jest.fn() };
const mockElement = (...given: unknown[]) => require('react').createElement(...given);
const mockHardware: { back?: () => boolean } = {};
const mockWindow = { width: 402, height: 874, fontScale: 1 };

jest.mock('expo-router', () => {
  const { View } = require('react-native');
  return {
    Redirect: ({ href }: { href: string }) => mockElement(View, { testID: `redirect-${href}` }),
    useLocalSearchParams: () => mockAsked,
    useRouter: () => mockRouter,
    useNavigation: () => ({ setOptions: jest.fn() }),
  };
});
jest.mock('react-native-reanimated', () => {
  const { View, ScrollView } = require('react-native');
  const { useRef } = require('react');
  const same = (value: unknown, ...rest: unknown[]) => { if (typeof rest[1] === 'function') rest[1](true); return value; };
  return {
    __esModule: true,
    default: { View, ScrollView },
    runOnJS: (call: unknown) => call,
    useAnimatedStyle: () => ({}),
    useDerivedValue: (read: () => unknown) => ({ value: read() }),
    useSharedValue: (value: unknown) => useRef({ value }).current,
    withTiming: same,
    withDelay: (...given: unknown[]) => given[1],
  };
});
jest.mock('@shopify/react-native-skia', () => ({ Canvas: () => null, Skia: {} }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 59, bottom: 34, left: 0, right: 0 }) }));
jest.mock('@/constants/animations', () => ({
  Hold: { undo: 6000 }, Passage: {}, Ease: {}, beat: () => 0,
}));
jest.mock('@/lib/arrive', () => ({ Arrive: { linger: () => undefined }, Leave: { quick: () => undefined } }));
jest.mock('@/constants/light', () => ({ SceneMove: {}, LightMove: {} }));
jest.mock('@/components/meditation/scenes/Scene', () => ({
  Scene: () => null, SKY_SIZE: { width: 402, height: 874 }, useSceneInks: () => ({}), useSceneClock: () => ({ value: 0 }),
}));
jest.mock('@/components/meditation/scenes/scenes', () => ({ skyEffect: () => null, doorEffect: () => null }));
jest.mock('@/components/meditation/MeditationSheet', () => {
  const { View } = require('react-native');
  return { MeditationSheet: ({ meditation }: { meditation: unknown }) => (meditation ? mockElement(View, { testID: 'options-open' }) : null) };
});
jest.mock('@/components/ui/Button', () => {
  const { TouchableOpacity, Text } = require('react-native');
  return { Button: ({ label, onPress, testID }: { label: string; onPress: () => void; testID: string }) => mockElement(TouchableOpacity, { onPress, testID }, mockElement(Text, null, label)) };
});
jest.mock('@/components/ui/PressFade', () => ({ PressFade: require('react-native').TouchableOpacity }));
jest.mock('@/components/ui/Sheet', () => ({ Sheet: () => null }));
jest.mock('@/components/ui/Input', () => ({ Input: require('react-native').TextInput }));
jest.mock('@/components/ui/CloseButton', () => ({ CloseButton: require('react-native').TouchableOpacity }));
jest.mock('@/components/ui/SegmentButton', () => ({ SegmentButton: require('react-native').TouchableOpacity }));
jest.mock('@/components/journal/CrisisResourcesCard', () => {
  const { View } = require('react-native');
  return { CrisisResourcesCard: () => mockElement(View, { testID: 'crisis' }) };
});
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ reducedMotion: false }) }));
jest.mock('@/hooks/useScreenReaderEnabled', () => ({ useScreenReaderEnabled: () => false }));
jest.mock('@/hooks/useIdleKeepAwake', () => ({ useIdleKeepAwake: () => jest.fn() }));
jest.mock('@/hooks/useCalendarNow', () => ({ useCalendarNow: () => new Date(2026, 11, 25, 19) }));
jest.mock('@/hooks/useGuardedBack', () => ({ useGuardedBack: () => mockBack }));
let mockPassage: Promise<{ text: string } | null>;
jest.mock('@/lib/scripture-words', () => ({ scriptureWords: () => mockPassage }));
jest.mock('@/hooks/useAppForegrounded', () => ({ useAppForegrounded: () => true }));
jest.mock('@/lib/store', () => ({ useUnfoldStore: { getState: () => ({ bibleReaderSettings: { translation: 'BSB' } }) } }));
jest.mock('@/hooks/useAdaptiveLayout', () => ({ useAdaptiveLayout: () => jest.requireActual('@/lib/adaptive-layout').resolveAdaptiveLayout(mockWindow) }));
jest.mock('@/lib/mmkv-storage', () => ({ mmkvStorage: { getItem: () => null, setItem: () => undefined, removeItem: () => undefined } }));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ isDark: true, colors: new Proxy({}, { get: () => '#888888' }) }) }));
jest.mock('@/lib/haptics');
jest.mock('@/lib/qa-tools', () => ({ isQaToolsEnabled: () => mockQa }));
// Its sound has tests of its own.
jest.mock('expo-audio', () => ({
  createAudioPlayer: () => ({
    play: jest.fn(), pause: jest.fn(), remove: jest.fn(), seekTo: async () => undefined, addListener: () => ({ remove: jest.fn() }),
    setActiveForLockScreen: jest.fn(), clearLockScreenControls: jest.fn(),
  }),
}));
jest.mock('@/lib/audio-session-registry', () => ({
  retryAudioAfterInterruption: jest.fn(),
  acquireAudioSession: () => ({ isActive: () => true, configure: async () => true, release: jest.fn() }),
}));

import { BackHandler } from 'react-native';
import Meditate from '@/app/meditate';
import { Touch } from '@/lib/haptics';
import * as meditation from '@/lib/meditation/assemble';
import { MEDITATIONS } from '@/lib/meditation/library';
import { DOOR_PLACES, meditationsIn, SKY_PLACES } from '@/lib/meditation/places';
import { leaveMeditation, useMeditationPlayer } from '@/lib/meditation/player';
import { MEDITATION_DEFAULTS, useMeditationChoices } from '@/lib/meditation/state';

let mockTurn = -1;
let page: renderer.ReactTestRenderer;
const all = (testID: string) => page.root.findAll((node) => node.props.testID === testID && typeof node.type === 'string');
const has = (testID: string) => all(testID).length > 0;
const press = async (testID: string, touch: { pageX?: number; pageY?: number } = { pageX: 100, pageY: 200 }) => {
  const node = page.root.findAll((one) => one.props.testID === testID && typeof one.props.onPress === 'function')[0]!;
  await act(async () => { node.props.onPress({ nativeEvent: touch }); });
};
const said = () => JSON.stringify(page.toJSON());
const open = async () => { await act(async () => { page = renderer.create(<Meditate />); }); };
const layers = () => page.root.findAll((node) => Array.isArray(node.props.layers))[0]!.props.layers;
const playing = () => useMeditationPlayer.getState();

beforeEach(() => {
  jest.useFakeTimers();
  mockQa = true;
  mockAsked = {};
  mockPassage = Promise.resolve({ text: 'Be still.' });
  mockBack.mockClear();
  Object.assign(mockWindow, { width: 402, height: 874, fontScale: 1 });
  useMeditationChoices.setState(MEDITATION_DEFAULTS);
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_, back) => {
    mockHardware.back = back as () => boolean;
    return { remove: jest.fn() } as never;
  });
});
afterEach(async () => {
  await act(async () => { page.unmount(); });
  await act(async () => { leaveMeditation(); jest.advanceTimersByTime(120_000); });
  jest.useRealTimers();
  jest.restoreAllMocks();
});

test('readers are sent home until the content is in', async () => {
  mockQa = false;
  await open();
  expect(has('redirect-/')).toBe(true);
  expect(has('meditate-sky-weary')).toBe(false);
});

test('opens on ten feelings, with nine doors below', async () => {
  await open();
  for (const { id } of SKY_PLACES) expect(has(`meditate-sky-${id}`)).toBe(true);
  for (const { id } of DOOR_PLACES) expect(has(`meditate-door-${id}`)).toBe(true);
});

test.each([['phone', 402], ['wide window', 1180]] as const)('a feeling and Begin start a meditation: %s', async (_, width) => {
  Object.assign(mockWindow, { width, height: 874 });
  await open();
  await press('meditate-sky-weary');
  const first = meditationsIn(SKY_PLACES.find(({ id }) => id === 'weary')!)[0]!;
  expect(said()).toContain(first.title);
  await press('meditate-begin');
  expect(playing().meditation).toBe(first);
  // A reading being read aloud would keep the sound to itself.
  expect(has('meditation-session')).toBe(true);
  expect(has('meditate-place')).toBe(false);
});

test('leaving a session goes back to its place, then to the page, then away', async () => {
  await open();
  await press('meditate-door-story');
  await press('meditate-begin');
  await act(async () => { expect(mockHardware.back!()).toBe(true); });
  expect(playing().status).toBe('idle');
  expect(has('meditate-place')).toBe(true);
  await act(async () => { expect(mockHardware.back!()).toBe(true); });
  expect(has('meditate-place')).toBe(false);
  expect(mockHardware.back!()).toBe(false);
});

test('nothing goes on playing once the page is gone', async () => {
  await open();
  await press('meditate-sky-weary');
  await press('meditate-begin');
  expect(playing().status).not.toBe('idle');
  await act(async () => { page.update(<></>); });
  expect(playing().status).toBe('idle');
});

test('people to call come first behind Need help now', async () => {
  await open();
  await press('meditate-help');
  const words = said();
  expect(words.indexOf('"crisis"')).toBeGreaterThan(-1);
  expect(words.indexOf('"crisis"')).toBeLessThan(words.indexOf('meditate-begin'));
});

test('one left before its end can be picked up', async () => {
  const one = MEDITATIONS.find(({ practice }) => practice !== 'now' && practice !== 'sleep')!;
  useMeditationChoices.setState({ visits: [{ id: one.id, when: 1, place: 130, length: 'standard', guidance: 'full' }] });
  await open();
  expect(said()).toContain('Pick up at 2 min');
  await press(`meditation-${one.id}`);
  expect(playing().meditation).toBe(one);
  expect(playing().from).toBeGreaterThan(100);
  expect(playing().session!.cues.some(({ text }) => text === 'Be still.')).toBe(true);
});

test('search finds one by a word and opens its place', async () => {
  await open();
  await press('meditate-find');
  await act(async () => { page.root.findAll((node) => node.props.testID === 'meditate-search')[0]!.props.onChangeText('storm'); });
  await press('meditation-storm');
  expect(has('meditate-finder')).toBe(false);
  expect(has('meditate-place')).toBe(true);
});

test('one picked up behind a door goes straight to the sky beyond it', async () => {
  useMeditationChoices.setState({ visits: [{ id: 'lie-down', when: 1, place: 130, length: 'standard', guidance: 'full' }] });
  await open();
  await press('meditation-lie-down');
  const [layer, ...others] = layers();
  expect(others).toHaveLength(0);
  expect(layer).toMatchObject({ kind: 'sky', scene: 'snow' });
});

test('a press that does not say where, as from TalkBack, opens from the middle', async () => {
  await open();
  await press('meditate-sky-weary', {});
  expect(layers()[0].from).toEqual([201, 437]);
});

test('begins without the passage when it is slow to come, and not at all once someone has gone back', async () => {
  mockPassage = new Promise(() => {});
  await open();
  await press('meditate-sky-weary');
  await press('meditate-begin');
  expect(playing().status).toBe('idle');
  await act(async () => { jest.advanceTimersByTime(2_000); });
  expect(playing().status).toBe('playing');
  await act(async () => { mockHardware.back!(); });
  await press('meditate-begin');
  await act(async () => { mockHardware.back!(); });
  await act(async () => { jest.advanceTimersByTime(5_000); });
  expect(playing().status).toBe('idle');
});

test('a screen reader does not find the page behind the search', async () => {
  await open();
  const hidden = () => page.root.findAll((node) => node.props.importantForAccessibility === 'no-hide-descendants' && node.findAll((one) => one.props.testID === 'meditate-find').length > 0).length > 0;
  expect(hidden()).toBe(false);
  await press('meditate-find');
  expect(hidden()).toBe(true);
});

test('choosing another one while the first waits for its passage starts neither', async () => {
  mockPassage = new Promise(() => {});
  await open();
  await press('meditate-sky-weary');
  await press('meditate-begin');
  await press('meditate-options');
  await act(async () => { jest.advanceTimersByTime(5_000); });
  expect(playing().status).toBe('idle');
});

test('the hand feels a breath turn, not the one it is taken up in again, and Amen adds nothing to the tap of its button', async () => {
  jest.spyOn(meditation, 'breathTurnAt').mockImplementation(() => mockTurn);
  mockTurn = 0;
  await open();
  await press('meditate-sky-weary');
  await press('meditate-begin');
  await act(async () => { jest.advanceTimersByTime(3_000); });
  jest.clearAllMocks();
  const said = (status: 'playing' | 'paused' | 'ended') => act(async () => { useMeditationPlayer.setState({ status }); jest.advanceTimersByTime(1_500); });
  await said('paused');
  expect(Touch.still).toHaveBeenCalledTimes(1);
  jest.clearAllMocks();
  await said('playing');
  expect(Touch.breathIn).not.toHaveBeenCalled();
  mockTurn = 1;
  await act(async () => { jest.advanceTimersByTime(1_500); });
  expect(Touch.breathOut).toHaveBeenCalledTimes(1);
  await said('ended');
  expect(Touch.blooms).toHaveBeenCalledTimes(1);
  jest.clearAllMocks();
  await press('meditation-amen');
  // Button gives the tap by itself, and here it is a plain stand-in.
  expect(Object.values(Touch).reduce((felt, touch) => felt + jest.mocked(touch).mock.calls.length, 0)).toBe(0);
});

test('one asked for by a passage begins at once, and leaving it goes back to where it was asked', async () => {
  mockAsked = { one: 'alone', devotionalId: 'd', dayNumber: '3' };
  await open();
  expect(playing().meditation?.id).toBe('alone');
  await act(async () => { mockHardware.back!(); });
  expect(mockBack).toHaveBeenCalledTimes(1);
  expect(playing().status).toBe('idle');
  await act(async () => { page.unmount(); });
  await open();
  await act(async () => { useMeditationPlayer.setState({ status: 'ended' }); jest.advanceTimersByTime(1_500); });
  await act(async () => { page.root.findAll((node) => node.props.label === 'Write a line')[0]!.props.onPress(); });
  expect(mockRouter.dismissTo).toHaveBeenCalledWith({ pathname: '/(tabs)/(today)/journal', params: { devotionalId: 'd', dayNumber: '3' } });
  expect(playing().status).toBe('idle');
});
