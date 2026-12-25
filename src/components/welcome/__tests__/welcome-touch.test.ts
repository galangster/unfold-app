import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { transformSync } from '@babel/core';
import { Homecoming } from '@/constants/light';
import { ALL_WELCOMES, type Welcome } from '@/lib/welcome-back';
import {
  beginWelcomeScene, coverOf, dragWelcome, greetingOf, liftWelcome, lightsNow, litOf, metOf, poleOf, pressWelcome, roadAt, skipWelcome,
  starNow, stepWelcome, turnedNow, verseOf, type WelcomeAnswer, type WelcomePlace, type WelcomeState,
} from '../welcome-touch';

jest.mock('react-native-reanimated', () => ({ Easing: new Proxy({}, { get: () => () => 0 }) }));
jest.mock('@/lib/mmkv-storage', () => ({ mmkvStorage: { getItem: () => null, setItem: () => undefined } }));

const place: WelcomePlace = {
  width: 393, height: 852, middle: 196, half: 196, horizon: 460, drop: 25,
  stars: [{ x: 92, y: 200 }, { x: 102, y: 237 }, { x: 135, y: 275 }, { x: 172, y: 303 }], lamp: { x: 196, y: 807 },
};
const STEP = 1 / 120;
const begin = (welcome: Welcome, gone = 0.6, still = false, on = place) => {
  const s = beginWelcomeScene(welcome, gone, still);
  const told: WelcomeAnswer[] = [];
  /** Lets it run, and keeps what it said. */
  const run = (seconds: number, each?: () => void) => {
    for (let t = 0; t < seconds - STEP / 2; t += STEP) {
      each?.();
      stepWelcome(s, on, STEP);
      told.push(...s.answers.splice(0));
    }
  };
  const until = (phase: WelcomeState['phase'], most = 60, each?: () => void) => {
    const from = s.t;
    while (s.phase !== phase && s.t - from < most) run(STEP, each);
    expect(s.phase).toBe(phase);
    return s.t - from;
  };
  return { s, told, run, until };
};
/** What a hand does in each. */
const hand = (s: WelcomeState) => {
  let turn = 0;
  return () => {
    turn += STEP;
    const pole = poleOf(place);
    const [x, y] = s.welcome === 'sky' ? [pole.x + Math.cos(turn * 1.5) * 120, pole.y + Math.sin(turn * 1.5) * 120]
      : s.welcome === 'field' ? [196 + Math.sin(turn * 2) * 170, 620] : [196, 600];
    if (!s.hand) pressWelcome(s, place, x, y);
    else dragWelcome(s, place, x, y);
  };
};
const phases = (told: WelcomeAnswer[]) => told.flatMap((answer) => ('phase' in answer ? [answer.phase] : []));
const finite = (value: unknown): boolean => (typeof value === 'number' ? Number.isFinite(value) : value && typeof value === 'object' ? Object.values(value).every(finite) : true);

describe.each(ALL_WELCOMES)('%s', (welcome) => {
  it('is brought home by a hand, sooner than by itself, and ends on Today', () => {
    const byHand = begin(welcome);
    byHand.run(1);
    const took = byHand.until('met', 60, hand(byHand.s));
    const alone = begin(welcome);
    expect(alone.until('met')).toBeGreaterThan(took + 2);
    byHand.until('over');
    expect(phases(byHand.told)).toEqual(['met', 'home', 'over']);
    expect(coverOf(byHand.s)).toBe(0);
    expect(finite(byHand.s)).toBe(true);
  });

  it('takes along someone who only watches, within half a minute', () => {
    const { until } = begin(welcome, 1);
    until('over', 32);
  });

  it('takes as long on an iPad as on a phone', () => {
    const [phone, pad] = [place, { ...place, width: 1366, height: 1024, middle: 683, half: 683 }].map((on) => begin(welcome, 1, false, on).until('over', 60));
    expect(Math.abs(pad - phone)).toBeLessThan(1);
  });

  it('is told again how far it has come only when that or the hold has changed', () => {
    const { s, told, run } = begin(welcome);
    run(3);
    const shares = () => told.filter((answer) => 'share' in answer && 'held' in answer).length;
    expect(shares()).toBeLessThanOrEqual(1);
    pressWelcome(s, place, 200, 600);
    run(0.05);
    liftWelcome(s);
    run(STEP);
    expect(told.filter((answer) => 'held' in answer).at(-1)).toMatchObject({ held: false });
  });

  it('is slower to bring home the longer it was, and never long', () => {
    const [soon, late] = [0.2, 1].map((gone) => {
      const { s, until } = begin(welcome, gone);
      return until('met', 60, hand(s));
    });
    expect(late).toBeGreaterThan(soon);
    expect(late).toBeLessThan(9);
  });

  it('never jumps: not the light, nor the page, nor a star', () => {
    const { s, run } = begin(welcome);
    const see = () => [coverOf(s), greetingOf(s), verseOf(s), metOf(s), s.shown, s.turn, s.trail, s.push / 3,
      ...place.stars.flatMap((_, index) => { const [x, y, lit] = starNow(s, place, index); return lit > 0.02 ? [x / 400, y / 400, lit] : []; }),
      ...(welcome === 'road' ? [lightsNow(s, place).light, lightsNow(s, place).mine].flatMap(([x, y, , lit]) => [x / 400, y / 400, lit]) : [])];
    let last = see();
    const moves = hand(s);
    let most = 0;
    run(24, () => {
      if (s.t > 1 && s.phase === 'come') moves();
      const now = see();
      if (now.length === last.length) now.forEach((value, index) => { most = Math.max(most, Math.abs(value - last[index])); });
      last = now;
    });
    expect(s.phase).toBe('over');
    expect(most).toBeLessThan(0.04);
  });

  it('goes straight to Today at Skip, with nothing more to hear or feel', () => {
    const { s, told, run, until } = begin(welcome);
    run(2);
    told.length = 0;
    skipWelcome(s);
    expect(until('over')).toBeCloseTo(Homecoming.skips, 1);
    expect(told).toEqual([{ phase: 'home' }, { phase: 'over' }]);
  });

  it('stands still under Reduce Motion, and only fades', () => {
    const { s, told, until, run } = begin(welcome, 0.6, true);
    const all = () => JSON.stringify([s.k, s.shown, s.turn, s.trail, s.risen, s.push]);
    const before = all();
    pressWelcome(s, place, 100, 600);
    dragWelcome(s, place, 200, 620);
    run(1);
    liftWelcome(s);
    until('over');
    expect(all()).toBe(before);
    expect(told.filter((answer) => 'heard' in answer)).toEqual([{ heard: 'open', at: 0 }]);
  });
});

it('lets the verse be read, and moves on at a tap only then', () => {
  const { s, run, until } = begin('wick');
  until('met', 60, hand(s));
  run(1);
  pressWelcome(s, place, 100, 600);
  expect(s.phase).toBe('met');
  run(1);
  pressWelcome(s, place, 100, 600);
  expect(s.phase).toBe('home');
});

it('leaves nothing out when Back is pressed after it has all come home', () => {
  const { s, run, until } = begin('field');
  until('met', 60, hand(s));
  run(3);
  skipWelcome(s);
  expect([s.phase, s.skipped]).toEqual(['home', false]);
});

it('needs the wick held, and keeps walking the road once someone has set out', () => {
  const after = (welcome: Welcome) => {
    const { s, run } = begin(welcome);
    pressWelcome(s, place, 196, 600);
    run(0.8);
    liftWelcome(s);
    run(0.8);
    const k = s.k;
    run(0.8);
    return s.k - k;
  };
  expect(after('road')).toBeGreaterThan(0.05);
  expect(after('wick')).toBeLessThan(0.03);
});

it('turns the sky whichever way a finger goes', () => {
  for (const way of [1, -1]) {
    const { s, run } = begin('sky');
    const pole = poleOf(place);
    let a = 0;
    pressWelcome(s, place, pole.x + 120, pole.y);
    run(1, () => { a += way * STEP; dragWelcome(s, place, pole.x + Math.cos(a) * 120, pole.y + Math.sin(a) * 120); });
    expect(s.k).toBeGreaterThan(0.2);
  }
});

it('grows the field where the hand was first', () => {
  const { s, run } = begin('field', 1);
  let x = 20;
  pressWelcome(s, place, x, 600);
  run(0.5, () => { x += 1.5; dragWelcome(s, place, x, 600); });
  expect(s.grown[1]).toBeGreaterThan(s.grown[10] + 0.2);
});

it('brings every star to its own place on Today, and the light on the road to the lamp', () => {
  for (const welcome of ALL_WELCOMES) {
    const { s, until } = begin(welcome);
    until('over');
    place.stars.forEach((star, index) => expect(starNow(s, place, index)).toEqual([star.x, star.y, 1]));
  }
  const { s, run, until } = begin('road');
  until('home');
  run(Homecoming.goes);
  const [x, y] = lightsNow(s, place).light;
  expect([x, y].map(Math.round)).toEqual([place.lamp.x, place.lamp.y]);
  expect(starNow(s, place, 9)).toEqual([0, 0, 0]);
});

it('has all the stars up before the page has cleared, with many of them too', () => {
  const many = { ...place, stars: Array.from({ length: 12 }, (_, index) => ({ x: 40 + index * 25, y: 200 })) };
  for (const welcome of ALL_WELCOMES) {
    const s = beginWelcomeScene(welcome, 0.6, false);
    while (s.phase !== 'over') { stepWelcome(s, many, STEP); s.answers.length = 0; }
    many.stars.forEach((_, index) => expect(litOf(s, index)).toBe(1));
  }
});

it('says how far it is, for the sound, and that a hand holds on, for the touch', () => {
  const { s, told, until } = begin('road');
  until('met', 60, hand(s));
  const shares = told.flatMap((answer) => ('held' in answer ? [answer] : []));
  expect(shares.some((answer) => answer.held)).toBe(true);
  shares.reduce((last, answer) => { expect(answer.share).toBeGreaterThanOrEqual(last); return answer.share; }, 0);
  expect(told.filter((answer) => 'heard' in answer && answer.heard === 'step').length).toBeGreaterThanOrEqual(8);
});

it('keeps the road on the page, from its foot to the horizon', () => {
  for (const wide of [320, 393, 1024]) for (let z = 0; z <= 1; z += 0.05) {
    const { x } = roadAt({ ...place, width: wide, middle: wide / 2 }, z);
    expect(x).toBeGreaterThan(20);
    expect(x).toBeLessThan(wide - 20);
  }
});

it('has worklets that run with only what the phone gives them, and that hear of every change', () => {
  const made = (file: string) => {
    const filename = join(__dirname, '..', file);
    const caller = { name: 'metro', platform: 'ios', engine: 'hermes', supportsReactCompiler: true };
    const { code } = transformSync(readFileSync(filename, 'utf8'), { filename, presets: ['babel-preset-expo'], babelrc: false, configFile: false, caller: caller as never })!;
    return [...code!.matchAll(/code: ?"((?:[^"\\]|\\.)*)"/g)].map(([, text]) => {
      const source = JSON.parse(`"${text}"`) as string;
      return { source, takes: source.match(/const\{([^}]*)\}=this\.__closure/)?.[1].split(',') ?? [] };
    });
  };
  const files = ['welcome-touch.ts', 'useWelcomeScene.ts', 'WelcomeScene.tsx', 'WelcomeBack.tsx'].map(made);
  const helpers = files.flat().flatMap(({ takes }) => takes).filter((name) => name.startsWith('_') && !name.startsWith('_worklet_'));
  // `for…of` and taking an array apart bring in a helper that is no worklet: a crash on a phone, and fine here.
  expect(helpers).toEqual([]);
  expect(files[0].length).toBeGreaterThan(20);
  // What is drawn has to listen to the state itself. The compiler drops a value that is only touched.
  for (const drawn of [...files[2], ...files[3]]) expect(drawn.takes).toContain('state');
  expect(files[1].some(({ source }) => source.includes('state.modify('))).toBe(true);
});

it('turns each star round the pole, and home once nothing is left to turn', () => {
  const s = beginWelcomeScene('sky', 1, false);
  const pole = poleOf(place);
  const [x, y, far, angle] = turnedNow(s, place, 0);
  expect(Math.hypot(x - pole.x, y - pole.y)).toBeCloseTo(far);
  expect(Math.hypot(x - place.stars[0].x, y - place.stars[0].y)).toBeGreaterThan(40);
  expect(Math.atan2(place.stars[0].y - pole.y, place.stars[0].x - pole.x) + s.turn).toBeCloseTo(angle);
  s.turn = 0;
  expect(turnedNow(s, place, 0)[0]).toBeCloseTo(place.stars[0].x);
  expect(turnedNow(s, place, 0)[1]).toBeCloseTo(place.stars[0].y);
  expect(turnedNow(s, place, 9)).toEqual([0, 0, 0, 0]);
});

it('hears at once that a short touch has let go', () => {
  const { s, told, run } = begin('wick');
  run(2);
  pressWelcome(s, place, 200, 600);
  run(STEP);
  expect(told.filter((answer) => 'held' in answer).at(-1)).toMatchObject({ held: true });
  liftWelcome(s);
  run(STEP);
  expect(told.filter((answer) => 'held' in answer).at(-1)).toMatchObject({ held: false });
});
