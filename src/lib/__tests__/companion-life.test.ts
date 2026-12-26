import { COMPANION_FORMS } from '../companion-forms';
import { COMPANION_MOODS, COMPANION_REACTIONS, createCompanionLife, FORM, MOOD, react, REACTION, stepCompanionLife, stillCompanionLife, type CompanionBetween, type CompanionLife, type CompanionWish } from '../companion-life';
import { COMPANION_LOOK_STORAGE_KEY, useCompanionLook } from '../companion-look';
import { mmkvStorage } from '../mmkv-storage';
import { companionMessageSyncData } from '../personal-data-sync-records';

const wish = (over: Partial<CompanionWish> = {}): CompanionWish => ({ form: 0, mood: 0, thinking: false, talking: false, energy: 0, gazeX: null, gazeY: null, voice: 0, ...over });
/** A frame of its life, with a finger on it or without. */
const step = (life: CompanionLife, asked: CompanionWish, dt: number, held: CompanionBetween | null = null) => stepCompanionLife(life, asked, dt, held);
const notNumbers = (life: object) => Object.entries(life).filter(([name, value]) => name !== 'seed' && [value].flat().some((n) => typeof n === 'number' && !(Math.abs(n) < 1e6))).map(([name]) => name);

describe('the life of the companion', () => {
  it.each(COMPANION_FORMS.map((name, form) => ({ name, form })))('stays drawable as a $name through every mood and reaction', ({ form }) => {
    const life = createCompanionLife(0, 0, false, 7);
    COMPANION_MOODS.forEach((_mood, mood) => {
      for (const name of COMPANION_REACTIONS) {
        react(life, REACTION[name], 0.5);
        for (let frame = 0; frame < 24; frame += 1) step(life, wish({ form, mood, thinking: frame > 18, talking: frame < 6, voice: 1, energy: 1 }), 0.05);
        expect(notNumbers(life)).toEqual([]);
      }
    });
  });

  it('answers a press that came from no place on the screen', () => {
    const life = createCompanionLife(0, 0, false, 7);
    react(life, REACTION.poke, Number.NaN);
    for (let frame = 0; frame < 12; frame += 1) step(life, wish(), 0.05);
    expect(notNumbers(life)).toEqual([]);
  });

  it('holds one finished pose when it may not move, its hands folded in prayer', () => {
    const asked = wish({ form: FORM.heart, mood: MOOD.praying });
    const still = stillCompanionLife(asked);
    expect(still).toMatchObject({ form: FORM.heart, change: 1 });
    expect(still.handLeft[2]).toBeGreaterThan(0.1);
    expect(stillCompanionLife(asked)).toEqual(still);
  });

  it('comes apart into three pearls while it thinks, and is whole again after', () => {
    const life = createCompanionLife(0, 0, false, 7);
    for (let frame = 0; frame < 120; frame += 1) step(life, wish({ thinking: true }), 1 / 60);
    expect(life.handRight[0] - life.handLeft[0]).toBeGreaterThan(1.4);
    expect(life.scaleX).toBeCloseTo(life.handLeft[2], 1);
    for (let frame = 0; frame < 120; frame += 1) step(life, wish(), 1 / 60);
    expect(life.split).toBe(0);
    expect(life.scaleX).toBeGreaterThan(0.9);
    expect(life.handLeft[2]).toBeLessThan(0.02);
  });

  it.each([30, 45, 120])('closes straight into its own shape after %s frames of thinking, with no halo of the pearl on the way', (frames) => {
    const asked = wish({ form: FORM.flame });
    const life = createCompanionLife(FORM.flame, 0, false, 7);
    for (let frame = 0; frame < frames; frame += 1) step(life, { ...asked, thinking: true }, 1 / 60);
    const halos: number[] = [];
    for (let frame = 0; frame < 40; frame += 1) {
      step(life, { ...asked, talking: true }, 1 / 60);
      halos.push(life.halo);
    }
    expect(Math.max(...halos)).toBeLessThan(0.05);
    expect(life.form === FORM.flame ? life.change : 1 - life.change).toBeGreaterThan(0.95);
  });
});

describe('what it is asked while it leaves its thoughts', () => {
  const after = (frames: number, own: number, wanted: number, wait: number) => {
    const life = createCompanionLife(own, 0, false, 7);
    for (let frame = 0; frame < frames; frame += 1) step(life, wish({ form: own, thinking: true }), 1 / 60);
    for (let frame = 0; frame < wait; frame += 1) step(life, wish({ form: own }), 1 / 60);
    const seen = [];
    for (let frame = 0; frame < 200; frame += 1) {
      const was = life.form === wanted ? life.change : 0;
      step(life, wish({ form: wanted }), 1 / 60);
      seen.push({ halo: life.halo, jump: life.form === wanted && frame > 0 ? life.change - was : 0, first: life.change });
    }
    expect(life).toMatchObject({ form: wanted, change: 1, isThought: false });
    return seen;
  };

  it.each([1, 6, 18, 40])('takes its time over another shape %s frames later', (wait) => {
    const seen = after(120, FORM.pearl, FORM.star, wait);
    expect(seen[0].first).toBeLessThan(0.05);
    expect(Math.max(...seen.map(({ jump }) => jump))).toBeLessThan(0.05);
  });

  it.each([12, 20, 30])('shows no halo of the pearl on its way from flame to star after %s frames of thinking', (frames) => {
    expect(Math.max(...after(frames, FORM.flame, FORM.star, 0).map(({ halo }) => halo))).toBeLessThan(0.15);
  });

  it('never jumps, shows the halo of a pearl or stops at one, however long it thought', () => {
    for (const own of [FORM.pearl, FORM.flame]) {
      for (const wanted of [FORM.flame, FORM.star]) {
        for (let frames = 1; frames <= 130; frames += 1) {
          const life = createCompanionLife(own, 0, false, 7);
          for (let frame = 0; frame < frames; frame += 1) step(life, wish({ form: own, thinking: true }), 1 / 60);
          const pearls = life.split;
          const pearl = () => (life.from === FORM.pearl ? 1 - life.change : 0) + (life.form === FORM.pearl ? life.change : 0);
          let was = pearl();
          let most = 0;
          const began = was;
          for (let frame = 0; frame < 200; frame += 1) {
            step(life, wish({ form: wanted }), 1 / 60);
            // Only the pearls coming together hide a quick change.
            expect(Math.abs(pearl() - was)).toBeLessThan(pearls > 0.5 ? 0.14 : 0.05);
            was = pearl();
            most = Math.max(most, was);
            if (own !== FORM.pearl) expect(life.halo).toBeLessThan(0.15);
          }
          expect(life).toMatchObject({ form: wanted, change: 1 });
          if (own === FORM.flame && began < 0.4) expect(most).toBeLessThan(0.6);
        }
      }
    }
  });

  it('gets where it is asked to, whenever a thought comes and goes on the way', () => {
    for (const between of [FORM.moon, FORM.star]) {
      for (let before = 1; before < 60; before += 4) {
        for (let frames = 1; frames < 60; frames += 3) {
          const life = createCompanionLife(FORM.pearl, 0, false, 7);
          for (let frame = 0; frame < before; frame += 1) step(life, wish({ form: between }), 1 / 60);
          for (let frame = 0; frame < frames; frame += 1) step(life, wish({ thinking: true }), 1 / 60);
          for (let frame = 0; frame < 5; frame += 1) step(life, wish(), 1 / 60);
          let was = life.change;
          let shape = life.form;
          for (let frame = 0; frame < 150; frame += 1) {
            step(life, wish({ form: frame < 8 ? between : FORM.pearl }), 1 / 60);
            if (life.form === shape && life.change < 1) expect(Math.abs(life.change - was)).toBeLessThan(0.11);
            was = life.change;
            shape = life.form;
          }
          expect(life).toMatchObject({ form: FORM.pearl, change: 1 });
        }
      }
    }
  });

  it('stands still as three pearls of one size, whatever its hands did', () => {
    for (const mood of [MOOD.gentle, MOOD.praying]) {
      const { handLeft, handRight, size } = stillCompanionLife(wish({ mood, thinking: true }));
      expect(handLeft[2]).toBeCloseTo(size, 2);
      expect(handRight[2]).toBeCloseTo(size, 2);
      expect(handRight[0] - handLeft[0]).toBeCloseTo(1.58, 2);
    }
  });

  it('has no halo that comes back after a short thought, on its way to another shape', () => {
    for (let frames = 1; frames < 40; frames += 1) {
      const life = createCompanionLife(FORM.pearl, 0, false, 7);
      for (let frame = 0; frame < 60; frame += 1) step(life, wish(), 1 / 60);
      for (let frame = 0; frame < frames; frame += 1) step(life, wish({ thinking: true }), 1 / 60);
      let least = life.halo;
      for (let frame = 0; frame < 120; frame += 1) {
        step(life, wish({ form: FORM.star }), 1 / 60);
        least = Math.min(least, life.halo);
        expect(life.halo - least).toBeLessThan(0.08);
      }
    }
  });

  it('takes folded hands behind it softly, and brings them back from the side', () => {
    const asked = wish({ mood: MOOD.praying });
    const life = createCompanionLife(FORM.pearl, MOOD.praying, false, 7);
    for (let frame = 0; frame < 60; frame += 1) step(life, asked, 1 / 60);
    expect(life.inFront).toBeCloseTo(1, 2);
    for (let frame = 0; frame < 240; frame += 1) {
      const was = life.inFront;
      step(life, { ...asked, thinking: frame < 90 }, 1 / 60);
      // Only while there are no hands to see may it change at once.
      if (life.handLeft[2] > 0.05) expect(Math.abs(life.inFront - was)).toBeLessThan(0.25);
      if (frame === 60) expect(life.inFront).toBeLessThan(0.01);
    }
    expect(life.inFront).toBeCloseTo(1, 2);
  });

  it('draws in a hand that waves when it starts to think', () => {
    const life = createCompanionLife(FORM.pearl, 0, false, 7);
    react(life, REACTION.cheer, 0);
    for (let frame = 0; frame < 40; frame += 1) step(life, wish(), 1 / 60);
    expect(life.handLeft[2]).toBeGreaterThan(0.1);
    for (let frame = 0; frame < 60; frame += 1) {
      const was = life.handLeft.slice();
      step(life, wish({ thinking: true }), 1 / 60);
      expect(Math.hypot(life.handLeft[0] - was[0], life.handLeft[1] - was[1])).toBeLessThan(0.25);
      expect(Math.abs(life.handLeft[2] - was[2])).toBeLessThan(0.06);
    }
  });

  it('keeps the halo it had when it thinks as a pearl', () => {
    const life = createCompanionLife(FORM.pearl, 0, false, 7);
    for (let frame = 0; frame < 120; frame += 1) step(life, wish({ thinking: true }), 1 / 60);
    for (let frame = 0; frame < 120; frame += 1) step(life, wish(), 1 / 60);
    expect(life.halo).toBeGreaterThan(0.5);
  });
});

describe('its shape', () => {
  const became = (life: CompanionLife, form: number, frames = 120) => { for (let frame = 0; frame < frames; frame += 1) step(life, wish({ form }), 1 / 60); };
  /** Where it is on its way, whichever of the two it is measured from. */
  const toward = (life: CompanionLife, form: number) => (life.form === form ? life.change : life.from === form ? 1 - life.change : 0);

  it('becomes another, once, and rests there', () => {
    const life = createCompanionLife(0, 0, false, 7);
    became(life, 3);
    expect(life).toMatchObject({ form: 3, from: 3, change: 1 });
  });

  it('turns back halfway without a jump', () => {
    const life = createCompanionLife(0, 0, false, 7);
    became(life, 3, 40);
    const jumps: number[] = [];
    for (let frame = 0; frame < 90; frame += 1) {
      const was = toward(life, 3);
      step(life, wish({ form: 0 }), 1 / 60);
      jumps.push(Math.abs(toward(life, 3) - was));
    }
    expect(Math.max(...jumps)).toBeLessThan(0.02);
    expect(life).toMatchObject({ form: 0, change: 1 });
  });

  it('finishes and goes on when it is asked for a third on its way', () => {
    const life = createCompanionLife(0, 0, false, 7);
    became(life, 3, 30);
    became(life, 5, 200);
    expect(life).toMatchObject({ form: 5, from: 5, change: 1 });
  });

  it.each([[0.7, 4], [0.3, 2]])('follows a finger to %s of the way and settles into the one chosen', (k, chosen) => {
    const life = createCompanionLife(2, 0, false, 7);
    for (let frame = 0; frame < 30; frame += 1) step(life, wish({ form: 2 }), 1 / 60, { from: 2, to: 4, k: (k * Math.min(20, frame)) / 20 });
    expect(toward(life, 4)).toBeCloseTo(k, 1);
    const jumps: number[] = [];
    for (let frame = 0; frame < 120; frame += 1) {
      const was = toward(life, 4);
      step(life, wish({ form: chosen }), 1 / 60);
      jumps.push(Math.abs(toward(life, 4) - was));
    }
    expect(Math.max(...jumps)).toBeLessThan(0.03);
    expect(life).toMatchObject({ form: chosen, change: 1 });
  });

  it('finishes when it is let go at either end', () => {
    for (const [k, chosen] of [[1, 4], [0, 2]]) {
      const life = createCompanionLife(2, 0, false, 7);
      for (let frame = 0; frame < 60; frame += 1) step(life, wish({ form: 2 }), 1 / 60, { from: 2, to: 4, k });
      became(life, chosen, 60);
      expect(life).toMatchObject({ form: chosen, from: chosen, change: 1 });
    }
  });
});

describe('its eyes', () => {
  it('get to what they look at before the head does', () => {
    const life = createCompanionLife(0, 0, false, 7);
    for (let frame = 0; frame < 8; frame += 1) step(life, wish({ energy: -1, gazeX: 1, gazeY: 0 }), 1 / 60);
    expect(life.gazeX).toBeGreaterThan(0.85);
    expect(life.headX).toBeLessThan(0.6);
    for (let frame = 0; frame < 60; frame += 1) step(life, wish({ energy: -1, gazeX: 1, gazeY: 0 }), 1 / 60);
    expect(life.headX).toBeGreaterThan(0.98);
  });

  it('look down when the reader is writing below', () => {
    const still = stillCompanionLife(wish({ gazeX: 0, gazeY: 1 }));
    expect(still.pitch).toBeLessThan(0);
  });

  it('close all the way in a blink and open again', () => {
    const life = createCompanionLife(0, 0, false, 7);
    life.blinkAt = 0;
    const lids: number[] = [];
    for (let frame = 0; frame < 20; frame += 1) {
      step(life, wish({ energy: -1, gazeX: 0, gazeY: 0 }), 1 / 60);
      lids.push(life.blink);
    }
    expect(Math.max(...lids)).toBe(1);
    expect(lids[19]).toBe(0);
  });

  it('keep up with something to do for minutes', () => {
    const life = createCompanionLife(0, 0, false, 7);
    const did = new Set<number>();
    for (let frame = 0; frame < 60 * 300; frame += 1) {
      step(life, wish({ energy: 1 }), 1 / 60);
      did.add(life.does);
    }
    // All nine of its livelier habits come up, and moments with none.
    expect(did.size).toBe(10);
  });

  it('stay shut in prayer, whatever habit comes up', () => {
    const life = createCompanionLife(0, MOOD.praying, false, 7);
    for (let frame = 0; frame < 60 * 60; frame += 1) {
      step(life, wish({ mood: MOOD.praying }), 1 / 60);
      expect(Math.max(life.left[0], life.right[0])).toBeLessThan(0.11);
    }
  });
});

describe('what makes it the reader’s own', () => {
  it('goes back to pearl and its ring when what was saved is not a look', async () => {
    mmkvStorage.setItem(COMPANION_LOOK_STORAGE_KEY, JSON.stringify({ state: { tone: 'lava', halo: 'stars' }, version: 0 }));
    await useCompanionLook.persist.rehydrate();
    expect(useCompanionLook.getState()).toMatchObject({ tone: 'pearl', halo: 'stars' });
    useCompanionLook.getState().reset();
    expect(useCompanionLook.getState()).toMatchObject({ tone: 'pearl', halo: 'ring' });
  });
});

it('keeps what the companion did on this phone', () => {
  const data = companionMessageSyncData({ id: 'm', role: 'companion', content: 'Done.', timestamp: 1, status: 'complete', action: { id: 'look.theme', state: 'done', title: 'Theme' } }, 'c');
  expect('action' in data).toBe(false);
});
