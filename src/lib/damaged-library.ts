/**
 * The saved library could not be read, in whole or in part, or is gone.
 *
 * The server still holds the reader's series, days and notes, but an ordinary
 * sync asks only for what changed since the last one. With the library gone
 * and that position kept, none of it came back: Today had no series and the
 * reader's journal looked empty. Forgetting the position makes the next sync
 * ask for everything.
 */
import { DEVOTIONAL_PULL_CURSOR_KEY } from './devotional-pull-cursor';
import { mmkvStorage } from './mmkv-storage';
import { ARRAY_SLICES } from './store-rehydrate-repair';

export const LAST_PULLED_AT_KEY = 'unfold-last-pulled-at';
/** What changed since the library was last written whole (debounced-persist-storage.ts). */
export const LIBRARY_CHANGES_KEY = 'unfold-storage-changes';
/** The last library that could not be read, its changes on a line below, kept so support can look at it. */
export const DAMAGED_LIBRARY_KEY = 'unfold-storage-damaged';

/**
 * A list that is not a list was lost. A series list that is still the starting
 * one means nothing was saved here: a saved library always brings its own.
 */
export function hasLostSyncedSlice(state: object, initial: object): boolean {
  const loaded = state as Record<string, unknown>;
  return loaded.devotionals === (initial as Record<string, unknown>).devotionals
    || ARRAY_SLICES.some((key) => !Array.isArray(loaded[key]));
}

export function askForEverythingOnNextSync(): void {
  mmkvStorage.removeItem(LAST_PULLED_AT_KEY);
  mmkvStorage.removeItem(DEVOTIONAL_PULL_CURSOR_KEY);
}

/** Sets an unreadable library aside, so the app can start from an empty one. */
export function setDamagedLibraryAside(storageKey: string): void {
  // The position goes first: a failure below must not leave it behind.
  askForEverythingOnNextSync();
  // A read that throws says nothing about the library, so it stays in place.
  const damaged = mmkvStorage.getItem(storageKey);
  try {
    const changes = mmkvStorage.getItem(LIBRARY_CHANGES_KEY);
    const whole = [damaged, changes].filter((part) => typeof part === 'string').join('\n');
    if (typeof damaged === 'string') mmkvStorage.setItem(DAMAGED_LIBRARY_KEY, whole);
  } catch {
    // A full disk: the copy is a courtesy, starting again is not.
  }
  mmkvStorage.removeItem(storageKey);
}
