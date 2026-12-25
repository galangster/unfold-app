import { FEELINGS, sayFeeling } from '@/constants/feelings';
import { copyVariationAt } from '../variation-bag';
import { passagesForTheWait } from '../the-wait';

const variation = copyVariationAt('device', new Date(2026, 11, 24));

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
