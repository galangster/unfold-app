/** Every prayer in the journal, gathered from the pages they were written on. Plain, without React or Skia. */
import { format, isSameDay, isSameYear } from 'date-fns';
import type { JournalEntry, PrayerRequest } from '@/lib/store';

export interface Prayer extends PrayerRequest {
  /** Its own across the whole journal. */
  key: string;
  entryId: string;
  devotionalId: string;
  dayNumber: number;
}

type Page = Pick<JournalEntry, 'id' | 'devotionalId' | 'dayNumber' | 'prayerRequests'>;

/** The line on how a prayer was answered, while it is answered. Marked as not answered after all, a prayer keeps the line out of sight, in the app and in a copy of the journal alike, until it is answered again. */
export const howAnswered = ({ isAnswered, how }: Pick<PrayerRequest, 'isAnswered' | 'how'>): string => (isAnswered ? how?.trim() ?? '' : '');

/** By the day it was written on and not by its page: another phone's copy of that page can bring the page a new id. */
export const prayerKey = ({ devotionalId, dayNumber }: Pick<JournalEntry, 'devotionalId' | 'dayNumber'>, prayerId: string): string => `${devotionalId}/${dayNumber}/${prayerId}`;

/** What waits, the newest first, and then what was answered, the latest first. */
export function gatherPrayers(entries: readonly Page[]): Prayer[] {
  const all = entries.flatMap(({ id: entryId, devotionalId, dayNumber, prayerRequests }) => (prayerRequests ?? [])
    .filter(({ text }) => text.trim())
    .map((prayer): Prayer => ({ ...prayer, key: prayerKey({ devotionalId, dayNumber }, prayer.id), entryId, devotionalId, dayNumber })));
  const time = (iso: string | undefined) => Date.parse(iso ?? '') || 0;
  const answered = ({ answeredAt, createdAt }: Prayer) => time(answeredAt ?? createdAt);
  return [
    ...all.filter(({ isAnswered }) => !isAnswered).sort((a, b) => time(b.createdAt) - time(a.createdAt)),
    ...all.filter(({ isAnswered }) => isAnswered).sort((a, b) => answered(b) - answered(a)),
  ];
}

/**
 * Where each prayer stands on the wall for as long as the wall is open. One
 * that is answered keeps its place, so its window opens where its lamp stood,
 * and one lit here (`lit`) stays where it was lit, at the end. Any other new
 * one, from another phone, comes first. Returns the same list when nothing changed.
 */
export function keepPlaces(places: readonly string[], keys: readonly string[], lit?: string): readonly string[] {
  const kept = places.filter((key) => keys.includes(key));
  const fresh = keys.filter((key) => !places.includes(key));
  if (fresh.length === 0 && kept.length === places.length) return places;
  return [...fresh.filter((key) => key !== lit), ...kept, ...fresh.filter((key) => key === lit)];
}

/** The next prayer still waiting after this one, going round. Null when it is the only one. */
export function nextPrayer<P extends Pick<Prayer, 'key' | 'isAnswered'>>(wall: readonly P[], key: string): P | null {
  const at = wall.findIndex((prayer) => prayer.key === key);
  const around = [...wall.slice(at + 1), ...wall.slice(0, Math.max(at, 0))];
  return around.find(({ isAnswered }) => !isAnswered) ?? null;
}

/** "today", "Dec 22", or "Dec 22, 2025" in another year. */
export function prayerDate(iso: string | undefined, now: Date): string {
  const date = new Date(iso ?? '');
  if (Number.isNaN(date.getTime())) return '';
  if (isSameDay(date, now)) return 'today';
  return format(date, isSameYear(date, now) ? 'MMM d' : 'MMM d, yyyy');
}
