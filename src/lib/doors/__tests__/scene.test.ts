jest.mock('react-native-reanimated', () => ({ Easing: new Proxy({}, { get: () => () => (t: number) => t }) }));

/* eslint-disable import/first -- imports must run after the module mock is registered. */
import { Flow, TowerMove } from '@/constants/light';
import { landFor, pathPage } from '@/lib/path-land';
import { DOORS } from '../catalog';
import { TowerScene } from '../scene';
/* eslint-enable import/first */

const page = pathPage(402, 874, 218);
const room = { page, middle: 201, top: 164, bottom: 574 };
const turned = jest.fn();
const through = jest.fn();
const build = (still = false, count = 5, first = 0) => new TowerScene(DOORS.slice(0, count).map((door) => ({ place: door.place, land: landFor(door) })), room, { turned, through }, still, first);
const pass = (scene: TowerScene, ms: number) => { for (let gone = 0; gone < ms; gone += Flow.frame) scene.step(Flow.frame, false); };
/** What takes longest to come, and a little over. */
const ARRIVES = TowerMove.waits + TowerMove.comes + TowerMove.nears + TowerMove.says;
const near = (still = false, count = 5) => {
  const scene = build(still, count);
  scene.approach('near');
  pass(scene, ARRIVES);
  return scene;
};
/** The door in front is drawn last. */
const opened = (scene: TowerScene) => scene.frame().doors.slice(-1)[0].open;
beforeEach(() => jest.clearAllMocks());

it('comes near from Today, and then rests', () => {
  const scene = build();
  scene.approach('far');
  expect(scene.said).toBe(0);
  const far = scene.frame().unit;
  pass(scene, ARRIVES);
  expect(scene.frame().unit).toBeGreaterThan(far * 2);
  expect(scene.said).toBeCloseTo(1);
  expect(scene.rests).toBe(true);
});

it('shows one door while it stands, and two sides at most while it turns', () => {
  const scene = near();
  const facing = () => scene.frame().doors.filter(({ turn }) => Math.abs(turn) < Math.PI / 4);
  expect(facing()).toHaveLength(1);
  scene.take();
  for (let i = 0; i < 100; i++) { scene.drag(-1); scene.step(Flow.frame, false); expect(scene.frame().doors.length).toBeLessThanOrEqual(3); expect(facing().length).toBeLessThanOrEqual(1); }
});

it('goes on to the side a finger pulled it to, and says so once', () => {
  const scene = near();
  scene.take();
  for (let i = 0; i < 20; i++) { scene.drag(-4); scene.step(Flow.frame, false); }
  expect(scene.said).toBeLessThan(0.5);
  scene.letGo(-80);
  pass(scene, 3000);
  expect(scene.index).toBe(1);
  expect(turned.mock.calls).toEqual([[1]]);
  expect(scene.said).toBeCloseTo(1);
  expect(scene.rests).toBe(true);
});

it('goes back after a pull that was hardly one', () => {
  const scene = near();
  scene.take();
  scene.drag(-20);
  pass(scene, 400);
  scene.letGo(-20);
  pass(scene, 2000);
  expect(scene.index).toBe(0);
  expect(turned).not.toHaveBeenCalled();
});

it.each([1, 2, 3, 20])('goes all the way round %i doors in either direction', (count) => {
  const scene = near(false, count);
  const seen: number[] = [];
  for (let i = 0; i < count; i++) { scene.turn(-1); pass(scene, 2500); seen.push(scene.index); }
  expect(new Set(seen).size).toBe(count);
  expect(scene.index).toBe(0);
});

it('opens, shuts again, and turns only while it is shut', () => {
  const scene = near();
  scene.walk();
  expect(scene.stage).toBe('doors');
  scene.open();
  pass(scene, TowerMove.opens + 100);
  expect(opened(scene)).toBeCloseTo(1);
  scene.turn(1);
  pass(scene, 1000);
  expect(scene.index).toBe(0);
  scene.shut();
  pass(scene, TowerMove.shuts + 100);
  expect(opened(scene)).toBeLessThan(0.1);
  expect(scene.stage).toBe('doors');
});

it('opens the door that is on its way to the front, and only that one', () => {
  const scene = near();
  scene.turn(1);
  pass(scene, 50);
  expect(scene.open()).toBe(1);
  expect(scene.index).toBe(1);
  pass(scene, 200);
  const shares = () => Object.fromEntries(scene.frame().doors.map(({ place, open }) => [place, open]));
  expect(shares().ark).toBeLessThan(0.1);
  pass(scene, TowerMove.opens);
  expect(shares()[DOORS[1].place]).toBeCloseTo(1);
  expect(turned).not.toHaveBeenCalled();
});

it('shuts it again on the way without telling of the side it leaves', () => {
  const scene = near();
  scene.turn(1);
  pass(scene, 50);
  scene.open();
  scene.shut();
  pass(scene, 3000);
  expect(turned).not.toHaveBeenCalled();
  expect(scene.index).toBe(1);
  scene.turn(1);
  pass(scene, 2000);
  expect(turned.mock.calls).toEqual([[2]]);
});

it('keeps what was asked for in the dark when Reduce Motion is switched off just then', () => {
  const scene = near(true);
  scene.open();
  scene.setStill(false);
  scene.shut();
  pass(scene, 3000);
  expect(scene.rests).toBe(true);
  expect(opened(scene)).toBeLessThan(0.1);
  scene.open();
  pass(scene, TowerMove.opens);
  expect(scene.passable).toBe(true);
});

it('stays before the door that was opened while a finger still held the tower', () => {
  const scene = near();
  scene.take();
  scene.drag(-80);
  scene.step(Flow.frame, false);
  expect(scene.open()).toBe(0);
  scene.letGo(-80);
  pass(scene, 2000);
  expect(scene.at).toBe(0);
});

it('doesn’t lead through on the second of two quick taps, and never jumps on the way', () => {
  const scene = build();
  scene.approach('far');
  pass(scene, 900);
  scene.open();
  scene.walk();
  expect(scene.stage).toBe('open');
  while (!scene.passable) pass(scene, Flow.frame);
  scene.walk();
  let { z } = scene.frame().lens;
  for (let gone = 0; gone < TowerMove.walks; gone += Flow.frame) {
    pass(scene, Flow.frame);
    const next = scene.frame().lens.z;
    expect(next).toBeLessThanOrEqual(z + 1e-6);
    expect(z - next).toBeLessThan(0.4);
    z = next;
  }
});

it('takes two quick turns and an opening in one dark moment under Reduce Motion', () => {
  const scene = near(true);
  scene.turn(1);
  pass(scene, 100);
  scene.turn(1);
  pass(scene, 50);
  expect(scene.open()).toBe(2);
  pass(scene, TowerMove.unseen * 2 + 100);
  expect(scene.at).toBe(2);
  expect(opened(scene)).toBeCloseTo(1);
  expect(scene.frame().come).toBeCloseTo(1);
  expect(scene.rests).toBe(true);
});

it('stands still at once when Reduce Motion is switched on while it turns', () => {
  const scene = near();
  scene.turn(1);
  pass(scene, 100);
  scene.setStill(true);
  expect(scene.at).toBe(1);
  pass(scene, 100);
  expect(turned.mock.calls).toEqual([[1]]);
});

it('leads through into the land that the questions go on in', () => {
  const scene = near();
  scene.open();
  pass(scene, TowerMove.opens);
  scene.walk();
  pass(scene, TowerMove.walks - 100);
  expect(through).not.toHaveBeenCalled();
  pass(scene, 200);
  expect(through).toHaveBeenCalledTimes(1);
  // What is handed over is what was last drawn, and by then it is nearly that land's own.
  const { land } = scene.frame();
  expect(scene.leave().at).toMatchObject(land!);
  expect(Math.abs(land!.dawn - landFor(DOORS[0]).dawn)).toBeLessThan(0.06);
});

it('turns, opens and leads through in the dark under Reduce Motion, and nothing travels', () => {
  const scene = near(true);
  const stands = () => { const { lens, doors } = scene.frame(); return JSON.stringify([lens, doors[doors.length - 1]?.turn]); };
  const before = stands();
  scene.turn(1);
  let lowest = 1;
  for (let i = 0; i < 80; i++) {
    scene.step(Flow.frame, true);
    const { come, doors } = scene.frame();
    lowest = Math.min(lowest, come);
    if (doors.length) expect(stands()).toBe(before);
  }
  expect(lowest).toBeLessThan(0.02);
  expect(scene.index).toBe(1);
  scene.open();
  pass(scene, 1500);
  expect(opened(scene)).toBeCloseTo(1);
  scene.walk();
  pass(scene, TowerMove.unseen + 50);
  expect(through).toHaveBeenCalledTimes(1);
});

it('keeps the tower between the words on every size of page', () => {
  for (const [width, height] of [[375, 667], [402, 874], [951, 669], [834, 1210], [1210, 834]]) {
    const at = pathPage(width, height, height / 4);
    const scene = new TowerScene([{ place: 'ark', land: landFor({}) }], { page: at, middle: width / 2, top: 120, bottom: height - 260 }, { turned, through });
    // The eye is 1.42 units over its foot.
    expect(at.horizon + 1.42 * scene.unit).toBeLessThanOrEqual(height - 259);
    expect(at.horizon - scene.unit * 3).toBeGreaterThan(60);
  }
});
