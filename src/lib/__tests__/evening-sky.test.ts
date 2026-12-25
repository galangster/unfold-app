import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Kept } from '@/constants/light';
import type { EveningAnswer, EveningPage, EveningState } from '@/lib/evening-sky';

jest.mock('react-native-reanimated', () => ({ Easing: new Proxy({}, { get: () => () => (t: number) => t }) }));
const { transformSync } = require('@babel/core');

type Sky = typeof import('@/lib/evening-sky');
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
const file = join(__dirname, '../evening-sky.ts');
const { code } = transformSync(readFileSync(file, 'utf8'), {
  filename: file, presets: ['babel-preset-expo'], babelrc: false, configFile: false, plugins: ['@babel/plugin-transform-modules-commonjs'], caller: { name: 'metro', platform: 'ios' },
});
const compiled = {} as Record<string, unknown>;
new Function('exports', 'require', 'global', code)(compiled, (name: string) => (name.startsWith('@/') ? jest.requireActual(name.replace('@/', '../../')) : require(name)), globalThis);
const {
  beginEvening, brightness, eveningPage, eveningRests, liftEvening, LIGHTS, moveEvening, pressEvening, seatOf, sendLight, showLights,
  sleepSky, stepEvening, turnSky,
} = Object.fromEntries(Object.entries(compiled).map(([name, made]) => [
  name, typeof made !== 'function' || name === 'eveningPage' || name === 'eveningFits' || name === 'beginEvening' ? made : alone(made as Worklet),
])) as unknown as Sky;

const none = { top: 0, right: 0, bottom: 0, left: 0 };
const SCREENS: [string, Parameters<typeof eveningPage>[0]][] = [
  ['iPhone, zoomed', { width: 360, height: 640, insets: { ...none, top: 20 } }],
  ['iPhone', { width: 393, height: 852, insets: { ...none, top: 59, bottom: 34 } }],
  ['iPhone with the player', { width: 393, height: 852, insets: { ...none, top: 59, bottom: 34 }, foot: 140 }],
  ['iPhone Duo, open', { width: 951, height: 669, insets: { ...none, top: 24, bottom: 20 } }],
  ['iPhone Duo, upright', { width: 669, height: 951, insets: { ...none, top: 50, bottom: 20 } }],
  ['iPad', { width: 1210, height: 834, insets: { ...none, top: 24, bottom: 20 } }],
  ['iPad, upright', { width: 834, height: 1210, insets: { ...none, top: 24, bottom: 20 } }],
];
const PHONE = SCREENS[1][1];
const page = eveningPage(PHONE);

const STEP = 1 / 60;
function pass(s: EveningState, seconds: number, on: EveningPage = page, flows = true) {
  const heard: EveningAnswer[] = [];
  for (let gone = 0; gone < seconds; gone += STEP) {
    stepEvening(s, on, STEP, flows);
    heard.push(...s.answers);
    s.answers = [];
  }
  return heard;
}
function shown(still = false, on = page) {
  const s = beginEvening(on, still);
  showLights(s);
  pass(s, 6, on);
  return s;
}
/** Carries a light this far up, over this long, and lets it go. */
function carry(s: EveningState, index: number, up: number, seconds = 0.8) {
  const { x, y } = page.rests[index];
  expect(pressEvening(s, 1, x, y)).toBe(true);
  const heard = pass(s, STEP);
  for (let step = 1; step <= 20; step++) {
    moveEvening(s, 1, x, y - (up * step) / 20);
    heard.push(...pass(s, seconds / 20));
  }
  heard.push(...pass(s, 0.6));
  liftEvening(s, page, 1, false);
  return heard;
}

describe('the page', () => {
  it.each(SCREENS)('has a place for everything on an %s', (_, screen) => {
    const on = eveningPage(screen);
    const { top, bottom } = screen.insets;
    const foot = screen.height - bottom - (screen.foot ?? 0);
    expect(on.rests).toHaveLength(LIGHTS);
    // The furthest star clears the clock, and every light and its name stays in the window.
    for (const seat of on.seats) expect(on.pole.y - seat.far).toBeGreaterThan(top);
    for (const rest of on.rests) {
      expect(rest.x - on.label.width / 2).toBeGreaterThanOrEqual(0);
      expect(rest.y + on.label.top + 40).toBeLessThanOrEqual(on.hint.y);
    }
    expect(on.hint.y + on.hint.height).toBeLessThan(foot);
    // Names stand beside each other, not over each other.
    expect(on.rests[1].x - on.rests[0].x).toBeGreaterThan(on.label.width);
    // Names are set at full size, and the land's edge runs above all of them.
    expect(on.label.width).toBeGreaterThanOrEqual(64);
    for (const rest of on.rests) expect(on.land).toBeLessThan(rest.y + on.label.top);
    // The words are clear of the lights, and big enough for a prayer.
    expect(on.words.height).toBeGreaterThanOrEqual(120);
    if (on.aside) expect(on.words.x).toBeGreaterThan(on.rests[4].x + on.label.width / 2);
    else expect(on.words.y + on.words.height).toBeLessThan(on.rests[2].y - 20);
  });

  it('stands side by side only where it is wide', () => {
    expect(SCREENS.map(([, screen]) => eveningPage(screen).aside)).toEqual([false, false, false, true, false, true, false]);
  });
});

describe('a light', () => {
  it('can be taken once it is there, by a finger near it', () => {
    const early = beginEvening(page, false);
    expect(pressEvening(early, 1, page.rests[2].x, page.rests[2].y)).toBe(false);
    const s = shown();
    expect(pressEvening(s, 1, page.pole.x, page.pole.y)).toBe(false);
    expect(pressEvening(s, 1, page.rests[2].x + 12, page.rests[2].y + 20)).toBe(true);
    // One finger, one light.
    expect(pressEvening(s, 2, page.rests[0].x, page.rests[0].y)).toBe(false);
  });

  it('has its name and its light back after it was held and not lifted, also where nothing moves', () => {
    const s = shown(true);
    pass(s, 10, page, false);
    expect(eveningRests(s, page)).toBe(true);
    pressEvening(s, 1, page.rests[2].x, page.rests[2].y);
    pass(s, 1, page, false);
    liftEvening(s, page, 1, false);
    expect(s.lights[2]).toMatchObject({ is: 'here' });
    for (let left = 300; left && !eveningRests(s, page); left--) stepEvening(s, page, STEP, false);
    expect(s.lights[2].away).toBe(0);
  });

  it('goes up when it is let go high enough, and comes to rest where it is kept', () => {
    const s = shown();
    expect(carry(s, 1, 200)).toEqual([{ kind: 'take', light: 1 }]);
    const heard = pass(s, 8);
    expect(heard).toEqual([{ kind: 'go', light: 1 }, { kind: 'kept', light: 1 }]);
    const seat = seatOf(s, page, 1);
    expect(s.lights[1].x).toBeCloseTo(seat.x, 0);
    expect(s.lights[1].y).toBeCloseTo(seat.y, 0);
    expect(s.lights[1].up).toBe(1);
  });

  it('never jumps on its way', () => {
    const s = shown();
    carry(s, 3, 160, 0.3);
    let last = { ...s.lights[3] };
    for (let step = 0; step < 6 / STEP; step++) {
      stepEvening(s, page, STEP, true);
      const now = s.lights[3];
      expect(Math.hypot(now.x - last.x, now.y - last.y)).toBeLessThan(12);
      last = { ...now };
    }
  });

  it('goes back when it was hardly lifted, or the touch was taken away', () => {
    const s = shown();
    carry(s, 0, 30);
    expect(pass(s, 3)).toEqual([{ kind: 'back', light: 0 }]);
    expect(s.lights[0].x).toBeCloseTo(page.rests[0].x, 0);
    pressEvening(s, 1, page.rests[0].x, page.rests[0].y);
    moveEvening(s, 1, page.rests[0].x, page.rests[0].y - 300);
    pass(s, 1);
    liftEvening(s, page, 1, true);
    expect(pass(s, STEP).map(({ kind }) => kind)).toEqual(['back']);
  });

  it('goes up with a tap or a flick, for a hand that can’t carry it', () => {
    const s = shown();
    pressEvening(s, 1, page.rests[4].x, page.rests[4].y);
    pass(s, 0.1);
    liftEvening(s, page, 1, false);
    expect(pass(s, STEP)).toContainEqual({ kind: 'go', light: 4 });
    pressEvening(s, 1, page.rests[3].x, page.rests[3].y);
    moveEvening(s, 1, page.rests[3].x, page.rests[3].y - 90);
    pass(s, 0.08);
    liftEvening(s, page, 1, false);
    expect(pass(s, STEP)).toContainEqual({ kind: 'go', light: 3 });
  });

  it('is lifted only once', () => {
    const s = shown();
    sendLight(s, 2);
    sendLight(s, 2);
    expect(pass(s, 5).filter(({ kind }) => kind === 'go')).toHaveLength(1);
  });

  it('goes out and comes up in its place under Reduce Motion, and moves nowhere between', () => {
    const s = shown(true);
    sendLight(s, 1);
    const seen = new Set<string>();
    let darkest = 1;
    for (let step = 0; step < 90; step++) {
      stepEvening(s, page, STEP, true);
      seen.add(`${Math.round(s.lights[1].x)},${Math.round(s.lights[1].y)}`);
      darkest = Math.min(darkest, brightness(s, 1));
    }
    expect(seen.size).toBe(2);
    expect(darkest).toBeLessThan(0.1);
    expect(s.turned).toBe(0);
    expect(s.answers).toContainEqual({ kind: 'kept', light: 1 });
  });
});

describe('the sky', () => {
  it('turns faster once all five are kept, and goes to black at goodnight', () => {
    const s = shown();
    for (let index = 0; index < LIGHTS; index++) sendLight(s, index);
    pass(s, 8);
    const before = s.turned;
    pass(s, 2);
    const slow = s.turned - before;
    turnSky(s);
    pass(s, Kept.trails);
    const then = s.turned;
    pass(s, 2);
    expect(s.turned - then).toBeGreaterThan(slow * 3);
    sleepSky(s);
    expect(eveningRests(s, page)).toBe(false);
    pass(s, Kept.sleeps.after + Kept.sleeps.over + 0.1);
    // Nothing is drawn on a black page.
    expect(eveningRests(s, page)).toBe(true);
  });

  it.each([['Reduce Motion', true, true], ['Low Power Mode', false, false]])('comes to rest with %s', (_, still, flows) => {
    const s = shown(still);
    pass(s, 60, page, flows);
    expect(eveningRests(s, page)).toBe(true);
    sendLight(s, 0);
    expect(eveningRests(s, page)).toBe(false);
    pass(s, 60, page, flows);
    expect(eveningRests(s, page)).toBe(true);
  });
});
