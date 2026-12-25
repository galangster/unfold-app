import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { REVEALS, type Reveal } from '@/lib/reveal-variant';

jest.mock('react-native-reanimated', () => ({ Easing: new Proxy({}, { get: () => () => 0 }) }));
const { transformSync } = require('@babel/core');

type Touch = typeof import('../reveal-touch');
type Point = readonly [number, number];

type Worklet = ((...given: unknown[]) => unknown) & { __closure?: Record<string, unknown>; __initData?: { code: string } };
/** A worklet with only what a phone gives it. What it calls must be a worklet too. */
function alone(made: Worklet, known = new Map<Worklet, unknown>()): unknown {
  if (known.has(made)) return known.get(made);
  if (!made.__initData) throw new Error(`${made.name} is not a worklet`);
  const closure: Record<string, unknown> = {};
  const run = new Function(`return (${made.__initData.code});`)().bind({ __closure: closure });
  known.set(made, run);
  for (const [name, value] of Object.entries(made.__closure ?? {})) closure[name] = typeof value === 'function' ? alone(value as Worklet, known) : value;
  return run;
}

const file = join(__dirname, '../reveal-touch.ts');
const { code } = transformSync(readFileSync(file, 'utf8'), {
  filename: file, presets: ['babel-preset-expo'], babelrc: false, configFile: false, plugins: ['@babel/plugin-transform-modules-commonjs'], caller: { name: 'metro', platform: 'ios' },
});
const compiled = {} as Record<string, unknown>;
new Function('exports', 'require', 'global', code)(compiled, (name: string) => (name.startsWith('.') || name.startsWith('@/') ? jest.requireActual(name.replace('@/', '../../../')) : require(name)), globalThis);
const real = jest.requireActual('../reveal-touch') as Touch;
const touch = Object.fromEntries(Object.entries(compiled).filter(([, made]) => typeof made === 'function').map(([name, made]) => [
  name, name === 'layPieces' || name === 'beginReveal' ? made : alone(made as Worklet),
])) as unknown as Touch;

const PHONE = { width: 402, height: 874, middle: 201, left: 16, right: 386 };
const SMALL = { width: 375, height: 667, middle: 187.5, left: 16, right: 359 };
const DUO = { width: 900, height: 640, middle: 450, left: 16, right: 884 };
const NAMES = Object.keys(REVEALS) as Reveal[];

function begin(name: Reveal, stands: typeof PHONE = PHONE, still = false) {
  const place = { ...stands, pieces: touch.layPieces(stands, [[24, 140, 80, 180], [84, 140, 160, 180], [164, 140, 240, 180]]) };
  const s = touch.beginReveal(name, place, still);
  const heard: string[] = [];
  const all: object[] = [];
  let ready = true;
  let flows = !still;
  const wait = (seconds: number, each?: (share: number) => void) => {
    const steps = Math.round(seconds * 240);
    for (let step = 1; step <= steps; step += 1) {
      if (each && step % 4 === 0) each(step / steps);
      touch.stepReveal(s, place, 1 / 240, ready, flows);
      for (const answer of s.answers) {
        all.push(answer);
        if ('heard' in answer) heard.push(answer.heard);
        if ('arrived' in answer) heard.push('arrived');
      }
      s.answers = [];
    }
  };
  const drag = (ways: ((share: number) => Point)[], seconds: number) => {
    ways.forEach((way, id) => touch.pressReveal(s, place, id, ...way(0)));
    wait(seconds, (share) => ways.forEach((way, id) => touch.moveReveal(s, place, id, ...way(share))));
    ways.forEach((_, id) => touch.liftReveal(s, id, false));
  };
  wait(4);
  return { s, place, wait, drag, heard, all, hold: () => { ready = false; }, release: () => { ready = true; }, rest: () => { flows = false; } };
}

describe.each([['a phone', PHONE], ['a small phone', SMALL], ['an open iPhone Duo', DUO]] as const)('on %s', (_, page) => {
  const { middle, height } = page;
  const ways: [string, Reveal, ((share: number) => Point)[], number][] = [
    ['the sun lifted', 'first', [(k) => [middle, height * (0.7 - 0.29 * k)]], 1.2],
    ['the sun flicked', 'first', [(k) => [middle + 40 * k, height * (0.7 - 0.12 * k)]], 0.12],
    ['a thumb at rest on the water', 'still', [() => [middle, height * 0.6]], 3.6],
    ['a thumb that shakes a little', 'still', [(k) => [middle + 2 * Math.sin(k * 60), height * 0.6]], 5],
    ['the right leaf of the door', 'door', [(k) => [middle + 130 * k, height * 0.66]], 1],
    ['both leaves', 'door', [(k) => [middle - 10 - 90 * k, height * 0.6], (k) => [middle + 10 + 90 * k, height * 0.66]], 1],
    ['the lamp along its path', 'lamp', [(k) => [real.wayX({ ...page, pieces: [] }, real.lampY({ ...page, pieces: [] }, k)), real.lampY({ ...page, pieces: [] }, k)]], 2.5],
    ['the lamp straight up', 'lamp', [(k) => [middle, real.lampY({ ...page, pieces: [] }, k)]], 2.5],
    ['the page pulled one way', 'unfold', [(k) => [middle - 150 * k, height * 0.6]], 1.2],
    ['the page pulled with two hands', 'unfold', [(k) => [middle - 10 - 90 * k, height * 0.6], (k) => [middle + 10 + 90 * k, height * 0.66]], 1],
    ['a touch in the dark', 'word', [() => [middle, height * 0.6]], 0.1],
  ];
  it.each(ways)('%s opens the day', (_label, name, hands, seconds) => {
    const { s, wait, drag, heard } = begin(name, page);
    drag(hands, seconds);
    wait(8);
    expect(s.phase).toBe('read');
    expect(heard.filter((one) => one === 'open')).toHaveLength(1);
    expect(heard.filter((one) => one === 'arrived')).toHaveLength(1);
  });
});

it.each([
  ['first', (k: number): Point => [201, 612 - 70 * k], 1.2],
  ['still', (): Point => [201, 524], 1],
  ['door', (k: number): Point => [201 + 40 * k, 577], 1],
  ['unfold', (k: number): Point => [201 + 20 * k, 524], 1],
] as const)('goes back by itself when %s is let go too soon', (name, way, seconds) => {
  const { s, wait, drag } = begin(name);
  drag([way], seconds);
  wait(5);
  expect(s.phase).toBe('wait');
  expect(s.g).toBeLessThan(0.09);
});

it('leaves the lamp where it was set down, and finds the words it has passed', () => {
  const { s, place, wait, drag, all } = begin('lamp');
  drag([(k) => [real.wayX(place, real.lampY(place, 0.55 * k)), real.lampY(place, 0.55 * k)]], 2);
  wait(5);
  expect(s.phase).toBe('wait');
  expect(s.g).toBeCloseTo(0.55, 1);
  expect(s.seen).toEqual([true, true, false, false]);
  expect(all.filter((answer) => 'heard' in answer && answer.heard === 'step')).toEqual([{ heard: 'step', at: 1 }, { heard: 'step', at: 2 }]);
});

it('answers a knock, and opens at the third', () => {
  const { s, wait, drag, heard } = begin('door');
  // It has knocked from the other side first.
  expect(heard.filter((one) => one === 'knock')).toHaveLength(3);
  for (let knock = 0; knock < 3; knock += 1) {
    expect(s.phase).toBe('wait');
    drag([() => [201, 524]], 0.1);
    wait(0.3);
  }
  wait(10);
  expect(s.phase).toBe('read');
});

it.each(NAMES)('opens %s from the button too, with and without motion', (name) => {
  for (const still of [false, true]) {
    const { s, wait, heard } = begin(name, PHONE, still);
    touch.openReveal(s);
    wait(12);
    expect([still, s.phase]).toEqual([still, 'read']);
    expect(heard).toContain('open');
  }
});

it.each(NAMES)('keeps the light of %s until the reading is here', (name) => {
  const { s, wait, hold, release } = begin(name);
  hold();
  touch.openReveal(s);
  wait(12);
  expect(s.phase).toBe('open');
  expect(s.open).toBe(0);
  release();
  wait(8);
  expect(s.phase).toBe('read');
});

it.each(NAMES.flatMap((name) => [[name, 'the button'], [name, 'a touch']] as const))('holds %s still where nothing may move, and fades the reading up in its place at %s', (name, by) => {
  const { s, place, wait } = begin(name, PHONE, true);
  const stands = () => JSON.stringify([s.g, s.pair, s.lean, s.from, s.finger, s.open, s.beat, s.drops, touch.risen(s)]);
  const before = stands();
  if (by === 'the button') touch.openReveal(s);
  else {
    touch.pressReveal(s, place, 1, 120, 300);
    touch.moveReveal(s, place, 1, 200, 200);
    touch.liftReveal(s, 1, false);
  }
  expect(s.phase).toBe('open');
  let last = 0;
  for (let step = 0; step < 100 && s.phase !== 'read'; step += 1) {
    wait(0.02);
    expect(stands()).toBe(before);
    expect(touch.faded(s)).toBeGreaterThanOrEqual(last);
    last = touch.faded(s);
  }
  expect([s.phase, last]).toEqual(['read', 1]);
});

it.each(NAMES)('brings up the end of %s in place at a tap, and never plays it faster', (name) => {
  const opening = (tap: boolean) => {
    const { s, place, wait } = begin(name);
    touch.openReveal(s);
    while (s.phase === 'wait') wait(0.05);
    wait(0.7);
    if (tap) touch.pressReveal(s, place, 1, 200, 500);
    wait(0.3);
    const then = { open: s.open, g: s.g };
    let more = 0;
    for (; s.phase !== 'read' && more < 20; more += 0.1) wait(0.1);
    return { then, more };
  };
  const [tapped, left] = [opening(true), opening(false)];
  expect(tapped.then).toEqual(left.then);
  expect(tapped.more).toBeLessThan(0.45);
  expect(left.more).toBeGreaterThan(1);
});

it.each(NAMES)('goes on opening %s when a hand brushes it after the button', (name) => {
  const { s, wait, drag } = begin(name);
  touch.openReveal(s);
  wait(0.4);
  drag([() => [201, 524]], 0.1);
  wait(12);
  expect(s.phase).toBe('read');
});

it.each(NAMES)('goes on opening %s when a hand already lies on it', (name) => {
  const { s, place, wait } = begin(name);
  touch.pressReveal(s, place, 1, 201, 612);
  touch.openReveal(s);
  wait(10, (share) => touch.moveReveal(s, place, 1, 201 + 3 * Math.sin(share * 90), 612));
  expect(s.phase).toBe('read');
});

it('takes a second finger or a double tap as part of the touch that opens it', () => {
  const { s, place, wait } = begin('word');
  touch.pressReveal(s, place, 1, 200, 500);
  touch.pressReveal(s, place, 2, 240, 500);
  wait(0.3);
  touch.pressReveal(s, place, 1, 200, 500);
  wait(2);
  expect([s.phase, touch.faded(s)]).toEqual(['open', 0]);
});

it('knocks once more on a door left alone, and then waits quietly', () => {
  const { wait, all } = begin('door');
  wait(120);
  expect(all.filter((answer) => 'felt' in answer && answer.felt === 'knock')).toHaveLength(6);
});

it.each(NAMES)('comes to rest at %s once it may not flow, also when it was left on its way', (name) => {
  const { s, place, wait, drag, rest } = begin(name);
  if (name === 'lamp') drag([(k) => [real.wayX(place, real.lampY(place, 0.55 * k)), real.lampY(place, 0.55 * k)]], 2);
  rest();
  wait(20);
  let drawn = 0;
  for (let frame = 0; frame < 300; frame += 1) {
    wait(1 / 60);
    if (!touch.isResting(s)) drawn += 1;
  }
  expect(drawn).toBe(0);
});

it('lays the words of the title inside the page', () => {
  for (const piece of touch.layPieces(SMALL, [[24, 140, 340, 180], [24, 180, 300, 220]])) {
    expect(piece.box[0] + piece.off[0]).toBeGreaterThanOrEqual(SMALL.left);
    expect(piece.box[2] + piece.off[0]).toBeLessThanOrEqual(SMALL.right);
  }
});

it.each(NAMES)('%s: a hand feels the weight of the sun and the doors, and always sets it down', (name) => {
  const { s, all, wait, place } = begin(name);
  const held = () => all.flatMap((answer) => ('held' in answer ? [answer.held as boolean] : []));
  wait(3);
  expect(held()).not.toContain(true);
  touch.pressReveal(s, place, 0, 201, 600);
  wait(0.1);
  expect(held().includes(true)).toBe(name === 'first' || name === 'door');
  touch.liftReveal(s, 0, true);
  wait(0.1);
  expect(held().pop() ?? false).toBe(false);
});
