import renderer, { act } from 'react-test-renderer';
import { SHEET_CLEARANCE, SHEET_DISMISS_MS, SHEET_GONE_AFTER_MS, SHEET_LATEST_START_MS, SHEET_WAITING, sheetLeave } from '../sheet-motion';
import { useSheetMotion } from '../useSheetMotion';

const mockMoves: { to: number; duration: number; easing: number[] }[] = [];
jest.mock('react-native-gesture-handler', () => ({ Gesture: {} }));
jest.mock('react-native-reanimated', () => ({
  Easing: { bezier: (...points: number[]) => points, out: () => [], inOut: () => [] },
  runOnJS: (fn: unknown) => fn,
  useAnimatedStyle: (fn: () => object) => fn(),
  useSharedValue: (value: number) => jest.requireActual('react').useRef({ value }).current,
  withSpring: (to: number) => to,
  withTiming: (to: number, move: { duration: number; easing: number[] }) => { mockMoves.push({ to, ...move }); return to; },
}));

type Motion = ReturnType<typeof useSheetMotion>;
let motion!: Motion;
function Probe(props: Parameters<typeof useSheetMotion>[0]) {
  motion = useSheetMotion(props);
  return null;
}
const sheet = (visible: boolean, more: { reducedMotion?: boolean; enterFrom?: 0 } = {}) => <Probe visible={visible} reducedMotion={false} {...more} />;
const open = (more?: Parameters<typeof sheet>[1]) => {
  let tree!: renderer.ReactTestRenderer;
  act(() => { tree = renderer.create(sheet(true, more)); });
  return tree;
};
const laidOut = (height: number) => act(() => motion.onSheetLayout({ nativeEvent: { layout: { height } } } as never));
const shown = () => act(() => motion.onShow());
const wait = (ms: number) => act(() => { jest.advanceTimersByTime(ms); });

beforeEach(() => { jest.useFakeTimers(); mockMoves.length = 0; });
afterEach(() => jest.useRealTimers());

describe('a sheet coming up', () => {
  it.each([['height', 'screen'], ['screen', 'height']])('waits out of sight for its %s, then for the %s', (first) => {
    open();
    const steps = [() => laidOut(620), shown];
    if (first === 'screen') steps.reverse();
    steps[0]();
    expect(motion.translateY.value).toBe(SHEET_WAITING);
    expect(mockMoves).toHaveLength(0);
    steps[1]();
    expect(mockMoves).toHaveLength(1);
    expect(motion.translateY.value).toBe(0);
    expect(motion.scrimStyle).toBeDefined();
  });

  it('goes once, whatever is laid out after', () => {
    open();
    laidOut(620);
    shown();
    laidOut(700);
    shown();
    wait(SHEET_LATEST_START_MS * 2);
    expect(mockMoves).toHaveLength(1);
  });

  it('comes up though nobody says that it is on screen', () => {
    open();
    laidOut(620);
    wait(SHEET_LATEST_START_MS);
    expect(motion.translateY.value).toBe(0);
  });

  it('starts over each time it opens', () => {
    const tree = open();
    laidOut(620);
    shown();
    act(() => tree.update(sheet(false)));
    act(() => tree.update(sheet(true)));
    expect(motion.translateY.value).toBe(SHEET_WAITING);
    // The screen has not said so yet for this opening.
    laidOut(300);
    expect(mockMoves).toHaveLength(1);
    shown();
    expect(mockMoves).toHaveLength(2);
  });

  it('comes from below its own height when it opens again on the same surface, which reports no layout', () => {
    const tree = open();
    laidOut(620);
    shown();
    act(() => tree.update(sheet(false)));
    act(() => tree.update(sheet(true)));
    shown();
    expect(mockMoves).toHaveLength(2);
    act(() => motion.slideOut(jest.fn()));
    expect(mockMoves.at(-1)!.to).toBe(620 + SHEET_CLEARANCE);
  });

  it('does not take the last opening’s late word for its own', () => {
    const tree = open();
    act(() => motion.slideOut(jest.fn()));
    act(() => tree.update(sheet(false)));
    shown();
    act(() => tree.update(sheet(true)));
    laidOut(620);
    expect(mockMoves).toHaveLength(0);
    shown();
    expect(mockMoves).toHaveLength(1);
  });

  it('is simply there under reduced motion, or when it plays its own entrance', () => {
    open({ enterFrom: 0 });
    expect(motion.translateY.value).toBe(0);
    open({ reducedMotion: true });
    laidOut(620);
    shown();
    expect(motion.translateY.value).toBe(0);
    expect(mockMoves).toHaveLength(0);
  });
});

describe('a sheet going away', () => {
  it('slides its own height and is told gone after its last frame, once', () => {
    open();
    laidOut(620);
    shown();
    const gone = jest.fn();
    act(() => { motion.slideOut(gone); motion.slideOut(gone); });
    expect(mockMoves.slice(1)).toEqual([expect.objectContaining({ to: 620 + SHEET_CLEARANCE, duration: SHEET_DISMISS_MS })]);
    wait(SHEET_DISMISS_MS);
    expect(gone).not.toHaveBeenCalled();
    wait(SHEET_GONE_AFTER_MS);
    expect(gone).toHaveBeenCalledTimes(1);
  });

  it('goes at once if it was closed before it came up', () => {
    open();
    const gone = jest.fn();
    act(() => { motion.slideOut(gone); motion.slideOut(gone); });
    expect(gone).toHaveBeenCalledTimes(1);
    shown();
    laidOut(620);
    expect(mockMoves).toHaveLength(0);
  });

  it('never closes the opening after it', () => {
    const tree = open();
    laidOut(620);
    shown();
    const gone = jest.fn();
    act(() => motion.slideOut(gone));
    act(() => tree.update(sheet(false)));
    act(() => tree.update(sheet(true)));
    wait(SHEET_DISMISS_MS * 2);
    expect(gone).not.toHaveBeenCalled();
    act(() => motion.slideOut(gone));
    wait(SHEET_DISMISS_MS * 2);
    expect(gone).toHaveBeenCalledTimes(1);
  });

  it('leaves at the speed of the drag that closed it', () => {
    open();
    laidOut(620);
    shown();
    motion.thrown.value = 3200;
    act(() => motion.slideOut(jest.fn()));
    const [x, y] = mockMoves.at(-1)!.easing;
    expect(y / x).toBeGreaterThan(1);
    expect(motion.thrown.value).toBe(0);
  });

  it('sets off gently after a tap, at the finger’s speed after a flick, and takes less time from partway', () => {
    const start = (move: ReturnType<typeof sheetLeave>) => {
      const [x, y] = move.easing as unknown as number[];
      return y / x;
    };
    expect(start(sheetLeave(0, 640))).toBeCloseTo(0.5);
    // 3,200 points a second over 640 points in 250 ms is 1.25 times the average.
    expect(start(sheetLeave(0, 640, 3200))).toBeCloseTo(1.25);
    expect(start(sheetLeave(0, 640, 20000))).toBeCloseTo(2.6);
    expect(sheetLeave(320, 640).duration).toBeLessThan(sheetLeave(0, 640).duration);
  });
});
