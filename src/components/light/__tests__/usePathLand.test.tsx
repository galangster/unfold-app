import renderer, { act } from 'react-test-renderer';

type Step = (info: { timeSincePreviousFrame: number | null }) => void;
let mockFrame: Step;
let mockRuns = false;
jest.mock('react-native-reanimated', () => {
  const { useRef } = jest.requireActual('react');
  const curve = () => (t: number) => t;
  const flow = { setActive: (on: boolean) => { mockRuns = on; } };
  return {
    __esModule: true,
    default: {},
    Easing: { bezier: curve, inOut: curve, out: curve, in: curve, ease: (t: number) => t, quad: curve(), linear: curve(), cubic: curve() },
    runOnJS: (fn: unknown) => fn,
    runOnUI: (fn: unknown) => fn,
    useFrameCallback: (step: Step) => { mockFrame = step; return flow; },
    useDerivedValue: (make: () => unknown) => ({ get value() { return make(); } }),
    useSharedValue: (start: unknown) => useRef({ value: start }).current,
  };
});
let mockStill = false;
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ reducedMotion: mockStill }) }));
let mockSeen = true;
jest.mock('../useLightSeen', () => ({ useLightSeen: () => mockSeen }));
jest.mock('../LightField', () => ({ channels: () => [1, 1, 1] }));

/* eslint-disable import/first -- imports must run after the module mocks are registered. */
import { Flow } from '@/constants/light';
import { goalsFor, landFor, lampStart, pathPage, restingAt, type PathStage } from '@/lib/path-land';
import { leavePath, takePath } from '@/lib/path-handover';
/* eslint-enable import/first */
const { giveLasts, usePathLand } = jest.requireActual('../usePathLand') as typeof import('../usePathLand');

const page = pathPage(402, 874, 218);
const lamp = lampStart(page, 162);
const asks = (stage: PathStage, days = 7, theme: 'rest' | 'courage' = 'rest') => goalsFor({ stage, land: landFor({ theme }), days, lamp });
let scene: ReturnType<typeof usePathLand>;
function Land(props: { goals: ReturnType<typeof asks>; days: number; walks?: boolean }) {
  scene = usePathLand({ page, ...props });
  return null;
}
let tree: renderer.ReactTestRenderer | null = null;
const show = (stage: PathStage, days = 7, theme?: 'rest' | 'courage') => {
  const land = <Land goals={asks(stage, days, theme)} days={days} walks={stage === 'wait'} />;
  act(() => { if (tree) tree.update(land); else tree = renderer.create(land); });
};
/** Lets this long go by for as long as the clock runs, and says how long it ran. */
const pass = (ms: number) => {
  let ran = 0;
  for (let gone = 0; gone < ms && mockRuns; gone += Flow.frame) {
    act(() => mockFrame({ timeSincePreviousFrame: Flow.frame }));
    ran += Flow.frame;
  }
  return ran;
};
const at = () => scene.now.value.at;
beforeEach(() => { mockRuns = false; mockStill = false; mockSeen = true; });
afterEach(() => { act(() => tree?.unmount()); tree = null; expect(mockRuns).toBe(false); });

it('comes to rest behind someone who is writing, and goes on when they do', () => {
  show('tell');
  expect(pass(30000)).toBeLessThan(15000);
  expect(at().day).toBe(-1);
  show('far', 14);
  pass(10000);
  expect(at().day).toBeCloseTo(14, 1);
  expect(mockRuns).toBe(true);
});

it('comes to rest on a page left open', () => {
  show('word');
  expect(pass(Flow.lasts * 2)).toBeLessThan(Flow.lasts + 15000);
});

it.each([['Reduce Motion', true, true], ['Low Power Mode', false, false]])('can still be carried with %s, and lands on the day that was chosen', (_, still, seen) => {
  mockStill = still;
  mockSeen = seen;
  show('far', 3);
  pass(20000);
  expect(mockRuns).toBe(false);
  act(() => scene.carry({ day: 5.4 }));
  pass(2000);
  expect(at().day).toBeCloseTo(5.4, 1);
  // It is still in the hand.
  expect(mockRuns).toBe(true);
  show('far', 7);
  act(() => scene.letGo());
  pass(20000);
  expect(at().day).toBe(7);
  expect(mockRuns).toBe(false);
});

it('stays in the hand that carries it when that hand makes a choice', () => {
  show('word');
  pass(1000);
  act(() => scene.carry({ x: 100, y: 600 }));
  show('word', 7, 'courage');
  pass(3000);
  expect(at()).toMatchObject({ x: expect.closeTo(100, 0), y: expect.closeTo(600, 0) });
});

it('takes in what was written, a spark for each word up to twelve', () => {
  show('tell');
  act(() => scene.give(Array.from({ length: 30 }, (_, index) => ({ x: index, y: 200 }))));
  pass(700);
  expect(scene.uniforms.value.u_gives).toBe(1);
  expect((scene.uniforms.value.u_give as number[])).toHaveLength(48);
  pass(giveLasts(30) + 200);
  expect(scene.uniforms.value.u_gives).toBe(0);
});

it('goes on from the screen before as it stood, unless that was long ago', () => {
  jest.useFakeTimers();
  const left = restingAt(asks('far', 14), 1234);
  leavePath(left);
  show('wait', 14);
  expect(scene.now.value.clock).toBe(1234);
  leavePath(left);
  jest.advanceTimersByTime(4001);
  expect(takePath()).toBeNull();
  leavePath(left);
  expect(takePath()).toBe(left);
  expect(takePath()).toBeNull();
  jest.useRealTimers();
});
