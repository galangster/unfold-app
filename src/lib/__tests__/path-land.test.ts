import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { transformSync } from '@babel/core';
import { DEVOTIONAL_TYPES, THEME_CATEGORIES } from '@/constants/devotional-types';
import {
  dayAlong, dayAtY, goalsFor, lampAt, lampStart, landFor, lengthAt, lengthSpots, pathPage, pathY, restingAt, ringFrom, stepPath, walkedTo, WORD_SETS, wordAt, wordSpots,
  type Goals, type PathMoment, type PathWants,
} from '../path-land';

jest.mock('react-native-reanimated', () => ({ Easing: new Proxy({}, { get: () => () => (t: number) => t }) }));

const FRAME = 1000 / 60;
const PAGES = [[375, 667], [402, 874], [834, 1194], [740, 560]].map(([width, height]) => pathPage(width, height, 190));
const page = PAGES[1];
const lamp = lampStart(page, 160);
const word = goalsFor({ stage: 'word', land: landFor({}), days: 7, lamp });
const wants = (goals: Goals, more: Partial<PathWants> = {}): PathWants => ({ goals, walk: { days: 7, goes: false }, held: false, moves: true, still: false, ...more });
const run = (from: PathMoment, to: PathWants, seconds: number, each: (now: PathMoment, before: PathMoment) => void = () => {}) => {
  let now = from;
  for (let frame = 0; frame < seconds * 60; frame++) {
    const next = stepPath(now, FRAME, to);
    each(next, now);
    now = next;
  }
  return now;
};

describe('the words', () => {
  it('has every theme once, six at a time at most', () => {
    const words = WORD_SETS.flat().map(({ id }) => id);
    expect([...words].sort()).toEqual(THEME_CATEGORIES.map(({ id }) => id).sort());
    for (const set of WORD_SETS) expect(set.length).toBeLessThanOrEqual(6);
  });

  it('has a land for every theme and every kind of study', () => {
    for (const { id } of THEME_CATEGORIES) expect(Object.values(landFor({ theme: id })).every((value) => value >= 0 && value <= 1)).toBe(true);
    for (const { id } of DEVOTIONAL_TYPES) expect(landFor({ type: id })).toBeTruthy();
    expect(landFor({ theme: 'rest' })).not.toEqual(landFor({ theme: 'courage' }));
  });
});

describe('where things stand', () => {
  it.each(PAGES)('keeps the words on the page, clear of the foot and in reach of a finger (%#)', (on) => {
    const spots = wordSpots(on, 6, 162);
    spots.forEach((spot, index) => {
      expect(spot.x).toBeGreaterThan(24);
      expect(spot.x).toBeLessThan(on.width - 24);
      expect(spot.y).toBeGreaterThan(on.horizon);
      expect(spot.y).toBeLessThan(on.height - 162);
      expect(wordAt(spots, spot.light.x, spot.light.y)).toBe(index);
    });
  });

  it('gives back the day a finger is at, from the first to the last', () => {
    for (const day of [1, 3, 7, 14, 30]) expect(dayAtY(page, pathY(page, dayAlong(page, day)), 30)).toBeCloseTo(day, 3);
    expect(dayAtY(page, page.height, 30)).toBe(1);
    expect(dayAtY(page, 0, 14)).toBe(14);
  });

  it('answers a tap on a number with that number', () => {
    const lengths = [3, 7, 14, 30];
    lengthSpots(page, lengths).forEach((spot, index) => expect(lengthAt(page, lengths, spot.y)).toBe(lengths[index]));
  });
});

describe('a moment and the next', () => {
  const mountains = goalsFor({ stage: 'word', land: landFor({ theme: 'courage' }), days: 7, lamp: wordSpots(page, 6, 160)[2].light });

  it('leaves and arrives at rest, and never swings past', () => {
    let fastest = 0;
    const end = run(restingAt(word), wants(mountains), 6, (now, before) => {
      const step = now.at.peak - before.at.peak;
      expect(step).toBeGreaterThanOrEqual(0);
      expect(now.at.peak).toBeLessThanOrEqual(1);
      // No frame starts or stops with a jerk.
      expect(Math.abs(step - fastest)).toBeLessThan(0.0035);
      fastest = step;
    });
    expect(end.at.peak).toBe(1);
  });

  it('never jumps, whatever is asked of it on the way', () => {
    const stages = (['word', 'tell', 'far', 'wait', 'open'] as const).map((stage) => goalsFor({ stage, land: landFor({ theme: 'lament' }), days: 14, lamp, written: 30 }));
    let now = restingAt(word);
    for (const goals of [...stages, stages[1], stages[4], mountains]) {
      now = run(now, wants(goals, { walk: { days: 14, goes: goals === stages[3] } }), 0.7, (next, before) => {
        const [to, from] = [lampAt(page, next.at), lampAt(page, before.at)];
        expect(Math.hypot(to.x - from.x, to.y - from.y)).toBeLessThan(12);
        for (const name of ['told', 'dawn', 'sun', 'kept', 'quiet'] as const) expect(Math.abs(next.at[name] - before.at[name])).toBeLessThan(0.06);
      });
    }
  });

  it('comes to the same place on a slow phone', () => {
    const smooth = run(restingAt(word), wants(mountains), 1);
    let slow = restingAt(word);
    for (let frame = 0; frame < 20; frame++) slow = stepPath(slow, 50, wants(mountains));
    expect(slow.at.peak).toBeCloseTo(smooth.at.peak, 1);
  });

  it('brings the light along under a finger at once', () => {
    const to = { ...word, x: word.x - 100 };
    expect(run(restingAt(word), wants(to, { held: true }), 0.3).at.x).toBeLessThan(word.x - 80);
    expect(run(restingAt(word), wants(to), 0.3).at.x).toBeGreaterThan(word.x - 30);
  });

  it('walks the days there and back for as long as they are written', () => {
    expect([0, 1, 2].map((walked) => Math.round(walkedTo(walked, 7)))).toEqual([1, 7, 1]);
    const goals = goalsFor({ stage: 'wait', land: landFor({}), days: 7, lamp });
    const seen: number[] = [];
    const end = run(restingAt(goals), wants(goals, { walk: { days: 7, goes: true } }), 30, (now) => seen.push(now.at.day));
    expect(Math.min(...seen)).toBeLessThan(1.6);
    expect(Math.max(...seen)).toBeGreaterThan(6.4);
    expect(end.rests).toBe(false);
  });

  it('comes to rest once all is still, rings and all', () => {
    const left = wants(word, { moves: false });
    expect(run(restingAt(word), left, 0.1).rests).toBe(true);
    const rung = ringFrom(restingAt(word), 10, 20);
    expect(run(rung, left, 1).rests).toBe(false);
    expect(run(rung, left, 6).rests).toBe(true);
    // While it is looked at, the water moves on.
    expect(run(restingAt(word), wants(word), 0.1).rests).toBe(false);
  });

  it('changes a land in the dark under Reduce Motion', () => {
    const still = wants(mountains, { still: true, moves: false });
    const end = run(restingAt(word), still, 2, (now, before) => {
      if (now.at.peak !== before.at.peak) expect(before.at.told).toBe(0);
      expect(now.clock).toBe(before.clock);
    });
    expect(end.at.peak).toBe(1);
    expect(end.at.told).toBe(1);
    expect(end.rests).toBe(true);
  });

  it('lays the mountains low for the title', () => {
    const at = (stage: 'word' | 'open') => goalsFor({ stage, land: landFor({ theme: 'courage' }), days: 7, lamp });
    expect(at('open').peak).toBeLessThan(at('word').peak / 2);
    expect(at('open').sun).toBe(1);
  });
});

it('gives every function that runs on the UI thread all it needs there', () => {
  // A phone runs each worklet by itself. A constant read in a default parameter is not there yet.
  const source = readFileSync(join(__dirname, '../path-land.ts'), 'utf8');
  const { code } = transformSync(source, { filename: join(__dirname, '../path-land.ts'), presets: ['babel-preset-expo'], babelrc: false, configFile: false, caller: { name: 'metro', platform: 'ios' } as never })!;
  const made = [...code!.matchAll(/code:"((?:[^"\\]|\\.)*)"/g)].map(([, text]) => JSON.parse(`"${text}"`) as string);
  expect(made.length).toBeGreaterThanOrEqual(12);
  for (const text of made) {
    const [, params] = /^function \w+\(([^)]*)\)/.exec(text)!;
    expect(params).not.toContain('=');
  }
});
