import type { Prayer } from '@/lib/prayers';
import { lampSeed } from '@/lib/prayer-wall';
import { dayKey, prayersProps } from '@/lib/widget-prayers';

const prayer = (id: string, more: Partial<Prayer> = {}): Prayer => ({
  id, key: `d1/1/${id}`, entryId: 'e1', devotionalId: 'd1', dayNumber: 1, text: `Prayer ${id}`, isAnswered: false, createdAt: new Date(2026, 11, 20, 23, 30).toISOString(), ...more,
});
const from = { isPrivate: false, canOpen: true, today: '2026-12-25', prayed: [] as string[] };

describe('what the widget "Prayer lights" is sent', () => {
  it('has each prayer in the order of the wall, on the day it was written or answered here', () => {
    const answered = prayer('b', { isAnswered: true, answeredAt: new Date(2026, 11, 24, 0, 10).toISOString(), how: 'He asked for pancakes' });
    expect(prayersProps([prayer('a'), answered], from)).toEqual({
      canOpen: true,
      lights: [{ id: 'a', words: 'Prayer a', day: '2026-12-20' }, { id: 'b', words: 'Prayer b', day: '2026-12-24', isAnswered: true, morning: expect.any(Number) }],
    });
  });

  it('opens a window onto the morning that it has on the wall in the app', () => {
    const ids = Array.from({ length: 9 }, (_, i) => `w${i}`);
    const { lights } = prayersProps(ids.map((id) => prayer(id, { isAnswered: true })), from);
    // The wall's drawing goes by the same number (`morning` in prayer-wall-shader.ts).
    expect(lights.map(({ morning }) => morning)).toEqual(ids.map((id) => Math.floor(lampSeed(id)) % 3));
    expect(new Set(lights.map(({ morning }) => morning))).toEqual(new Set([0, 1, 2]));
  });

  it('never says how a prayer was answered', () => {
    expect(JSON.stringify(prayersProps([prayer('b', { isAnswered: true, how: 'He asked for pancakes' })], from))).not.toContain('pancakes');
  });

  it('has no words while the journal has a lock', () => {
    const props = prayersProps([prayer('a', { text: 'My brother' })], { ...from, isPrivate: true });
    expect(props.lights).toEqual([{ id: 'a', words: '', day: '2026-12-20' }]);
  });

  it('has only the start of a long prayer, cut between two words', () => {
    const [{ words }] = prayersProps([prayer('a', { text: `Lord,\n  be with ${'my brother '.repeat(20)}` })], from).lights;
    expect(words).toMatch(/^Lord, be with my brother .*(my|brother)…$/);
    expect(words.length).toBeLessThanOrEqual(81);
    const [one] = prayersProps([prayer('a', { text: 'x'.repeat(200) })], from).lights;
    expect(one.words).toHaveLength(81);
    const [praise] = prayersProps([prayer('a', { text: '🙏'.repeat(100) })], from).lights;
    expect(praise.words).toBe(`${'🙏'.repeat(80)}…`);
  });

  it('keeps bright only what is still an open prayer, and names no day without one', () => {
    const wall = [prayer('a'), prayer('b', { isAnswered: true })];
    expect(prayersProps(wall, { ...from, prayed: ['a', 'b', 'gone'] })).toMatchObject({ prayedOn: '2026-12-25', prayed: ['a'] });
    expect(prayersProps(wall, { ...from, prayed: ['b'] })).not.toHaveProperty('prayedOn');
  });

  it('has a limit, and room for answered prayers beside many open ones', () => {
    const many = Array.from({ length: 300 }, (_, i) => prayer(`o${i}`)).concat(Array.from({ length: 30 }, (_, i) => prayer(`w${i}`, { isAnswered: true })));
    const { lights } = prayersProps(many, from);
    expect(lights).toHaveLength(209);
    expect(lights.filter((light) => light.isAnswered).map(({ id }) => id)).toEqual(Array.from({ length: 9 }, (_, i) => `w${i}`));
  });

  it('survives a date it cannot read', () => {
    expect(dayKey(new Date('never'))).toBe('');
    expect(() => prayersProps([prayer('a', { createdAt: '' })], from)).not.toThrow();
  });
});
