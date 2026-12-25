import renderer, { act } from 'react-test-renderer';
import { BREATH_HALF_MS, BREATH_STILL } from '@/lib/meaningful-motion';

let mockFrame: (info: { timeSincePreviousFrame: number | null }) => void;
let mockRuns = false;
/** Holds what the drawing side has to say, for as long as it is a list. */
let mockLate: (() => void)[] | null = null;
jest.mock('react-native-reanimated', () => {
  const { useRef } = jest.requireActual('react');
  const curve = () => (t: number) => t;
  // As the library has it, for the curve a breath takes.
  const inOut = (one: (t: number) => number) => (t: number) => (t < 0.5 ? one(t * 2) / 2 : 1 - one((1 - t) * 2) / 2);
  const flow = { setActive: (on: boolean) => { mockRuns = on; } };
  return {
    __esModule: true,
    default: {},
    Easing: { bezier: curve, inOut, out: curve, in: curve, ease: (t: number) => t * t, quad: curve(), linear: curve(), cubic: curve() },
    runOnJS: (fn: (...said: unknown[]) => void) => (...said: unknown[]) => { if (mockLate) mockLate.push(() => fn(...said)); else fn(...said); },
    useFrameCallback: (step: typeof mockFrame) => { mockFrame = step; return flow; },
    useDerivedValue: (make: () => unknown) => ({ get value() { return make(); } }),
    useSharedValue: (start: unknown) => useRef({ value: start }).current,
  };
});
const { atRest, breathAt, breathInAt, stepBreath, useBreath, wordsAt } = jest.requireActual('../useBreath') as typeof import('../useBreath');

const FRAME = 1000 / 60;
let now: ReturnType<typeof useBreath>;
const turned = jest.fn();
function Ring({ active, still = false }: { active: boolean; still?: boolean }) {
  now = useBreath(active, still, turned);
  return null;
}
let tree: renderer.ReactTestRenderer | null = null;
const show = (active: boolean, still = false) => act(() => {
  if (tree) tree.update(<Ring active={active} still={still} />);
  else tree = renderer.create(<Ring active={active} still={still} />);
});
/** Lets this long go by, a frame at a time, and says how open the ring was at each. */
const go = (ms: number, frame = FRAME) => Array.from({ length: Math.round(ms / frame) }, () => {
  if (mockRuns) mockFrame({ timeSincePreviousFrame: frame });
  return now.breath.value;
});
const leap = (open: number[]) => Math.max(...open.slice(1).map((one, i) => Math.abs(one - open[i])));
beforeEach(() => { turned.mockClear(); mockRuns = false; mockLate = null; });
afterEach(() => { act(() => tree?.unmount()); tree = null; });

it('fills over one half and empties over the next', () => {
  expect([0, 0.5, 1, 1.5, 2, 3].map((halves) => breathAt(halves).full)).toEqual([0, 0.5, 1, 0.5, 0, 1]);
  expect([0, 0.99, 1, 1.99, 2].map((halves) => breathAt(halves).cue)).toEqual(['in', 'in', 'out', 'out', 'in']);
  for (const open of [0, 0.02, 0.3, 0.5, 0.8, 1]) expect(breathAt(breathInAt(open)).full).toBeCloseTo(open, 3);
});

it('changes the words while they are out of sight', () => {
  expect(wordsAt(0)).toBe(1);
  for (const turn of [1, 2, 3, 4]) {
    expect(wordsAt(turn)).toBe(0);
    expect(wordsAt(turn + 0.5)).toBe(1);
    expect(wordsAt(turn + 0.02)).toBeLessThan(0.1);
    expect(wordsAt(turn - 0.02)).toBeLessThan(0.1);
  }
});

it('breathes without a jump for as long as someone follows, and says each turn', () => {
  show(true);
  const open = go(BREATH_HALF_MS * 6.5);
  expect(leap([0, ...open])).toBeLessThan(0.01);
  expect(Math.max(...open)).toBeGreaterThan(0.999);
  expect(turned.mock.calls).toEqual([['in'], ['out'], ['in'], ['out'], ['in'], ['out'], ['in']]);
  go(20 * 60 * 1000, 50);
  expect(mockRuns).toBe(true);
});

it.each([0.1, 0.5, 0.95, 1.05, 1.5, 1.98, 2.02])('only closes once it is let go, %s halves in, and then rests', (halves) => {
  show(true);
  const last = go(BREATH_HALF_MS * halves).at(-1)!;
  show(false);
  const open = [last, ...go(2000)];
  open.slice(1).forEach((one, i) => expect(one).toBeLessThanOrEqual(open[i]));
  expect(leap(open)).toBeLessThan(0.03);
  expect(now.breath.value).toBe(0);
  expect(now.on.value).toBe(0);
  expect(mockRuns).toBe(false);
});

it.each([0.5, 0.95, 1.4, 1.9])('goes on into a breath in when it is taken up again at once, %s halves in, with no jump then or later', (halves) => {
  show(true);
  go(BREATH_HALF_MS * halves);
  show(false);
  const before = go(500).at(-1)!;
  turned.mockClear();
  show(true);
  const open = go(BREATH_HALF_MS * 5);
  expect(leap([before, ...open])).toBeLessThan(0.02);
  expect(open[30]).toBeGreaterThan(before);
  expect(turned.mock.calls[0]).toEqual(['in']);
});

it('winds the strands no faster than they are meant to go', () => {
  let was = atRest(false);
  for (let i = 0; i < 400; i++) {
    const next = stepBreath(was, FRAME, i < 200, false);
    expect(next.wound - was.wound).toBeLessThanOrEqual(FRAME + 1e-9);
    expect(next.wound).toBeGreaterThanOrEqual(was.wound);
    was = next;
  }
});

it('is worked out sixty times a second on a screen that is drawn twice as often', () => {
  show(true);
  const open = go(2000, FRAME / 2);
  expect(new Set(open).size).toBeLessThanOrEqual(121);
  expect(new Set(open).size).toBeGreaterThan(110);
});

it('stands still and is only lit under Reduce Motion, and moves once that is switched off', () => {
  show(true, true);
  expect(new Set(go(3000))).toEqual(new Set([BREATH_STILL]));
  expect(now.on.value).toBe(1);
  expect(now.words.value).toBe(1);
  expect(turned).not.toHaveBeenCalled();
  expect(mockRuns).toBe(false);
  show(true, false);
  expect(leap([BREATH_STILL, ...go(BREATH_HALF_MS * 2)])).toBeLessThan(0.01);
  expect(turned).toHaveBeenCalledWith('in');
});

it.each([[true, true], [false, true], [false, false]])('goes on when it is tapped while word that it rests is on its way (following %s, still %s)', (active, still) => {
  show(!active, still);
  go(2000);
  mockLate = [];
  show(active, still);
  go(2000);
  expect(mockLate.length).toBeGreaterThan(0);
  const late = mockLate;
  mockLate = null;
  show(!active, still);
  late.forEach((say) => say());
  expect(mockRuns).toBe(true);
  go(2000);
  expect(now.on.value).toBe(active ? 0 : 1);
});

it.each([[true, true], [false, true], [false, false]])('goes on when it is tapped twice while that word is on its way (following %s, still %s)', (active, still) => {
  show(!active, still);
  go(2000);
  mockLate = [];
  show(active, still);
  go(2000);
  expect(mockLate.length).toBeGreaterThan(0);
  const late = mockLate;
  mockLate = null;
  show(!active, still);
  go(300);
  show(active, still);
  late.forEach((say) => say());
  expect(mockRuns).toBe(true);
  go(2000);
  expect(now.on.value).toBe(active ? 1 : 0);
  expect(mockRuns).toBe(false);
});

it('says nothing of a turn that was on its way when someone rested or left', () => {
  show(true);
  go(BREATH_HALF_MS - 200);
  turned.mockClear();
  mockLate = [];
  go(400);
  expect(mockLate.length).toBeGreaterThan(0);
  const [late] = mockLate;
  show(false);
  late();
  expect(turned).not.toHaveBeenCalled();
  show(true);
  late();
  expect(turned).toHaveBeenCalledTimes(1);
  act(() => tree?.unmount());
  tree = null;
  late();
  expect(turned).toHaveBeenCalledTimes(1);
});
