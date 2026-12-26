import renderer, { act, type ReactTestRenderer } from 'react-test-renderer';
import { BackHandler, ScrollView, StyleSheet, View } from 'react-native';

const mockRouter = { replace: jest.fn() };
let mockFocused = true;
jest.mock('expo-router', () => ({ useRouter: () => mockRouter, useIsFocused: () => mockFocused }));
let mockForegrounded = true;
jest.mock('@/hooks/useAppForegrounded', () => ({ useAppForegrounded: () => mockForegrounded }));
jest.mock('react-native-reanimated', () => {
  const { View: Box } = jest.requireActual<typeof import('react-native')>('react-native');
  const { useRef } = jest.requireActual<typeof import('react')>('react');
  const chain: Record<string, unknown> = {};
  for (const step of ['duration', 'delay', 'easing']) chain[step] = () => chain;
  return {
    __esModule: true,
    default: { View: Box },
    Easing: new Proxy({}, { get: () => () => (t: number) => t }),
    FadeIn: chain, FadeInDown: chain, FadeOut: chain, FadeOutDown: chain,
    useAnimatedStyle: () => ({}),
    useSharedValue: (value: unknown) => useRef({ value }).current,
  };
});
const mockHand: Record<string, (event: object) => void> = {};
const mockTouch: Record<string, (event: object) => void> = {};
jest.mock('react-native-gesture-handler', () => {
  const made = (into: Record<string, unknown>) => {
    const chain: object = new Proxy({}, { get: (_, key: string) => (value: unknown) => { into[key] = value; return chain; } });
    return chain;
  };
  return { Gesture: { Pan: () => made(mockHand), Tap: () => made(mockTouch), Race: () => ({}) }, GestureDetector: ({ children }: { children: unknown }) => children };
});
jest.mock('react-native-keyboard-controller', () => ({ KeyboardStickyView: jest.requireActual<typeof import('react-native')>('react-native').View }));
let mockRight = 0;
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 59, bottom: 34, left: 0, right: mockRight }) }));
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ reducedMotion: false, entering: () => undefined, exiting: () => undefined }) }));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ isDark: true, colors: jest.requireActual('@/constants/colors').DarkColors }) }));
jest.mock('@/lib/haptics');
const mockLeave = jest.fn();
jest.mock('@/hooks/useGuardedBack', () => ({ useGuardedBack: () => mockLeave }));
let mockPolicy = 'granted';
jest.mock('@/hooks/useCreationGate', () => ({ useCreationGate: () => ({ policy: mockPolicy, decide: () => 'open', gate: () => true, showExclusiveOffer: false }) }));
let mockAllowed = true;
let mockPicked = false;
jest.mock('@/hooks/useStartNewSeries', () => ({ useBeforeNewSeries: () => (open: () => void) => { if (mockAllowed) open(); } }));
jest.mock('expo-image', () => ({ Image: 'Image' }));
jest.mock('@/components/ExclusiveOfferSheet', () => ({ ExclusiveOfferSheet: 'ExclusiveOfferSheet' }));
jest.mock('@/lib/auto-trial-telemetry', () => ({ trackAutoTrialPickStartTapped: jest.fn() }));
jest.mock('@/lib/auto-trial-series', () => ({ isFirstDaysSeries: () => false, namesNextPick: () => mockPicked, getStoredNextPick: () => null }));
jest.mock('@/lib/store', () => ({ useUnfoldStore: { getState: () => ({ devotionals: [], currentDevotionalId: null, checkIns: [], bibleHighlights: [] }) } }));
const mockPlayed: unknown[][] = [];
jest.mock('@/lib/path-sounds', () => ({ pathSounds: new Proxy({}, { get: (_, name: string) => (...given: unknown[]) => { mockPlayed.push([name, ...given]); } }) }));
const mockLeft = jest.fn();
jest.mock('@/lib/path-handover', () => ({ leavePath: (at: unknown) => mockLeft(at) }));
let mockScene: import('@/lib/doors/scene').TowerScene;
jest.mock('../DoorStage', () => ({ DoorStage: ({ scene }: { scene: typeof mockScene }) => { mockScene = scene; return null; } }));

/* eslint-disable import/first -- imports must run after the module mocks are registered. */
import { Flow } from '@/constants/light';
import { trackAutoTrialPickStartTapped } from '@/lib/auto-trial-telemetry';
import { DOORS } from '@/lib/doors/catalog';
import { DOOR_SOUNDS } from '@/lib/doors/sounds';
import { suggestDoors } from '@/lib/doors/suggest';
import { Doors } from '../Doors';
/* eslint-enable import/first */

let tree: ReactTestRenderer;
let pressBack: () => unknown;
const mockNoBack = jest.fn();
const draw = (from?: string) => act(() => { tree = renderer.create(<Doors from={from} />); });
const pass = (ms: number) => act(() => { for (let gone = 0; gone < ms; gone += Flow.frame) mockScene.step(Flow.frame, false); });
const button = (label: string) => tree.root.findAll((node) => node.props.label === label && node.props.onPress)[0];
const press = (label: string) => act(() => { button(label).props.onPress(); });
const tower = () => tree.root.findAllByType(View).find((node) => node.props.accessibilityRole === 'adjustable')!.props;

beforeEach(() => {
  jest.useFakeTimers({ now: new Date(2027, 4, 12) });
  jest.clearAllMocks();
  mockPlayed.length = 0;
  mockFocused = true;
  mockForegrounded = true;
  mockAllowed = true;
  mockPicked = false;
  mockRight = 0;
  mockPolicy = 'granted';
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation(((_: string, back: () => unknown) => { pressBack = back; return { remove: mockNoBack }; }) as never);
});
afterEach(() => { act(() => tree.unmount()); jest.useRealTimers(); });

it('opens a door, and leads through it to the questions of that series', () => {
  draw();
  pass(6000);
  expect(tower()).toMatchObject({ accessibilityLabel: 'Door to Trust', accessibilityValue: { text: '1 of 5' } });
  press('Open this door');
  expect(mockPlayed).toContainEqual(['strike', DOOR_SOUNDS.ark]);
  pass(5000);
  press('Walk through');
  expect(mockRouter.replace).not.toHaveBeenCalled();
  pass(8000);
  expect(mockLeft).toHaveBeenCalledTimes(1);
  expect(mockRouter.replace).toHaveBeenCalledWith({ pathname: '/new-series', params: { door: 'ark' } });
});

it('turns by VoiceOver, one door at a time, both ways round', () => {
  draw();
  pass(6000);
  const turn = (actionName: string) => { act(() => tower().onAccessibilityAction({ nativeEvent: { actionName } })); pass(2500); };
  turn('increment');
  expect(tower().accessibilityValue.text).toBe('2 of 5');
  turn('decrement');
  turn('decrement');
  expect(tower().accessibilityValue.text).toBe('5 of 5');
  turn('activate');
  expect(button('Walk through')).toBeTruthy();
});

it('opens the door that is touched, and turns when the side is', () => {
  draw();
  pass(6000);
  act(() => mockTouch.onEnd({ x: 740 }));
  pass(2500);
  expect(tower().accessibilityValue.text).toBe('2 of 5');
  act(() => mockTouch.onEnd({ x: 375 }));
  expect(button('Walk through')).toBeTruthy();
});

it('stands clear of the strip a closed iPhone Duo keeps for its clock, door and words on one line', () => {
  mockRight = 84;
  draw();
  pass(6000);
  press('Every door');
  const doors = tree.root.findByType(ScrollView).props.contentContainerStyle;
  expect(doors).toMatchObject({ paddingLeft: 0, paddingRight: 84 });
  act(() => { pressBack(); });
  const title = tree.root.findAllByType(View).find((node) => StyleSheet.flatten(node.props.style)?.marginRight === 84);
  expect(title).toBeTruthy();
  act(() => mockTouch.onEnd({ x: (750 - 84) / 2 }));
  expect(button('Walk through')).toBeTruthy();
  expect(mockScene.frame().middle).toBe((750 - 84) / 2);
});

it('tells of the door that opens, also while the tower still turns', () => {
  draw();
  pass(6000);
  act(() => mockTouch.onEnd({ x: 740 }));
  pass(50);
  press('Open this door');
  const [, second] = suggestDoors({ series: [], moods: [], psalms: 0 }, new Date());
  expect(mockPlayed).toContainEqual(['strike', DOOR_SOUNDS[second.place]]);
  expect(tree.root.findAll((node) => node.props.text === second.words)).not.toHaveLength(0);
  press('Walk through');
  expect(mockScene.stage).toBe('open');
});

it('goes back one step at a time', () => {
  draw();
  pass(6000);
  press('Open this door');
  act(() => { pressBack(); });
  expect(button('Open this door')).toBeTruthy();
  expect(mockLeave).not.toHaveBeenCalled();
  act(() => { pressBack(); });
  expect(mockLeave).toHaveBeenCalledTimes(1);
});

it('stays before the open door when a new series can’t begin yet', () => {
  mockAllowed = false;
  mockPolicy = 'denied';
  draw();
  pass(6000);
  press('Open this door');
  press('Start with Premium');
  pass(8000);
  expect(mockScene.stage).toBe('open');
  expect(mockRouter.replace).not.toHaveBeenCalled();
});

it('notes which door follows a series that came with a pick', () => {
  mockPicked = true;
  draw();
  pass(6000);
  press('Open this door');
  pass(5000);
  press('Walk through');
  expect(trackAutoTrialPickStartTapped).toHaveBeenCalledWith({ gate_action: 'open', pick_source: 'suggested' });
});

it('has every door, on the same tower', () => {
  draw();
  press('Every door');
  act(() => { tree.root.findAll((node) => node.props.accessibilityLabel === 'Elijah' && node.props.onPress)[0].props.onPress(); });
  expect(tower().accessibilityLabel).toBe('Door to Elijah');
  expect(tower().accessibilityValue.text).toBe(`${DOORS.findIndex(({ place }) => place === 'cave') + 1} of ${DOORS.length}`);
  press('Back to yours');
  expect(tower().accessibilityValue.text).toBe('1 of 5');
});

it('stands before the door they came back out of', () => {
  draw('cave');
  expect(tower().accessibilityLabel).toBe('Door to Elijah');
});

it('still lets them choose a word', () => {
  draw();
  press('Choose a word instead');
  expect(mockRouter.replace).toHaveBeenCalledWith('/new-series');
});

const redraw = () => act(() => tree.update(<Doors />));

it('goes quiet under Premium, and leaves the back button to it', () => {
  draw();
  pass(6000);
  press('Open this door');
  mockFocused = false;
  redraw();
  expect(mockPlayed.at(-1)).toEqual(['letGo']);
  expect(mockNoBack).toHaveBeenCalledTimes(1);
  mockPlayed.length = 0;
  mockFocused = true;
  redraw();
  expect(mockPlayed.map(([name]) => name)).toEqual(['hold', 'ready', 'follow']);
  act(() => { pressBack(); });
  expect(button('Open this door')).toBeTruthy();
});

it('sounds again after another app was in front', () => {
  draw();
  mockForegrounded = false;
  redraw();
  mockPlayed.length = 0;
  mockForegrounded = true;
  redraw();
  expect(mockPlayed.map(([name]) => name)).toEqual(['hold', 'ready', 'follow']);
});
