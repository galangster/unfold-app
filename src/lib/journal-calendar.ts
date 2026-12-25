/** What was written on which day, for the calendar. All of it stays on the phone. */
import { pageDates, writtenPages, type WrittenPage } from '@/lib/journal-days';
import type { JournalEntry, Note } from '@/lib/store';

const WEEK = 7;

const twoDigits = (value: number) => String(value).padStart(2, '0');

/** "2026-12-25", in the reader's own time. */
export const dayKey = (date: Date) => `${date.getFullYear()}-${twoDigits(date.getMonth() + 1)}-${twoDigits(date.getDate())}`;
export const monthKey = (date: Date) => dayKey(date).slice(0, 'YYYY-MM'.length);

export const monthOf = (date: Date) => new Date(date.getFullYear(), date.getMonth(), 1);
export const addMonths = (month: Date, count: number) => new Date(month.getFullYear(), month.getMonth() + count, 1);

/** Each day with writing and its pages, the latest first. */
export type WrittenCalendar = ReadonlyMap<string, readonly WrittenPage[]>;

/**
 * A page belongs to the day it was begun. An entry the reader came back to
 * also belongs to that later day, as the week's lights show it.
 */
export function writtenCalendar(entries: readonly JournalEntry[], notes: readonly Note[]): WrittenCalendar {
  const calendar = new Map<string, { page: WrittenPage; at: number }[]>();
  for (const page of writtenPages(entries, notes)) {
    const seen = new Set<string>();
    for (const iso of pageDates(page)) {
      const date = new Date(iso);
      if (Number.isNaN(date.getTime())) continue;
      const key = dayKey(date);
      if (seen.has(key)) continue;
      seen.add(key);
      calendar.set(key, [...(calendar.get(key) ?? []), { page, at: date.getTime() }]);
    }
  }
  return new Map([...calendar].map(([key, pages]) => [
    key,
    pages.sort((a, b) => b.at - a.at).map(({ page }) => page),
  ]));
}

/** The month in weeks from Sunday. Days of other months are left empty. */
export function monthWeeks(month: Date): (Date | null)[][] {
  const lead = month.getDay();
  const length = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  return Array.from({ length: Math.ceil((lead + length) / WEEK) }, (_, week) => (
    Array.from({ length: WEEK }, (__, weekday) => {
      const day = week * WEEK + weekday - lead + 1;
      return day >= 1 && day <= length ? new Date(month.getFullYear(), month.getMonth(), day) : null;
    })
  ));
}

/** The month of the oldest page, or this one when nothing is written yet. */
export function firstWrittenMonth(calendar: WrittenCalendar, now: Date): Date {
  const oldest = [...calendar.keys()].reduce((first, key) => (key < first ? key : first), dayKey(now));
  const [year, month] = oldest.split('-').map(Number);
  return new Date(year, month - 1, 1);
}

/** The day a month opens on: today if this is its month, else the last day with writing. */
export function dayToOpen(calendar: WrittenCalendar, month: Date, now: Date): Date | null {
  if (monthKey(month) === monthKey(now)) return now;
  const written = monthWeeks(month).flat().filter((day): day is Date => day !== null && calendar.has(dayKey(day)));
  return written.at(-1) ?? null;
}

/** The same day in earlier years, the latest first. */
export function earlierYears(calendar: WrittenCalendar, day: Date): { date: Date; pages: readonly WrittenPage[] }[] {
  const ending = dayKey(day).slice('YYYY'.length);
  return [...calendar.keys()]
    .filter((key) => key.endsWith(ending) && key < dayKey(day))
    .sort((a, b) => b.localeCompare(a))
    .map((key) => ({
      date: new Date(Number(key.slice(0, 'YYYY'.length)), day.getMonth(), day.getDate()),
      pages: calendar.get(key) ?? [],
    }));
}
