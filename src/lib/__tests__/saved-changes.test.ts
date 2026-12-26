import { applyChanges, findChanges, type Changes } from '../saved-changes';

const json = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/** What a phone does: the changes go to disk as text and meet a state read from disk. */
function throughDisk(before: unknown, after: unknown): unknown {
  const changes = findChanges(before, after);
  return changes ? applyChanges(json(before), json(changes)) : json(before);
}

describe('changes between two saved states', () => {
  it('finds nothing between a state and itself', () => {
    const state = { notes: [{ id: 'a' }], count: 1 };
    expect(findChanges(state, state)).toBeNull();
    expect(findChanges(state, { ...state })).toBeNull();
  });

  it('keeps one edited sentence small in a long library', () => {
    const notes = Array.from({ length: 500 }, (_, index) => ({ id: `n${index}`, content: 'word '.repeat(200) }));
    const after = { notes: notes.map((note) => (note.id === 'n250' ? { ...note, content: 'Changed.' } : note)) };
    const changes = findChanges({ notes }, after);
    expect(JSON.stringify(changes).length).toBeLessThan(100);
    expect(applyChanges({ notes }, json(changes) as Changes)).toEqual(after);
  });

  it.each<[string, unknown, unknown]>([
    ['an added item', { a: [1, 2] }, { a: [0, 1, 2] }],
    ['a removed item', { a: [1, 2, 3] }, { a: [1, 3] }],
    ['repeated items', { a: [1, 1, 1] }, { a: [1, 1] }],
    ['an emptied list', { a: [1] }, { a: [] }],
    ['a list that turns into an object', { a: [1] }, { a: { 0: 1 } }],
    ['a value that turns into null', { a: { b: 1 } }, { a: null }],
    ['a key that goes', { a: 1, b: 2 }, { a: 1 }],
    ['a key set to undefined', { a: 1, b: 2 }, { a: 1, b: undefined }],
    ['a key that was undefined', { a: 1, b: undefined }, { a: 1, b: 2 }],
    ['undefined in a list', { a: [1, 2, 3] }, { a: [1, undefined, 3] }],
    ['an action', { a: 1 }, { a: 1, save: () => {} }],
    ['a date', { a: new Date(0) }, { a: new Date(5) }],
    ['not a number', { a: 1 }, { a: Number.NaN }],
    ['text in every script', { a: '' }, { a: 'שלום "\u2028\\ 🌅\ud800' }],
    ['keys that objects already have', JSON.parse('{"constructor":1}'), JSON.parse('{"constructor":2,"__proto__":{"x":1},"toString":3}')],
  ])('brings %s through', (_name, before, after) => {
    expect(JSON.stringify(throughDisk(before, after))).toBe(JSON.stringify(after));
  });

  it('refuses changes that were made for something else', () => {
    const changes = json(findChanges({ a: [{ x: 1 }, { x: 2 }] }, { a: [{ x: 1 }, { x: 3 }] })) as Changes;
    expect(() => applyChanges({ a: [{ x: 1 }] }, changes)).toThrow();
    expect(() => applyChanges({ a: 'text' }, changes)).toThrow();
    expect(() => applyChanges({}, {} as Changes)).toThrow();
    expect(() => applyChanges({}, [9] as unknown as Changes)).toThrow();
  });

  it('brings thousands of random edits through, and leaves the first state as it was', () => {
    let seed = 20261225;
    const random = (below: number) => {
      seed = (seed * 16807) % 2147483647;
      return seed % below;
    };
    const make = (depth: number): unknown => {
      const kind = random(depth > 0 ? 8 : 5);
      if (kind === 0) return random(5);
      if (kind === 1) return ['', 'a', 'the river', '🌅'][random(4)];
      if (kind === 2) return random(2) === 0;
      if (kind === 3) return null;
      if (kind === 4) return undefined;
      if (kind < 7) return Array.from({ length: random(5) }, () => make(depth - 1));
      return Object.fromEntries(Array.from({ length: random(5) }, () => [`k${random(6)}`, make(depth - 1)]));
    };
    const edit = (value: unknown): unknown => {
      if (random(6) === 0) return make(2);
      if (Array.isArray(value)) {
        const at = random(value.length + 1);
        if (random(3) === 0) return [...value.slice(0, at), make(1), ...value.slice(at)];
        if (random(3) === 0) return value.filter((_, index) => index !== at);
        return value.map((item, index) => (index === at ? edit(item) : item));
      }
      if (value && typeof value === 'object') {
        const key = `k${random(6)}`;
        return { ...value, [key]: edit((value as Record<string, unknown>)[key]) };
      }
      return value;
    };
    for (let run = 0; run < 400; run += 1) {
      const first = { state: make(4) };
      const asText = JSON.stringify(first);
      let latest: unknown = first;
      for (let step = 0; step < 10; step += 1) {
        latest = { state: edit((latest as { state: unknown }).state) };
        expect(throughDisk(first, latest)).toEqual(json(latest));
      }
      expect(JSON.stringify(first)).toBe(asText);
    }
  });
});
