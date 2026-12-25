import { LightMove, Daybreak } from '@/constants/light';
import { BREATH_HALF_MS } from '@/lib/meaningful-motion';
import { Bump, Hum, Notch, Scores, type Score } from '../touch';

const all = Object.entries(Scores) as [keyof typeof Scores, Score][];
const ends = ({ taps = [], swell = [] }: Score) => Math.max(...taps.map(([at]) => at), ...swell.map(([at]) => at));

jest.mock('react-native-reanimated', () => ({ Easing: new Proxy({}, { get: () => () => (value: number) => value }) }));

describe.each(all)('%s', (_name, { taps = [], swell = [], edge = 0 }) => {
  it('stays within what the phone can play', () => {
    for (const share of [edge, ...taps.flatMap(([, strength, crisp]) => [strength, crisp]), ...swell.map(([, strength]) => strength)]) {
      expect(share).toBeGreaterThanOrEqual(0);
      expect(share).toBeLessThanOrEqual(1);
    }
    expect(swell.length).toBeLessThanOrEqual(16);
  });

  it('is written in the order it is felt', () => {
    for (const times of [taps.map(([at]) => at), swell.map(([at]) => at)]) {
      expect(times.every((at, i) => i === 0 || at > times[i - 1])).toBe(true);
    }
  });
});

it('keeps the breath whole, and lets everything else fade to nothing', () => {
  for (const [name, { swell = [] }] of all) {
    if (name !== 'breathIn' && swell.length) expect(swell[swell.length - 1][1]).toBe(0);
  }
});

it('keeps time with the drawings', () => {
  const at = (score: Score) => (score.taps ?? []).map(([time]) => time);
  expect(Scores.sunrise.swell[0][0]).toBe(Daybreak.rises);
  expect(at(Scores.sunrise)).toEqual([Daybreak.crowns, Daybreak.lands, Daybreak.lands + 130]);
  expect(at(Scores.lastSunrise)).toEqual(expect.arrayContaining([Daybreak.crowns, Daybreak.lands, Daybreak.pictured]));
  expect(Scores.lastSunrise.swell.map(([time]) => time)).toContain(Daybreak.over);
  expect(ends(Scores.lit)).toBe(LightMove.kindle.duration);
  expect(ends(Scores.breathIn)).toBe(BREATH_HALF_MS);
  expect(ends(Scores.breathOut)).toBeLessThan(BREATH_HALF_MS);
});

it('keeps small things smaller than big ones', () => {
  const strongest = ({ taps = [] }: Score) => Math.max(...taps.map(([, strength]) => strength));
  expect(strongest(Scores.kept)).toBeLessThan(strongest(Scores.amen));
  expect(strongest(Scores.gone)).toBeLessThan(strongest(Scores.kept));
  expect(Bump.tap.strength).toBeLessThan(Bump.press.strength);
  expect(Notch.from.strength + Notch.more.strength).toBeLessThan(Bump.tap.strength);
  expect(Hum.most).toBeLessThan(0.5);
});
