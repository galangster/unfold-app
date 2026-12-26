/** The page that reads aloud, as it is, with a phone's drawing and sound left out. */
import renderer, { act } from 'react-test-renderer';
import type { AudioStatus } from 'expo-audio';

const mockWindow = { width: 402, height: 874, fontScale: 1 };
let mockHears = false;
let mockLight = true;
const mockElement = (...given: unknown[]) => require('react').createElement(...given);
/** Everything that waits for the clock, and the clock itself. */
const mockFrame: { step?: (told: { timeSincePreviousFrame: number }) => void; on: boolean } = { on: false };
const mockReactions = new Map<object, () => void>();
const mockScrollTo = jest.fn();
/** The moment that the scene is drawn from. */
let mockScene: { value: unknown };
let mockTold: (status: Partial<AudioStatus>) => void = () => {};
const mockSeek = jest.fn(async (_to: number) => undefined);

jest.mock('react-native-reanimated', () => {
  const { View, ScrollView, Text } = require('react-native');
  const { useRef, useEffect } = require('react');
  const curve = () => (value: number) => value;
  return {
    __esModule: true,
    default: { View, ScrollView, Text, createAnimatedComponent: (part: unknown) => part },
    Easing: { bezier: curve, in: curve, inOut: curve, out: curve },
    interpolate: (at: number, [a, b]: number[], [c, d]: number[]) => c! + (d! - c!) * Math.min(1, Math.max(0, (at - a!) / (b! - a!))),
    interpolateColor: (at: number, _: unknown, colors: string[]) => colors[Math.round(at)],
    runOnJS: (call: unknown) => call,
    scrollTo: (...given: unknown[]) => mockScrollTo(...given),
    useAnimatedRef: () => useRef(null),
    useAnimatedScrollHandler: (handlers: { onBeginDrag: () => void }) => handlers,
    useAnimatedStyle: () => ({}),
    useDerivedValue: (read: () => unknown) => ({ get value() { return read(); } }),
    useSharedValue: (value: unknown) => useRef({ value }).current,
    useAnimatedReaction: (read: () => unknown, act: (now: unknown, before: unknown) => void) => {
      const last = useRef(undefined);
      const key = useRef({}).current;
      mockReactions.set(key, () => { const now = read(); act(now, last.current); last.current = now; });
      useEffect(() => () => { mockReactions.delete(key); }, [key]);
    },
    useFrameCallback: (step: typeof mockFrame.step) => { mockFrame.step = step; return useRef({ setActive: (on: boolean) => { mockFrame.on = on; } }).current; },
    withTiming: (value: unknown) => value,
  };
});
jest.mock('react-native-gesture-handler', () => {
  const { View } = require('react-native');
  const tap = { runOnJS: () => tap, onEnd: (then: unknown) => ({ then }) };
  return { Gesture: { Tap: () => tap }, GestureDetector: ({ gesture, children }: { gesture: { then: unknown }; children: unknown }) => mockElement(View, { testID: 'sky-touch', onTap: gesture.then }, children) };
});
jest.mock('../ListeningScene', () => {
  const { View } = require('react-native');
  const scene = (testID: string) => ({ moment }: { moment: typeof mockScene }) => { mockScene = moment; return mockElement(View, { testID }); };
  return { WordsScene: scene('scene-words'), LandScene: scene('scene-land'), SkyScene: scene('scene-sky'), FlameScene: scene('scene-flame') };
});
jest.mock('expo-linear-gradient', () => ({ LinearGradient: () => null }));
jest.mock('@/components/ui/AnimatedText', () => ({ AnimatedText: require('react-native').Text }));
jest.mock('@/components/light/LightPool', () => ({ LightPool: () => null }));
jest.mock('@/components/light/TimeRing', () => ({ TimeRing: ({ children }: { children: unknown }) => children }));
jest.mock('@/components/light/useLight', () => ({ useLight: () => ({ light: '#888888' }) }));
jest.mock('@/components/light/useLightSeen', () => ({ useLightSeen: () => mockLight }));
jest.mock('@/components/ui/Sheet', () => ({ Sheet: ({ visible, children }: { visible: boolean; children: (dismiss: () => void) => unknown }) => (visible ? children(() => {}) : null) }));
jest.mock('@/components/ui/OptionRow', () => ({ OptionRow: ({ label, onPress }: { label: string; onPress: () => void }) => mockElement(require('react-native').View, { testID: `way-${label}`, onPress }) }));
jest.mock('@/components/ui/SegmentButton', () => ({ SegmentButton: () => null }));
jest.mock('@/components/ui/Toggle', () => ({ Toggle: () => null }));
jest.mock('@/components/ui/Button', () => ({ Button: ({ label, onPress, testID }: { label: string; onPress: () => void; testID: string }) => mockElement(require('react-native').Text, { testID, onPress }, label) }));
jest.mock('@/components/ui/ScreenHeader', () => ({
  ScreenHeader: ({ onBack, backTestID, right }: { onBack: () => void; backTestID: string; right: unknown }) => mockElement(require('react-native').View, null, mockElement(require('react-native').View, { testID: backTestID, onPress: onBack }), right),
}));
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ reducedMotion: false }) }));
jest.mock('@/hooks/useScreenReaderEnabled', () => ({ useScreenReaderEnabled: () => mockHears }));
jest.mock('@/hooks/useIdleKeepAwake', () => ({ useIdleKeepAwake: () => () => undefined }));
jest.mock('@/hooks/useAdaptiveLayout', () => ({ useAdaptiveLayout: () => jest.requireActual('@/lib/adaptive-layout').resolveAdaptiveLayout(mockWindow) }));
jest.mock('@/lib/mmkv-storage', () => ({ mmkvStorage: { getItem: () => null, setItem: () => undefined, removeItem: () => undefined } }));
jest.mock('@/lib/store', () => ({ useUnfoldStore: (read: (state: unknown) => unknown) => read({ user: {} }), FONT_SIZE_VALUES: { medium: { body: 18, scripture: 21 } } }));
jest.mock('@/components/reading/day-title', () => ({ dayTitleStyle: () => ({}) }));
jest.mock('@/lib/useReadingFont', () => ({ useReadingFont: () => ({ body: 'serif' }) }));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ isDark: true, colors: new Proxy({}, { get: () => '#888888' }) }) }));
jest.mock('@/lib/haptics');
jest.mock('expo-audio', () => ({
  createAudioPlayer: () => ({
    isLoaded: true, currentStatus: { isLoaded: true, playing: false }, currentTime: 0, play: jest.fn(), pause: jest.fn(), remove: jest.fn(), seekTo: (to: number) => mockSeek(to), setPlaybackRate: jest.fn(),
    addListener: (_: string, told: typeof mockTold) => { mockTold = told; return { remove: jest.fn() }; },
    setActiveForLockScreen: jest.fn(), clearLockScreenControls: jest.fn(),
  }),
}));
jest.mock('@/lib/audio-session-registry', () => ({
  getAudioSessionSnapshot: () => ({ owner: null, revision: 0 }), watchAudioSession: () => () => {}, outranks: () => false, retryAudioAfterInterruption: jest.fn(),
  acquireAudioSession: () => ({ isActive: () => true, configure: async () => true, release: jest.fn() }),
}));

import { LISTENING_DEFAULTS, useListeningChoices, WAYS } from '@/lib/listening/choices';
import { sentencesOf } from '@/lib/listening/model';
import { leaveListening, pauseListening, placeOf, useListening } from '@/lib/listening/player';
import { sampleRecording } from '@/lib/listening/source';
import { starsOf } from '@/lib/listening/places';
import { ListeningScreen } from '../ListeningScreen';

const recording = sampleRecording();
const sentences = sentencesOf(recording.narration);
const onClose = jest.fn();
let page: renderer.ReactTestRenderer;
const has = (testID: string) => page.root.findAll((node) => node.props.testID === testID).length > 0;
const press = async (testID: string) => {
  const node = page.root.findAll((one) => one.props.testID === testID && typeof one.props.onPress === 'function')[0]!;
  await act(async () => { node.props.onPress({ nativeEvent: {} }); });
};
const open = async () => { await act(async () => { page = renderer.create(<ListeningScreen recording={recording} onClose={onClose} />); }); await speaks(0); };
const speaks = (at: number) => act(async () => { mockTold({ isLoaded: true, playing: true, currentTime: at, timeControlStatus: 'playing' }); });
/** Lets this much time go by, a frame at a time, as far as the frames are running. */
const pass = async (seconds: number) => {
  for (let i = 0; i < seconds * 10; i++) {
    await act(async () => {
      jest.advanceTimersByTime(100);
      if (!mockFrame.on) return;
      mockFrame.step?.({ timeSincePreviousFrame: 100 });
      [...mockReactions.values()].forEach((react) => react());
    });
  }
};
const place = () => placeOf(useListening.getState());
/** Every paragraph says where its lines are, one line each and 400 points apart. */
const layOut = () => act(async () => {
  page.root.findAll((node) => node.props.testID === 'lit-reading')[0]!.props.onContentSizeChange(402, 4000);
  page.root.findAll((node) => typeof node.type === 'string' && typeof node.props.onLayout === 'function').forEach((node, i) => node.props.onLayout({ nativeEvent: { layout: { y: i * 400 } } }));
  page.root.findAll((node) => typeof node.type === 'string' && typeof node.props.onTextLayout === 'function' && node.props.accessibilityLabel).forEach((node) => node.props.onTextLayout({ nativeEvent: { lines: [{ text: node.props.accessibilityLabel, x: 0, y: 0, width: 300, height: 30 }] } }));
});

beforeEach(() => {
  jest.useFakeTimers();
  mockHears = false;
  mockLight = true;
  mockScrollTo.mockClear();
  mockSeek.mockClear();
  mockReactions.clear();
  useListeningChoices.setState(LISTENING_DEFAULTS);
});
afterEach(async () => {
  await act(async () => { page.unmount(); });
  leaveListening();
  jest.useRealTimers();
});

it('opens on the sky, and turns to the way that is picked', async () => {
  await open();
  expect(has('scene-sky') && has('lit-sentence')).toBe(true);
  for (const { id, name } of [WAYS[1], WAYS[2], WAYS[3], WAYS[0]]) {
    await press('listening-ways');
    await press(`way-${name}`);
    await pass(3);
    expect(has(`scene-${id}`)).toBe(true);
    expect(has('lit-sentence')).toBe(id !== 'words');
    expect(has('lit-reading')).toBe(id === 'words');
    expect(useListeningChoices.getState().way).toBe(id);
  }
  expect(useListening.getState().status).toBe('playing');
});

it('reads from the sentence that is touched', async () => {
  useListeningChoices.setState({ way: 'words' });
  await open();
  const sentence = page.root.findAll((node) => typeof node.props.onPress === 'function' && node.props.suppressHighlighting)[0]!;
  await act(async () => { sentence.props.onPress(); });
  expect(place()).toBe(sentences[0]!.from);
});

it('reads from the star that is touched, and from no other place in the sky', async () => {
  await open();
  const { width, height } = mockWindow;
  const stars = starsOf(sentences.length, { x: width / 2, y: height * 0.345 }, Math.min(width * 0.39, height * 0.185));
  const touch = (at: { x: number; y: number }) => act(async () => { page.root.findAll((node) => node.props.testID === 'sky-touch')[0]!.props.onTap(at); });
  await touch({ x: 5, y: height - 5 });
  expect(place()).toBe(0);
  await touch(stars[4]!);
  expect(place()).toBe(sentences[4]!.from);
});

it('follows the voice down the page, but not while it stands', async () => {
  useListeningChoices.setState({ way: 'words' });
  await open();
  await layOut();
  await speaks(sentences.at(-1)!.from);
  await pass(2);
  expect(mockScrollTo).toHaveBeenCalled();
  await act(async () => { pauseListening(); });
  await pass(2);
  mockScrollTo.mockClear();
  await pass(4);
  expect(mockScrollTo).not.toHaveBeenCalled();
});

it('leaves the page to someone who has a screen reader', async () => {
  useListeningChoices.setState({ way: 'words' });
  mockHears = true;
  await open();
  await layOut();
  await speaks(sentences.at(-1)!.from);
  await pass(2);
  expect(mockScrollTo).not.toHaveBeenCalled();
});

it('stops its clock a little after the voice has stopped', async () => {
  await open();
  expect(mockFrame.on).toBe(true);
  await press('listening-lamp');
  expect(useListening.getState().status).toBe('paused');
  await pass(8);
  expect(mockFrame.on).toBe(false);
  await press('listening-lamp');
  expect(mockFrame.on).toBe(true);
});

it.each([[true, 60, 60], [false, 4, 15]])('draws its scene anew only as often as it must in a second (lines may move: %s)', async (light, least, most) => {
  mockLight = light;
  await open();
  await pass(3);
  const drawn = new Set();
  for (let i = 0; i < 60; i++) {
    await act(async () => {
      jest.advanceTimersByTime(17);
      mockFrame.step?.({ timeSincePreviousFrame: 17 });
      [...mockReactions.values()].forEach((react) => react());
    });
    drawn.add(mockScene.value);
  }
  expect(drawn.size).toBeGreaterThanOrEqual(least);
  expect(drawn.size).toBeLessThanOrEqual(most);
});

it('goes on reading when it is closed', async () => {
  await open();
  await press('listening-close');
  expect(onClose).toHaveBeenCalled();
  expect(useListening.getState().status).toBe('playing');
});
