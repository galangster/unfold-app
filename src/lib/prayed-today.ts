/**
 * Which prayers were prayed today. A lamp that was prayed for burns brighter
 * until midnight. It is kept on this phone alone, by the prayers' ids and never
 * their words, and only for the latest day.
 */
import { format } from 'date-fns';
import { mmkvStorage } from '@/lib/mmkv-storage';

const KEY = '@unfold_prayed_today';

interface Prayed { day: string; ids: string[] }

/** The reader's own day, as `yyyy-MM-dd`. */
export const prayerDay = (date: Date): string => format(date, 'yyyy-MM-dd');

function read(): Prayed | null {
  try {
    const saved: unknown = JSON.parse(String(mmkvStorage.getItem(KEY) ?? 'null'));
    const { day, ids } = (saved ?? {}) as Partial<Prayed>;
    return typeof day === 'string' && Array.isArray(ids) ? { day, ids: ids.filter((id) => typeof id === 'string') } : null;
  } catch {
    return null;
  }
}

const NONE: readonly string[] = [];
const listeners = new Set<() => void>();
/** What was read last, so the same list comes back until something is prayed. */
let known: Prayed | null | undefined;

/** Ids of the prayers prayed on that day. */
export function prayedOn(day: string): readonly string[] {
  known ??= read();
  return known?.day === day ? known.ids : NONE;
}

/** Hears whenever a prayer is marked as prayed. */
export function onPrayed(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** Remembers that a prayer was prayed that day. A day already past changes nothing. */
export function markPrayed(prayerId: string, day: string): void {
  const saved = read();
  if (saved && saved.day > day) return;
  const ids = saved?.day === day ? saved.ids : [];
  if (ids.includes(prayerId)) return;
  known = { day, ids: [...ids, prayerId] };
  mmkvStorage.setItem(KEY, JSON.stringify(known));
  listeners.forEach((listener) => listener());
}

/** With everything else the reader erases. */
export function forgetPrayed(): void {
  known = null;
  mmkvStorage.removeItem(KEY);
  listeners.forEach((listener) => listener());
}
