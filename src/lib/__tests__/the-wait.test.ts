import { FEELINGS, sayFeeling } from '@/constants/feelings';
import { copyVariationAt } from '../variation-bag';
import { passagesForTheWait, wordsForTheWait } from '../the-wait';

const variation = copyVariationAt('device', new Date(2026, 11, 24));

describe('wordsForTheWait', () => {
  it('gives back the people the reader named and the answers they tapped, each once', () => {
    expect(wordsForTheWait({
      keyPeople: [{ name: 'Maya', relationship: 'Sibling' }],
      growthGoals: ['trust', 'patience'],
      spiritualSeeking: 'Peace in uncertainty, Less anxiety — I want to sleep again',
    })).toEqual(['Maya', 'Trusting God', 'Patience', 'Peace in uncertainty', 'Less anxiety']);
  });

  it('shows nothing else they wrote, however short', () => {
    expect(wordsForTheWait({
      growthGoals: ['something-old'],
      spiritualSeeking: 'Less anxiety — I lost my son, and I’m angry',
      currentSituation: 'Divorce',
    })).toEqual(['Less anxiety']);
    expect(wordsForTheWait({ spiritualSeeking: 'Freedom from guilt over my affair' })).toEqual([]);
    expect(wordsForTheWait(null)).toEqual([]);
  });
});

describe('passagesForTheWait', () => {
  it('answers the feeling the reader picked, also when it joined what they had written', () => {
    const forTheWeary = FEELINGS.find((feeling) => feeling.id === 'weary')!.passages.map((row) => row.reference);
    const drawn = passagesForTheWait({ currentSituation: 'Working nights.\n\nI’m feeling weary.' }, variation);
    expect(drawn.map((row) => row.reference).sort()).toEqual([...forTheWeary].sort());
  });

  it('has one short enough to fit for every feeling', () => {
    for (const feeling of FEELINGS) {
      const drawn = passagesForTheWait({ currentSituation: sayFeeling(feeling) }, variation);
      expect(drawn.length).toBeGreaterThan(0);
      for (const { text } of drawn) expect(text.length).toBeLessThanOrEqual(130);
    }
  });

  it('has several for a reader who picked none, in whole verses', () => {
    const drawn = passagesForTheWait(null, variation);
    expect(drawn.length).toBeGreaterThan(3);
    expect(new Set(drawn.map((row) => row.reference)).size).toBe(drawn.length);
    for (const { text } of drawn) expect(text).not.toMatch(/…|undefined/);
  });
});
