import { act, renderHook } from '@testing-library/react-native';
import type { WelcomePlace } from '@/components/welcome/welcome-touch';

const mockStore = new Map<string, string>();
jest.mock('@/lib/mmkv-storage', () => ({
  mmkvStorage: { getItem: (key: string) => mockStore.get(key) ?? null, setItem: (key: string, value: string) => { mockStore.set(key, value); } },
}));

/* eslint-disable import/first -- imports must run after the module mocks are registered. */
import {
  ALL_WELCOMES, awayFor, beginWelcome, endWelcome, forgetReturn, goneFor, noteHere, pickWelcome, pretendAway, stillYours,
  useBackFrom, useWelcomeBack, WELCOME_BACK_KEY, withSeen, type Welcome,
} from '../welcome-back';
/* eslint-enable import/first */

const DAY = 86_400_000;
const NOON = new Date(2026, 5, 20, 12).getTime();
const on = (days: number, hour = 12) => new Date(2026, 5, 20 + days, hour);
const place: WelcomePlace = { width: 393, height: 852, middle: 196, half: 196, horizon: 460, drop: 25, stars: [{ x: 90, y: 200 }], lamp: { x: 196, y: 800 } };
const shown = () => useWelcomeBack.getState().shown;
/** Away until this day, then Today comes to rest. Which welcome it was. */
function comeBack(day: number, random = () => 0, stars = place.stars) {
  noteHere(null, on(day));
  beginWelcome({ name: 'Sam', place: { ...place, stars }, now: on(day), random });
  const welcome = shown()?.welcome;
  endWelcome();
  return welcome;
}

beforeEach(() => {
  mockStore.clear();
  forgetReturn();
});

it('leaves someone alone who was away for less than three days', () => {
  expect([0, 1, 2].map(awayFor)).toEqual([null, null, null]);
  expect([3, 13, 14, 59, 60, 400].map(awayFor)).toEqual(['days', 'days', 'weeks', 'weeks', 'months', 'months']);
  noteHere(null, on(0));
  expect(comeBack(2)).toBeUndefined();
  expect(comeBack(5)).toBeDefined();
});

it('grows with the time away, and never past its end', () => {
  const far = [3, 10, 21, 60, 90, 1000].map(goneFor);
  expect(far[0]).toBeCloseTo(0.2);
  expect(far.at(-1)).toBe(1);
  expect([...far].sort((a, b) => a - b)).toEqual(far);
});

it('gives each time away the welcomes that suit it', () => {
  const picks = (away: 'days' | 'weeks' | 'months') => new Set([0, 0.49, 0.5, 0.999, 1].map((roll) => pickWelcome({ away, seen: [], hasStars: true, random: () => roll })));
  expect(picks('days')).toEqual(new Set(['wick', 'field']));
  expect(picks('weeks')).toEqual(new Set(['sky', 'field']));
  expect(picks('months')).toEqual(new Set(['road', 'sky']));
});

it('brings none back until all four have been seen, however long each time away was', () => {
  let day = 0;
  let turn = 0;
  const rolls = [0.1, 0.9, 0.4, 0.7, 0.2];
  noteHere(null, on(0));
  for (let round = 0; round < 6; round += 1) {
    const four = [4, 4, 20, 90].map((gap) => comeBack((day += gap), () => rolls[(turn += 1) % rolls.length]));
    expect(new Set(four)).toEqual(new Set(ALL_WELCOMES));
  }
});

it('does not open a new round with the welcome that closed the last one', () => {
  for (const last of ALL_WELCOMES) {
    const seen = [...ALL_WELCOMES.filter((one) => one !== last), last];
    for (const roll of [0, 0.5, 0.99]) for (const away of ['days', 'weeks', 'months'] as const) expect(pickWelcome({ away, seen, hasStars: true, random: () => roll })).not.toBe(last);
  }
  expect(withSeen(['sky', 'road'], 'wick')).toEqual(['sky', 'road', 'wick']);
  expect(withSeen([...ALL_WELCOMES], 'wick')).toEqual(['wick']);
});

it('keeps the sky for someone who has a star to bring home', () => {
  const seen: Welcome[] = [];
  for (let i = 0; i < 12; i += 1) {
    const welcome = pickWelcome({ away: 'months', seen, hasStars: false, random: () => (i * 0.37) % 1 });
    expect(welcome).not.toBe('sky');
    seen.splice(0, seen.length, ...withSeen(seen, welcome));
  }
});

it('counts a reading done on another phone as a day here', () => {
  noteHere(null, on(0));
  noteHere(on(9).toISOString(), on(10));
  expect(useWelcomeBack.getState().back).toBeNull();
});

it('knows an old reader who updates the app from their last reading', () => {
  noteHere(on(-30).toISOString(), on(0));
  expect(useWelcomeBack.getState().back).toMatchObject({ days: 30 });
  forgetReturn();
  mockStore.clear();
  // Someone new has not been away.
  noteHere(null, on(0));
  noteHere('not a date', on(1));
  expect(useWelcomeBack.getState().back).toBeNull();
});

it('counts calendar days, not hours, also where the clocks change', () => {
  noteHere(null, on(0, 23));
  noteHere(null, on(3, 1));
  expect(useWelcomeBack.getState().back?.days).toBe(3);
});

it('welcomes once, and not later the same day', () => {
  noteHere(null, on(0));
  expect(comeBack(5)).toBeDefined();
  noteHere(null, on(5, 18));
  beginWelcome({ name: '', place, now: on(5, 18) });
  expect(shown()).toBeNull();
});

it('waits a minute for Today, and then lets it be', () => {
  noteHere(null, on(0));
  noteHere(null, on(5));
  beginWelcome({ name: '', place, now: new Date(on(5).getTime() + 61_000) });
  expect(shown()).toBeNull();
  // The words on Today are still for someone who came back.
  expect(useWelcomeBack.getState().back?.days).toBe(5);
});

it('tells Today for that day only, also after a restart', () => {
  noteHere(null, on(0));
  act(() => noteHere(null, on(20)));
  expect(renderHook(() => useBackFrom(on(20, 22))).result.current).toBe('weeks');
  expect(renderHook(() => useBackFrom(on(21))).result.current).toBeNull();
  expect(JSON.parse(mockStore.get(WELCOME_BACK_KEY)!).back.days).toBe(20);
  jest.isolateModules(() => {
    const again = require('../welcome-back') as typeof import('../welcome-back');
    expect(again.useWelcomeBack.getState()).toMatchObject({ back: { days: 20 }, until: 0, shown: null });
  });
});

it('gets over a note it cannot read', () => {
  for (const kept of ['{', 'null', '[]', '{"here":"x","seen":["moon","sky"],"back":{"on":1}}']) {
    mockStore.set(WELCOME_BACK_KEY, kept);
    expect(() => noteHere(null, on(0))).not.toThrow();
  }
  expect(JSON.parse(mockStore.get(WELCOME_BACK_KEY)!).seen).toEqual(['sky']);
});

it('can be tried out without waiting', () => {
  pretendAway(90, new Date(NOON));
  beginWelcome({ name: 'Sam', place, now: new Date(NOON), random: () => 0 });
  expect(shown()).toMatchObject({ gone: 1, name: 'Sam', place });
  expect(DAY).toBe(on(1).getTime() - on(0).getTime());
});

it('says what is still theirs', () => {
  expect([0, 1, 31].map(stillYours)).toEqual([null, '1 day read, still yours', '31 days read, all still yours']);
});
