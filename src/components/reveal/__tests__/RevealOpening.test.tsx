import type { ComponentProps } from 'react';
import renderer, { act } from 'react-test-renderer';
import { AccessibilityInfo } from 'react-native';
import { Touch } from '@/lib/haptics';
import type { DevotionalDay } from '@/lib/store';

let mockTick: ((info: { timeSincePreviousFrame: number }) => void) | null = null;
let mockRunning = false;
/** A shared value changed in place has said so. */
const mockChanged = jest.fn();
/** Holds what the drawing side has to say, for as long as it is a list. */
let mockLate: (() => void)[] | null = null;
jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: { View: 'View' },
  Easing: new Proxy({}, { get: () => () => 0 }),
  runOnJS: (run: (...said: unknown[]) => void) => (...said: unknown[]) => { if (mockLate) mockLate.push(() => run(...said)); else run(...said); },
  runOnUI: (run: unknown) => run,
  useAnimatedStyle: (make: () => object) => make(),
  useDerivedValue: (make: () => unknown) => ({ get value() { return make(); } }),
  useFrameCallback: (tick: never) => { mockTick = tick; return require('react').useMemo(() => ({ setActive: (on: boolean) => { mockRunning = on; } }), []); },
  useSharedValue: (value: unknown) => require('react').useRef({ value, modify: () => mockChanged(value) }).current,
}));
const mockHand: Record<string, (event: object, manager: object) => void> = {};
jest.mock('react-native-gesture-handler', () => {
  const chain: Record<string, unknown> = {};
  for (const name of ['enabled', 'onTouchesDown', 'onTouchesMove', 'onTouchesUp', 'onTouchesCancelled']) chain[name] = (does: never) => { mockHand[name] = does; return chain; };
  return { Gesture: { Manual: () => chain }, GestureDetector: ({ children }: { children: unknown }) => children };
});
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 59, right: 0, bottom: 34, left: 0 }) }));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ colors: { background: '#000000', text: '#ffffff', textMuted: '#888888' }, isDark: true }) }));
jest.mock('@/hooks/useAdaptiveLayout', () => ({ useAdaptiveLayout: () => ({ availableWidth: 402 }) }));
jest.mock('@/hooks/useRevealActivity', () => ({ useRevealActivity: () => mockActive }));
jest.mock('@/components/light/useLightSeen', () => ({ useLightSeen: () => true }));
jest.mock('@/lib/haptics');
let mockDraws = true;
let mockActive = true;
jest.mock('../RevealScene', () => ({ RevealScene: 'RevealScene', revealEffect: () => (mockDraws ? {} : null) }));
jest.mock('../PageToCome', () => ({ PageToCome: 'PageToCome' }));
const mockHear = jest.fn();
jest.mock('../useRevealSound', () => ({ useRevealSound: () => ({ hear: mockHear, share: jest.fn() }) }));
let mockTaken = 'taken';
const mockPictures: { take: jest.Mock; keep: jest.Mock }[] = [];
jest.mock('../usePicture', () => ({
  usePicture: () => {
    const { useMemo } = require('react');
    return useMemo(() => {
      const made = { ref: { current: null }, picture: null, take: jest.fn(async () => mockTaken), keep: jest.fn(() => 'page') };
      mockPictures.push(made);
      return made;
    }, []);
  },
}));

/* eslint-disable import/first -- imports must run after the module mocks are registered. */
import { RevealOpening } from '../RevealOpening';
/* eslint-enable import/first */

const day = { id: 'day-a-2', dayNumber: 2, title: 'The Middle Hour' } as DevotionalDay;
const tree = { now: null as unknown as renderer.ReactTestRenderer };
type Props = ComponentProps<typeof RevealOpening>;
function draw(given: Partial<Props> = {}) {
  const props: Props = {
    name: 'first', series: 'Ordinary Hours', title: 'The Middle Hour', dayLabel: 'Day 2 of 3', day, devotionalId: 'a', fontSize: 'medium',
    label: 'New devotional ready', still: false, onOpen: jest.fn(), onOpened: jest.fn(), ...given,
  };
  act(() => { tree.now = renderer.create(<RevealOpening {...props} />); });
  return props;
}
const all = (type: string) => tree.now.root.findAll((node) => (node.type as unknown) === type);
const button = () => tree.now.root.findAll((node) => node.props.accessibilityLabel === "Reveal today's reading" && typeof node.props.onPress === 'function')[0];
const run = (seconds: number) => act(() => { for (let frame = 0; frame < seconds * 60; frame += 1) mockTick!({ timeSincePreviousFrame: 1000 / 60 }); });
const title = () => tree.now.root.findAll((node) => (node.type as unknown) === 'Text' && typeof node.props.onTextLayout === 'function' && typeof node.props.onLayout === 'function')[0];
const layout = (y: number, height: number) => ({ nativeEvent: { layout: { x: 0, y, width: 354, height } } });
/** What the phone says about the title, in either order. */
function measure(lines: string[], linesFirst: boolean) {
  const set = title();
  const foot = tree.now.root.findAll((node) => (node.type as unknown) === 'Text' && node.props.children === 'Day 2 of 3' && node.props.onLayout)[0];
  const says = [
    () => set.props.onTextLayout({ nativeEvent: { lines: lines.map((text, index) => ({ text, x: 0, y: index * 38, width: text.length * 12, height: 38 })) } }),
    () => { set.props.onLayout(layout(0, lines.length * 38)); foot.props.onLayout(layout(lines.length * 38 + 12, 20)); },
  ];
  act(() => { (linesFirst ? says : says.reverse()).forEach((say) => say()); });
}
/** How far along its line each piece begins. */
const measurePieces = () => act(() => tree.now.root.findAll((node) => (node.type as unknown) === 'Text' && node.props.numberOfLines === 1 && node.props.onTextLayout)
  .forEach((node) => node.props.onTextLayout({ nativeEvent: { lines: [{ width: 40 }] } })));
const setting = () => all('RevealScene')[0].props.setting;

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  mockPictures.length = 0;
  mockDraws = true;
  mockActive = true;
  mockLate = null;
  mockTaken = 'taken';
  jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
});
afterEach(() => {
  act(() => tree.now.unmount());
  jest.useRealTimers();
});

it.each([[true], [false]])('puts the title in the scene whichever is measured first (lines first: %s)', (linesFirst) => {
  draw();
  expect(setting().words).toBeNull();
  // One word, so nothing else is measured afterwards.
  measure(['Mercy'], linesFirst);
  expect(setting().words.title[2] - setting().words.title[0]).toBe(60);
  expect(mockPictures[0].take).toHaveBeenCalledTimes(1);
});

it('raises the title by whole points to where it is read, and takes a new picture when it moves', () => {
  draw();
  measure(['Mercy'], true);
  act(() => all('PageToCome')[0].props.onTitle(24, 161.33, 354));
  const [across, up] = setting().rise;
  expect(across).toBe(0);
  expect(up).toBe(Math.round(up));
  expect(setting().words.title[1] + up).toBeCloseTo(161.33);
  expect(mockPictures[0].take).toHaveBeenCalledTimes(2);
});

it('breaks a title that would end on a lone word as the reader does', () => {
  draw({ title: 'Named before you spoke' });
  measure(['Named before you', 'spoke'], true);
  expect(title().props.children).toBe('Named before you\u00a0spoke');
  measure(['Named before', 'you\u00a0spoke'], true);
  expect(title().props.children).toBe('Named before you\u00a0spoke');
  measurePieces();
  expect(setting().words.title[2] - setting().words.title[0]).toBe('Named before'.length * 12);
});

it('takes the page again once its lines have settled', () => {
  draw();
  act(() => all('PageToCome')[0].props.onReady());
  expect(mockPictures[1].take).toHaveBeenCalledTimes(1);
  act(() => jest.advanceTimersByTime(400));
  expect(mockPictures[1].take).toHaveBeenCalledTimes(2);
});

it('lets the water keep the title where it is read', () => {
  draw({ name: 'still' });
  measure(['Mercy'], true);
  act(() => all('PageToCome')[0].props.onTitle(24, 161.33, 354));
  expect(setting().rise).toEqual([0, 0]);
});

it('opens from the button into the picture of the reading, once', async () => {
  const { onOpen, onOpened } = draw();
  await act(async () => all('PageToCome')[0].props.onReady());
  run(4);
  act(() => { button().props.onPress(); button().props.onPress(); });
  expect(onOpen).toHaveBeenCalledTimes(1);
  run(12);
  expect(mockHear).toHaveBeenCalledWith('open', 0);
  expect(onOpened).toHaveBeenCalledTimes(1);
  expect(onOpened).toHaveBeenCalledWith('page');
});

it('waits for the reading in the light, but not for long', () => {
  const { onOpened } = draw({ name: 'word' });
  run(4);
  act(() => button().props.onPress());
  run(6);
  expect(onOpened).not.toHaveBeenCalled();
  act(() => jest.advanceTimersByTime(1500));
  run(6);
  expect(onOpened).toHaveBeenCalledTimes(1);
});

it('reads as it is, and still opens, on a phone that can’t draw the scene', () => {
  mockDraws = false;
  const { onOpened } = draw();
  expect(all('PageToCome')).toHaveLength(0);
  expect(tree.now.root.findAll((node) => node.props.accessibilityRole === 'header' && node.props.children === 'The Middle Hour').length).toBeGreaterThan(0);
  act(() => button().props.onPress());
  run(12);
  expect(onOpened).toHaveBeenCalledTimes(1);
});

it('sets a title too long for the scene on a page that scrolls', () => {
  draw();
  measure(Array.from({ length: 14 }, (_, index) => `line ${index} of it`), true);
  expect(setting().words).toBeNull();
  expect(tree.now.root.findAll((node) => node.props.accessibilityRole === 'header' && node.props.children === 'The Middle Hour').length).toBeGreaterThan(0);
});

it('reads the title as it is when no picture can be taken of it', async () => {
  mockTaken = 'missed';
  draw();
  await act(async () => measure(['Mercy'], true));
  expect(setting().words).toBeNull();
  expect(tree.now.root.findAll((node) => node.props.accessibilityRole === 'header' && node.props.children === 'The Middle Hour').length).toBeGreaterThan(0);
});

it('says what it is to a screen reader, and opens from its action', () => {
  const { onOpen } = draw();
  const scene = tree.now.root.findAll((node) => node.props.testID === 'reveal-scene')[0].props;
  expect(scene).toMatchObject({ accessible: true, accessibilityLabel: 'New devotional ready' });
  act(() => scene.onAccessibilityAction({ nativeEvent: { actionName: 'activate' } }));
  expect(onOpen).toHaveBeenCalledTimes(1);
  expect(mockRunning).toBe(true);
});

it('sets down what the hand holds when the app is left, as well as when it closes', () => {
  const props = draw();
  expect(Touch.letGo).not.toHaveBeenCalled();
  mockActive = false;
  act(() => tree.now.update(<RevealOpening {...props} />));
  expect(Touch.letGo).toHaveBeenCalledTimes(1);
});

it.each([[true], [false]])('hums under a hand that holds the sun, and not once it is gone (still there: %s)', (stays) => {
  draw();
  run(6);
  mockLate = [];
  act(() => mockHand.onTouchesDown({ changedTouches: [{ id: 1, x: 201, y: 560 }] }, { activate: jest.fn() }));
  run(0.2);
  if (!stays) act(() => tree.now.unmount());
  act(() => mockLate!.forEach((say) => say()));
  expect(jest.mocked(Touch.hold).mock.calls.length > 0).toBe(stays);
});

it('stops humming when the hand lifts', () => {
  draw();
  run(6);
  const touch = { changedTouches: [{ id: 1, x: 201, y: 560 }], numberOfTouches: 0 };
  act(() => mockHand.onTouchesDown(touch, { activate: jest.fn() }));
  run(0.1);
  expect(Touch.letGo).not.toHaveBeenCalled();
  act(() => mockHand.onTouchesUp(touch, { end: jest.fn() }));
  run(0.1);
  expect(Touch.letGo).toHaveBeenCalledTimes(1);
});

it('tells the drawing of every change while a finger moves, and is silent once all is still', () => {
  draw({ still: true });
  run(6);
  mockChanged.mockClear();
  run(1);
  expect(mockChanged).not.toHaveBeenCalled();
  act(() => mockHand.onTouchesDown({ changedTouches: [{ id: 1, x: 201, y: 560 }] }, { activate: jest.fn() }));
  for (let step = 1; step <= 10; step += 1) {
    act(() => mockHand.onTouchesMove({ changedTouches: [{ id: 1, x: 201 + step * 8, y: 560 }] }, {}));
    run(1 / 60);
  }
  expect(mockChanged).toHaveBeenCalledTimes(10);
  // It is the scene's own state that says so.
  expect(mockChanged.mock.lastCall![0]).toBe(all('RevealScene')[0].props.state.value);
});
