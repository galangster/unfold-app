/**
 * The difference between two versions of a saved state, small enough to save
 * after every sentence. Store updates replace what they change and keep the
 * rest, so parts that are the same object are skipped without being read: the
 * work grows with what changed, not with the library.
 *
 * `applyChanges(a, JSON.parse(JSON.stringify(findChanges(a, b))))` gives what
 * `JSON.parse(JSON.stringify(b))` would. Neither argument is changed.
 */

const SET = 0;
const KEYS = 1;
const SPLICE = 2;
const ITEMS = 3;

export type Changes =
  /** This value instead. */
  | [typeof SET, unknown]
  /** Keys of an object: the ones that changed or are new, and the ones that are gone. */
  | [typeof KEYS, [string, Changes][], string[]]
  /** A list of this length keeps its first and last items and has these in between. */
  | [typeof SPLICE, length: number, first: number, last: number, unknown[]]
  /** A list of this length keeps its length. From this item on, each has its changes, or 0 for none. */
  | [typeof ITEMS, length: number, first: number, (Changes | 0)[]];

type Fields = Record<string, unknown>;

/** JSON leaves these out of an object, such as the actions of a store. */
const isLeftOut = (value: unknown) => value === undefined || typeof value === 'function' || typeof value === 'symbol';

function isFields(value: unknown): value is Fields {
  if (typeof value !== 'object' || value === null || typeof (value as Fields).toJSON === 'function') return false;
  const prototype: unknown = Object.getPrototypeOf(value);
  return prototype === null || Object.getPrototypeOf(prototype) === null;
}

function listChanges(before: unknown[], after: unknown[]): Changes | null {
  const shorter = Math.min(before.length, after.length);
  let first = 0;
  while (first < shorter && Object.is(before[first], after[first])) first += 1;
  let last = 0;
  while (last < shorter - first && Object.is(before[before.length - 1 - last], after[after.length - 1 - last])) last += 1;
  const middle = after.slice(first, after.length - last);
  if (before.length !== after.length) return [SPLICE, before.length, first, last, middle];
  if (middle.length === 0) return null;
  const items = middle.map((item, index): Changes | 0 => findChanges(before[first + index], item) ?? 0);
  return items.every((item) => item === 0) ? null : [ITEMS, before.length, first, items];
}

/** What turns `before` into `after`, or null when nothing did. */
export function findChanges(before: unknown, after: unknown): Changes | null {
  if (Object.is(before, after)) return null;
  if (Array.isArray(before) && Array.isArray(after)) return listChanges(before, after);
  if (!isFields(before) || !isFields(after)) return [SET, after];
  const changed = Object.keys(after).flatMap((key): [string, Changes][] => {
    if (isLeftOut(after[key])) return [];
    const isNew = !Object.hasOwn(before, key) || isLeftOut(before[key]);
    const changes: Changes | null = isNew ? [SET, after[key]] : findChanges(before[key], after[key]);
    return changes ? [[key, changes]] : [];
  });
  const gone = Object.keys(before).filter((key) => (
    !isLeftOut(before[key]) && (!Object.hasOwn(after, key) || isLeftOut(after[key]))
  ));
  return changed.length + gone.length === 0 ? null : [KEYS, changed, gone];
}

function fail(): never {
  throw new Error('The saved changes do not fit the saved state');
}

/** `before` with changes that were read back from JSON. Throws when they were not made for it. */
export function applyChanges(before: unknown, changes: Changes): unknown {
  if (!Array.isArray(changes)) return fail();
  if (changes[0] === SET) return changes[1];
  if (changes[0] === KEYS) {
    if (!isFields(before)) return fail();
    const after = new Map(Object.entries(before));
    changes[2].forEach((key) => after.delete(key));
    changes[1].forEach(([key, change]) => after.set(key, applyChanges(after.get(key), change)));
    return Object.fromEntries(after);
  }
  if (!Array.isArray(before) || before.length !== changes[1]) return fail();
  if (changes[0] === SPLICE) {
    const [, length, first, last, middle] = changes;
    return [...before.slice(0, first), ...middle, ...before.slice(length - last)];
  }
  if (changes[0] !== ITEMS) return fail();
  const [, , first, items] = changes;
  return before.map((item, index) => {
    const change = items[index - first];
    return change ? applyChanges(item, change) : item;
  });
}
