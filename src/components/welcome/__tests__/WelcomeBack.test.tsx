import renderer, { act } from 'react-test-renderer';
import { AppState, BackHandler } from 'react-native';
import { Touch } from '@/lib/haptics';

let mockTick: ((info: { timeSincePreviousFrame: number }) => void) | null = null;
let mockRunning = false;
jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: { View: 'View' },
  Easing: new Proxy({}, { get: () => () => 0 }),
  runOnJS: (run: unknown) => run,
  runOnUI: (run: unknown) => run,
  useAnimatedStyle: (make: () => object) => make(),
  useFrameCallback: (tick: never) => { mockTick = tick; return require('react').useMemo(() => ({ setActive: (on: boolean) => { mockRunning = on; } }), []); },
  useSharedValue: (value: unknown) => {
    const { useRef } = require('react');
    const made = useRef(null);
    made.current ??= { value, modify(change: (now: unknown) => unknown) { this.value = change(this.value); } };
    return made.current;
  },
}));
const mockHand: Record<string, (event: { x: number; y: number }) => void> = {};
jest.mock('react-native-gesture-handler', () => {
  const chain: object = new Proxy({}, { get: (_, name: string) => (does: never) => { mockHand[name] = does; return chain; } });
  return { Gesture: { Pan: () => chain }, GestureDetector: ({ children }: { children: unknown }) => children };
});
let mockFocused = true;
jest.mock('expo-router/react-navigation', () => ({ useIsFocused: () => mockFocused }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 59, right: 0, bottom: 34, left: 0 }) }));
let mockWindow = { width: 393, height: 852, scale: 3, fontScale: 1 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => mockWindow }));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ isDark: true, colors: { background: '#000000', text: '#ffffff', textMuted: '#888888' } }) }));
let mockStill = false;
let mockReader = false;
let mockActive = true;
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ reducedMotion: mockStill }) }));
jest.mock('@/hooks/useScreenReaderEnabled', () => ({ useScreenReaderEnabled: () => mockReader }));
jest.mock('@/hooks/useAppForegrounded', () => ({ useAppForegrounded: () => mockActive }));
jest.mock('@/hooks/useLowPowerMode', () => ({ useLowPowerMode: () => false }));
jest.mock('@/components/ui/PressFade', () => ({ PressFade: 'PressFade' }));
jest.mock('@/lib/haptics');
const mockKept = new Map<string, string>();
jest.mock('@/lib/mmkv-storage', () => ({ mmkvStorage: { getItem: (key: string) => mockKept.get(key) ?? null, setItem: (key: string, value: string) => { mockKept.set(key, value); } } }));
let mockLastRead: string | null = null;
jest.mock('@/lib/store', () => ({ useUnfoldStore: { getState: () => ({ streakLastReadDate: mockLastRead }) } }));
jest.mock('../WelcomeScene', () => ({ WelcomeScene: 'WelcomeScene' }));
const mockSound = { play: jest.fn(), follow: jest.fn(), leave: jest.fn() };
const mockStart = jest.fn((_welcome: string) => mockSound);
jest.mock('@/lib/welcome-sound', () => ({ startWelcomeSound: (welcome: string) => mockStart(welcome) }));

/* eslint-disable import/first -- imports must run after the module mocks are registered. */
import { forgetReturn, useWelcomeBack, WELCOMES, type WelcomeShown } from '@/lib/welcome-back';
import { WelcomeBack } from '../WelcomeBack';
/* eslint-enable import/first */

const place = { width: 393, height: 852, middle: 196, half: 196, horizon: 460, drop: 25, stars: [{ x: 92, y: 200 }], lamp: { x: 196, y: 807 } };
let tree: renderer.ReactTestRenderer;
let pressBack: () => unknown = () => null;
let changeState: (state: string) => void = () => undefined;
const draw = () => act(() => { tree = renderer.create(<WelcomeBack />); });
const redraw = () => act(() => tree.update(<WelcomeBack />));
const show = (given: Partial<WelcomeShown> = {}) => act(() => useWelcomeBack.setState({ shown: { welcome: 'wick', gone: 0.4, name: 'Sam', place, ...given } }));
const run = (seconds: number) => { for (let frame = 0; frame < seconds * 60; frame += 1) act(() => mockTick!({ timeSincePreviousFrame: 1000 / 60 })); };
const words = () => JSON.stringify(tree.toJSON());
const skip = () => tree.root.findAll((node) => (node.type as unknown) === 'PressFade')[0];

beforeEach(() => {
  jest.clearAllMocks();
  mockKept.clear();
  [mockStill, mockReader, mockActive, mockLastRead, mockFocused] = [false, false, true, null, true];
  AppState.currentState = 'active';
  mockWindow = { width: 393, height: 852, scale: 3, fontScale: 1 };
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_name, pressed) => { pressBack = pressed as () => unknown; return { remove: jest.fn() }; });
  jest.spyOn(AppState, 'addEventListener').mockImplementation(((_name: string, heard: never) => { changeState = heard; return { remove: jest.fn() }; }) as never);
  forgetReturn();
});
afterEach(() => act(() => tree.unmount()));

it('stands over nothing until Today asks for it', () => {
  draw();
  expect(tree.toJSON()).toBeNull();
});

it('notes that the reader is here at launch and each time the app comes back', () => {
  mockLastRead = new Date(Date.now() - 20 * 86_400_000).toISOString();
  draw();
  expect(useWelcomeBack.getState().back?.days).toBe(20);
  forgetReturn();
  mockKept.clear();
  act(() => changeState('active'));
  expect(useWelcomeBack.getState().back?.days).toBe(20);
});

it('greets by name, takes a hold, says the verse, and leaves Today behind it', () => {
  draw();
  show();
  expect(words()).toContain(WELCOMES.wick.ask);
  expect(words()).not.toContain(WELCOMES.wick.verse);
  expect(tree.root.findAll((node) => node.props.text === 'Welcome back, Sam.').length).toBeGreaterThan(0);
  expect(mockStart).toHaveBeenCalledWith('wick');
  run(1);
  act(() => mockHand.onBegin({ x: 196, y: 600 }));
  run(8);
  expect(Touch.hold).toHaveBeenCalled();
  expect(Touch.letGo).toHaveBeenCalled();
  expect(Touch.blooms).toHaveBeenCalledTimes(1);
  expect(mockSound.play).toHaveBeenCalledWith('open', 0);
  expect(words()).toContain(WELCOMES.wick.verse);
  run(16);
  expect(useWelcomeBack.getState().shown).toBeNull();
  expect(tree.toJSON()).toBeNull();
  expect(mockSound.leave).toHaveBeenCalledWith(false);
});

it('greets someone without a name', () => {
  draw();
  show({ name: '' });
  expect(tree.root.findAll((node) => node.props.text === 'Welcome back.').length).toBeGreaterThan(0);
});

it('goes at Skip, and at Back, and lets go of Today at once', () => {
  for (const leave of [() => skip().props.onPress(), () => expect(pressBack()).toBe(true)]) {
    draw();
    show();
    run(1);
    expect(skip().props.accessibilityLabel).toBe('Skip to Today');
    act(leave);
    run(0.1);
    expect(tree.root.findAll((node) => node.props.testID === 'welcome-back')[0].props.pointerEvents).toBe('none');
    run(1);
    expect(tree.toJSON()).toBeNull();
    expect(mockSound.leave).toHaveBeenLastCalledWith(true);
    act(() => tree.unmount());
  }
  draw();
});

it.each([
  ['the phone is folded or turned', () => { mockWindow = { ...mockWindow, width: 852, height: 393 }; }],
  ['a screen reader comes on', () => { mockReader = true; }],
  ['motion is switched off', () => { mockStill = true; }],
])('gives way to Today when %s', (_when, change) => {
  draw();
  show();
  run(1);
  change();
  redraw();
  act(() => undefined);
  expect(useWelcomeBack.getState().shown).toBeNull();
});

it('is still there under Reduce Motion, without asking for anything', () => {
  mockStill = true;
  draw();
  show();
  redraw();
  expect(useWelcomeBack.getState().shown).not.toBeNull();
  run(15);
  expect(useWelcomeBack.getState().shown).toBeNull();
});

it('waits while another app is in front, and lets go of the hold', () => {
  draw();
  show();
  run(1);
  act(() => mockHand.onBegin({ x: 196, y: 600 }));
  run(0.5);
  mockActive = false;
  redraw();
  expect(mockRunning).toBe(false);
  expect(Touch.letGo).toHaveBeenCalled();
  expect(mockSound.leave).toHaveBeenCalled();
  mockActive = true;
  redraw();
  expect(mockRunning).toBe(true);
  expect(mockStart).toHaveBeenCalledTimes(2);
});

it('does not take a start by the system, which nobody sees, for a visit', () => {
  AppState.currentState = 'background';
  mockLastRead = new Date(Date.now() - 20 * 86_400_000).toISOString();
  draw();
  expect(useWelcomeBack.getState().back).toBeNull();
  act(() => changeState('active'));
  expect(useWelcomeBack.getState().back?.days).toBe(20);
});

it('counts the day on which the app is left, too', () => {
  jest.useFakeTimers({ now: new Date(2026, 11, 1, 23, 50) });
  draw();
  jest.setSystemTime(new Date(2026, 11, 2, 0, 20));
  act(() => changeState('inactive'));
  act(() => changeState('background'));
  // Two days after that is no return worth a welcome.
  jest.setSystemTime(new Date(2026, 11, 4, 9, 0));
  act(() => changeState('active'));
  expect(useWelcomeBack.getState().back).toBeNull();
  jest.useRealTimers();
});

it('is drawn only by the tabs in front', () => {
  mockFocused = false;
  draw();
  show();
  expect(tree.toJSON()).toBeNull();
  expect(mockStart).not.toHaveBeenCalled();
});

it('lets the sound play out when Back moves on from the verse', () => {
  mockStill = true;
  draw();
  show();
  redraw();
  run(4);
  expect(words()).toContain(WELCOMES.wick.verse);
  act(() => { pressBack(); });
  run(3);
  expect(useWelcomeBack.getState().shown).toBeNull();
  expect(mockSound.leave).toHaveBeenLastCalledWith(false);
});
