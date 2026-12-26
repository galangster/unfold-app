/**
 * Write-coalescing storage adapter for zustand's persist middleware (WR-23).
 *
 * With `createJSONStorage`, every store `set()` re-serializes the ENTIRE
 * state (all devotionals, notes, journal entries, highlights…) to a JSON
 * string on the JS thread before handing it to MMKV. While the user types in
 * any autosaving editor that meant a full-store stringify every ~1-2s.
 *
 * This adapter receives the raw `StorageValue` object from persist and defers
 * BOTH the stringify and the MMKV write to a trailing debounce, so a burst of
 * store writes costs one serialization. A max-wait bound keeps sustained
 * typing from starving persistence, and callers flush pending writes when the
 * app backgrounds (see store.ts) so nothing is lost on app switch.
 *
 * Durability tradeoff, accepted deliberately: a hard crash can lose up to
 * `debounceMs` of store changes. Backgrounding (including the app switcher on
 * the way to a force-kill) triggers a flush, and content also reaches the
 * sync outbox independently.
 *
 * The wire format (`JSON.stringify({ state, version })` under the same key)
 * is the one of `createJSONStorage`, so no migration is needed in either
 * direction.
 *
 * A state with all the same parts as the one in storage needs no write: opening
 * the app, or changing only what isn't saved, writes nothing. Store updates
 * replace what they change, so the same objects mean the same library. A saved
 * list changed in place would go unsaved, or put a later change on the wrong
 * item; development builds and tests throw on it.
 *
 * With `changesKey`, a save writes only what differs from the last whole write,
 * under a key of its own. One sentence in a long library is then a few hundred
 * bytes instead of megabytes. The whole state is written instead
 *   - when the app goes to the background (`writeWhole`),
 *   - when the changes grow past a fraction of the library,
 *   - when there is no whole write to build on, or it is of another version.
 *
 * Each whole write carries an id, and the changes name the one they were made
 * for. Changes with another id are ignored: a kill between the whole write and the removal of the changes leaves
 * changes that are already in it, and a whole write by an older app version,
 * which knows nothing of the changes and writes no id, makes them void. Void
 * changes are reported as lost too: what only they held is then asked for again.
 * The whole write keeps the old format, so an older version reads it as before.
 *
 * Accepted: an older version installed over this one after a crash doesn't see
 * the changes since the last whole write. An edit there to a note whose newer
 * text only the server and the changes hold goes on from the old text.
 */
import type { StateStorage, PersistStorage, StorageValue } from 'zustand/middleware';
import { applyChanges, findChanges, type Changes } from './saved-changes';

export const STORE_PERSIST_DEBOUNCE_MS = 1000;
export const STORE_PERSIST_MAX_WAIT_MS = 3000;

/** Changes larger than this part of the whole state are not worth keeping apart. */
const LARGEST_CHANGES = 1 / 16;

/** Storage that can also say, without reading a value, whether it has one. */
export type CheckedStateStorage = StateStorage & { contains?: (name: string) => boolean };

export type DebouncedPersistStorage<S> = PersistStorage<S> & {
  /** Save any pending value immediately. Returns true if there was one and storage now holds it. */
  flushPendingWrites: () => boolean;
  /** Serialize + await any pending write. Rejects when the storage write fails. */
  flushPendingWritesAsync: () => Promise<boolean>;
  hasPendingWrites: () => boolean;
};

export type WholeWritingStorage<S> = DebouncedPersistStorage<S> & {
  /** Saves any pending value, and leaves the whole state under its own key. */
  writeWhole: () => void;
};

const isObject = (value: unknown): value is object => typeof value === 'object' && value !== null;

const CHANGED_IN_PLACE = 'Saved state was changed in place, so the change would not be saved. Replace the object instead.';

const MADE_FOR_ANOTHER = 'The saved changes were made for another whole write';

/** The last whole write. */
type Whole<S> = { id: string; name: string; value: StorageValue<S>; size: number; text?: string };
type WholeText<S> = StorageValue<S> & { savedAs?: string };
type ChangesText = { for: string; changes: Changes };

const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

/** What storage holds. `texts`, in development only, has the JSON of each part as it was then. */
type Stored<S> = { name: string; value: StorageValue<S>; texts?: Record<string, string | undefined> };

function asStored<S>(name: string, value: StorageValue<S>): Stored<S> {
  if (!__DEV__ || !isObject(value.state)) return { name, value };
  return { name, value, texts: Object.fromEntries(Object.entries(value.state).map(([key, part]) => [key, JSON.stringify(part)])) };
}

// The store's actions stay in the state it saves, and JSON leaves them out.
const saved = (part: unknown) => (typeof part === 'function' ? undefined : part);

/** Whether every part of the state is the same object or value as before. */
function hasSameParts<S>(a: StorageValue<S>, b: StorageValue<S>): boolean {
  if (a.version !== b.version || !isObject(a.state) || !isObject(b.state)) return false;
  const [before, after] = [a.state as Record<string, unknown>, b.state as Record<string, unknown>];
  return Object.keys({ ...before, ...after }).every((key) => Object.is(saved(before[key]), saved(after[key])));
}

const NO_CHANGES: Changes = [1, [], []];

const asSaved = (value: unknown): unknown => JSON.parse(JSON.stringify(value));

/** In development, the whole write and its changes have to add up to the state they stand for. */
function assertSameState<S>(whole: Whole<S>, text: string, value: StorageValue<S>): void {
  const base = whole.text ?? '';
  const { changes } = JSON.parse(text) as ChangesText;
  const rebuilt = applyChanges((JSON.parse(base) as StorageValue<S>).state, changes);
  if (findChanges(rebuilt, asSaved(value.state)) !== null) throw new Error(CHANGED_IN_PLACE);
}

export function createDebouncedJSONStorage<S>(
  inner: CheckedStateStorage,
  {
    debounceMs = STORE_PERSIST_DEBOUNCE_MS,
    maxWaitMs = STORE_PERSIST_MAX_WAIT_MS,
    changesKey,
    onChangesLost,
    onSaveFailed,
  }: {
    debounceMs?: number;
    maxWaitMs?: number;
    /** Saves only what changed, under this key. Takes a storage that is synchronous and has `contains`. */
    changesKey?: string;
    /** There were changes that could not be laid over the state that was read. */
    onChangesLost?: (error: unknown) => void;
    /** A save that nobody waits for failed. What it had stays pending. */
    onSaveFailed?: (error: unknown) => void;
  } = {},
): WholeWritingStorage<S> {
  let pending: { name: string; value: StorageValue<S> } | null = null;
  // The last value to save, pending or not. An older one is never saved again.
  let newest: { name: string; value: StorageValue<S> } | null = null;
  let debounceTimer: ReturnType<typeof setTimeout> | null = null;
  let maxWaitTimer: ReturnType<typeof setTimeout> | null = null;
  let inFlightOperation: Promise<void> | null = null;
  // Unknown until a read or a write has succeeded. A key removed behind this
  // adapter's back goes unseen until the state changes.
  let stored: Stored<S> | null = null;
  // The last whole write, while storage has it. `stored` is that and the changes since.
  let whole: Whole<S> | null = null;

  // A pending persist window must not hold a Node process (Jest) open. On
  // React Native timers are plain numbers, so unref doesn't exist and this
  // is a no-op.
  const schedule = (fn: () => void, ms: number) => {
    const timer = setTimeout(fn, ms);
    (timer as unknown as { unref?: () => void }).unref?.();
    return timer;
  };

  const clearTimers = () => {
    if (debounceTimer) clearTimeout(debounceTimer);
    if (maxWaitTimer) clearTimeout(maxWaitTimer);
    debounceTimer = null;
    maxWaitTimer = null;
  };

  const takePendingWrite = (): { name: string; value: StorageValue<S> } | null => {
    if (!pending) return null;
    const write = pending;
    pending = null;
    clearTimers();
    return write;
  };

  /** A save that failed, such as on a full disk, waits for the next flush or the background. */
  const keepIfFailed = <T>(write: { name: string; value: StorageValue<S> }, save: () => T): T => {
    const keep = (error: unknown): never => {
      if (newest === write) pending = write;
      throw error;
    };
    try {
      const result = save();
      const waits = typeof (result as PromiseLike<unknown> | undefined)?.then === 'function';
      return waits ? (Promise.resolve(result).catch(keep) as T) : result;
    } catch (error) {
      return keep(error);
    }
  };

  const trackOperation = (operation: Promise<void>): Promise<void> => {
    const tracked = operation.finally(() => {
      if (inFlightOperation === tracked) inFlightOperation = null;
    });
    // Timer and synchronous flush callers cannot await an asynchronous adapter.
    // Attach a handler here while preserving rejection for awaited callers.
    void tracked.catch(() => {});
    inFlightOperation = tracked;
    return tracked;
  };

  const startOperation = (operation: () => unknown | Promise<unknown>): Promise<void> | null => {
    if (inFlightOperation) {
      const prior = inFlightOperation;
      return trackOperation(
        prior
          .catch(() => {})
          .then(operation)
          .then(() => {}),
      );
    }

    const result = operation();
    if (result && typeof (result as PromiseLike<unknown>).then === 'function') {
      return trackOperation(Promise.resolve(result).then(() => {}));
    }
    return null;
  };

  /** The changes since the last whole write, as they are saved. Null when all has to be written. */
  const textOfChanges = (write: { name: string; value: StorageValue<S> }): string | null => {
    if (!whole || whole.name !== write.name || whole.value.version !== write.value.version) return null;
    // A reset removes keys behind this adapter's back. Changes alone would be worth nothing.
    if (!inner.contains?.(write.name)) return null;
    // Back to how it was is a change from what the last changes say.
    const changes = findChanges(whole.value.state, write.value.state) ?? NO_CHANGES;
    const text = JSON.stringify({ for: whole.id, changes } satisfies ChangesText);
    if (__DEV__) assertSameState(whole, text, write.value);
    return text.length > whole.size * LARGEST_CHANGES ? null : text;
  };

  const startWrite = (write: { name: string; value: StorageValue<S> }): Promise<void> | null => {
    // An operation in flight may still change what storage holds.
    if (!inFlightOperation && stored?.name === write.name && hasSameParts(stored.value, write.value)) {
      const { texts } = stored;
      if (texts && Object.entries(write.value.state as object).some(([key, part]) => texts[key] !== JSON.stringify(part))) {
        throw new Error(CHANGED_IN_PLACE);
      }
      return null;
    }
    if (changesKey && !inFlightOperation) {
      const text = textOfChanges(write);
      if (text !== null) {
        stored = null;
        keepIfFailed(write, () => inner.setItem(changesKey, text));
        stored = asStored(write.name, write.value);
        return null;
      }
    }
    return writeAll(write);
  };

  const writeAll = (write: { name: string; value: StorageValue<S> }): Promise<void> | null => {
    const written = asStored(write.name, write.value);
    const id = changesKey && inner.contains ? newId() : null;
    const serialized = JSON.stringify(id ? { ...write.value, savedAs: id } : write.value);
    return startOperation(() => {
      stored = null;
      // Refused, the whole write before it is still there for small saves to build on.
      const result = keepIfFailed(write, () => inner.setItem(write.name, serialized));
      whole = null;
      if (result && typeof (result as PromiseLike<unknown>).then === 'function') {
        return Promise.resolve(result).then(() => { stored = written; });
      }
      stored = written;
      if (changesKey && id) {
        whole = { id, name: write.name, value: write.value, size: serialized.length, ...(__DEV__ && { text: serialized }) };
        // They are in the whole write now, and made for the one before it.
        if (inner.contains?.(changesKey)) inner.removeItem(changesKey);
      }
      return result;
    });
  };

  const writeNow = (): boolean => {
    const write = takePendingWrite();
    if (!write) return false;
    startWrite(write);
    return true;
  };

  const saveUnasked = () => {
    try {
      writeNow();
    } catch (error) {
      if (!onSaveFailed) throw error;
      onSaveFailed(error);
    }
  };

  const writeNowAsync = async (): Promise<boolean> => {
    const write = takePendingWrite();
    if (write) {
      await startWrite(write);
      return true;
    }
    if (!inFlightOperation) return false;
    await inFlightOperation;
    return true;
  };

  /** The state that was read, with the changes saved since. */
  const withChanges = (name: string, { savedAs: id, ...value }: WholeText<S>, raw: string): StorageValue<S> => {
    if (!changesKey || !inner.contains) return value;
    if (!id) {
      if (inner.contains(changesKey)) onChangesLost?.(new Error(MADE_FOR_ANOTHER));
      return value;
    }
    // A copy, as in `parse`.
    whole = { id, name, value: { ...value, state: { ...value.state } }, size: raw.length, ...(__DEV__ && { text: raw }) };
    try {
      // Inside, since a read that throws must cost the changes and not the library.
      const text = inner.getItem(changesKey);
      if (typeof text !== 'string') return value;
      const saved = JSON.parse(text) as ChangesText;
      if (saved.for !== id) throw new Error(MADE_FOR_ANOTHER);
      return { ...value, state: applyChanges(value.state, saved.changes) as S };
    } catch (error) {
      onChangesLost?.(error);
      return value;
    }
  };

  return {
    getItem: (name) => {
      // Serve a not-yet-written value so a rehydrate inside the debounce
      // window never reads stale data.
      if (pending && pending.name === name) return pending.value;

      const parse = (raw: string | null): StorageValue<S> | null => {
        stored = null;
        whole = null;
        if (raw == null) return null;
        const parsed = JSON.parse(raw) as WholeText<S>;
        const value = isObject(parsed) && isObject(parsed.state) ? withChanges(name, parsed, raw) : parsed;
        // A copy: loading may put repaired parts into the state it is given.
        stored = value && isObject(value.state) ? asStored(name, { ...value, state: { ...value.state } }) : null;
        return value;
      };

      const raw = inner.getItem(name);
      if (raw instanceof Promise) {
        return raw.then(parse);
      }
      return parse(raw);
    },

    setItem: (name, value) => {
      pending = { name, value };
      newest = pending;

      if (!maxWaitTimer) {
        maxWaitTimer = schedule(saveUnasked, maxWaitMs);
      }
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = schedule(saveUnasked, debounceMs);
    },

    removeItem: (name) => {
      if (pending && pending.name === name) {
        pending = null;
        clearTimers();
      }
      newest = null;
      startOperation(() => {
        stored = null;
        whole = null;
        const result = inner.removeItem(name);
        if (changesKey) inner.removeItem(changesKey);
        return result;
      });
    },

    flushPendingWrites: writeNow,
    flushPendingWritesAsync: writeNowAsync,
    writeWhole: () => {
      const latest = takePendingWrite() ?? stored;
      if (!latest) return;
      const hasChanges = changesKey !== undefined && inner.contains?.(changesKey);
      if (!hasChanges && stored && hasSameParts(stored.value, latest.value)) return;
      newest = latest;
      writeAll(latest);
    },
    hasPendingWrites: () => pending !== null,
  };
}
