import { COMPANION_FORMS } from '../companion-forms';
import { COMPANION_MOODS, COMPANION_REACTIONS, createCompanionLife, DIAL, react, REACTION, stepCompanionLife, stillCompanionLife, type CompanionWish } from '../companion-life';
import { COMPANION_LOOK_STORAGE_KEY, useCompanionLook } from '../companion-look';
import { mmkvStorage } from '../mmkv-storage';
import { companionMessageSyncData } from '../personal-data-sync-records';

const wish = (over: Partial<CompanionWish> = {}): CompanionWish => ({ form: 0, mood: 0, thinking: false, talking: false, energy: 0, gazeX: null, gazeY: null, voice: 0, ...over });
const notNumbers = (life: object) => Object.entries(life).filter(([name, value]) => name !== 'seed' && [value].flat().some((n) => typeof n === 'number' && !(Math.abs(n) < 1e6))).map(([name]) => name);

describe('the life of the companion', () => {
  it.each(COMPANION_FORMS.map((name, form) => ({ name, form })))('stays drawable as a $name through every mood and reaction', ({ form }) => {
    const life = createCompanionLife(0, 0, false, 7);
    COMPANION_MOODS.forEach((_mood, mood) => {
      for (const name of COMPANION_REACTIONS) {
        react(life, REACTION[name], 0.5);
        for (let frame = 0; frame < 24; frame += 1) stepCompanionLife(life, wish({ form, mood, thinking: frame > 18, talking: frame < 6, voice: 1, energy: 1 }), 0.05);
        expect(notNumbers(life)).toEqual([]);
      }
    });
  });

  it('becomes another shape, once, and rests there', () => {
    const life = createCompanionLife(0, 0, false, 7);
    for (let frame = 0; frame < 60; frame += 1) stepCompanionLife(life, wish({ form: 3 }), 1 / 30);
    expect(life).toMatchObject({ form: 3, change: 1 });
  });

  it('answers a press that came from no place on the screen', () => {
    const life = createCompanionLife(0, 0, false, 7);
    react(life, REACTION.poke, Number.NaN);
    for (let frame = 0; frame < 12; frame += 1) stepCompanionLife(life, wish(), 0.05);
    expect(notNumbers(life)).toEqual([]);
  });

  it('holds one finished pose when it may not move', () => {
    const still = stillCompanionLife(wish({ form: 2 }));
    expect(still).toMatchObject({ form: 2, change: 1 });
    expect(stillCompanionLife(wish({ form: 2 }))).toEqual(still);
  });
});

describe('its eyes', () => {
  it('get to what they look at before the head does', () => {
    const life = createCompanionLife(0, 0, false, 7);
    for (let frame = 0; frame < 6; frame += 1) stepCompanionLife(life, wish({ energy: -1, gazeX: 1, gazeY: 0 }), 1 / 60);
    expect(life.gazeX).toBeGreaterThan(0.85);
    expect(life.headX).toBeLessThan(0.6);
    for (let frame = 0; frame < 60; frame += 1) stepCompanionLife(life, wish({ energy: -1, gazeX: 1, gazeY: 0 }), 1 / 60);
    expect(life.headX).toBeGreaterThan(0.98);
  });

  it('close all the way in a blink, the right a hair behind the left, and open again', () => {
    const life = createCompanionLife(0, 0, false, 7);
    life.blinkAt = 0;
    const lids: { left: number; right: number }[] = [];
    for (let frame = 0; frame < 18; frame += 1) {
      stepCompanionLife(life, wish({ energy: -1, gazeX: 0, gazeY: 0 }), 1 / 60);
      lids.push({ left: life.blink, right: life.blinkRight });
    }
    expect(Math.max(...lids.map(({ left }) => left))).toBe(1);
    expect(Math.max(...lids.map(({ right }) => right))).toBe(1);
    expect(lids[1].right).toBeLessThan(lids[1].left);
    expect(lids[17]).toEqual({ left: 0, right: 0 });
  });

  it('open fully after a change of shape, shut while the halo passes them', () => {
    const life = createCompanionLife(0, 0, false, 7);
    let shut = 0;
    for (let frame = 0; frame < 60 * 4; frame += 1) {
      stepCompanionLife(life, wish({ form: 1 }), 1 / 60);
      if (life.change < 1) shut = Math.max(shut, life.cover);
    }
    expect(shut).toBe(1);
    expect(life.cover).toBe(0);
  });

  it('keep up with something to do for minutes, some blinks only partway', () => {
    const life = createCompanionLife(0, 0, false, 7);
    const did = new Set<number>();
    const depths: number[] = [];
    let highest = 0;
    for (let frame = 0; frame < 60 * 240; frame += 1) {
      stepCompanionLife(life, wish({ energy: 1 }), 1 / 60);
      did.add(life.does);
      highest = Math.max(highest, life.blink);
      if (life.blink === 0 && highest > 0) { depths.push(highest); highest = 0; }
    }
    // All eight of its livelier habits come up, and moments with none.
    expect(did.size).toBe(9);
    expect(did.has(17)).toBe(true); // the wink
    expect(depths.some((depth) => depth < 0.6)).toBe(true);
    expect(depths.filter((depth) => depth > 0.95).length).toBeGreaterThan(20);
  });

  it('stay shut in prayer, whatever habit comes up', () => {
    const life = createCompanionLife(0, COMPANION_MOODS.indexOf('praying'), false, 7);
    for (let frame = 0; frame < 60 * 60; frame += 1) {
      stepCompanionLife(life, wish({ mood: COMPANION_MOODS.indexOf('praying') }), 1 / 60);
      expect(Math.min(life.dials[DIAL.shutLeft], life.dials[DIAL.shutRight])).toBeGreaterThan(0.9);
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
