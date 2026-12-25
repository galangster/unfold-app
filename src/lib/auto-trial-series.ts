import type { Devotional, NextPick, SeriesArc } from '@/lib/store';
import { getServerOwnedSeriesTotalDays } from './devotional-series-boundary';

export type { NextPick };

export const ONBOARDING_FIRST_READING_ORIGIN = 'onboarding_first';

export function isAutoTrialSeries(
  d?: { seriesArc?: { seriesKind?: unknown } | null } | null,
): boolean {
  return d?.seriesArc?.seriesKind === 'auto_trial';
}

/**
 * The three free days a new reader gets: the reading finished during setup is
 * day one, and the server writes days two and three without Premium.
 */
export function isFirstDaysSeries(
  d?: { seriesArc?: { seriesKind?: unknown } | null } | null,
): boolean {
  return d?.seriesArc?.seriesKind === 'first_days';
}

/** Series whose last day comes with a pick for the next one. */
export function namesNextPick(d?: { seriesArc?: { seriesKind?: unknown } | null } | null): boolean {
  return isAutoTrialSeries(d) || isFirstDaysSeries(d);
}

/**
 * The series picked for after this one, which comes with its last day. Today
 * offers the stored pick after a trial's series and the free first days only,
 * and asks the server for one after any other, so nothing else may name it.
 */
export function getStoredNextPick(devotional: Devotional): NextPick | null {
  if (!namesNextPick(devotional)) return null;
  const totalDays = getServerOwnedSeriesTotalDays(devotional);
  return devotional.days.find((day) => day.dayNumber === totalDays)?.nextPick ?? null;
}

export function isOnboardingFirstReading(
  d?: { seriesArc?: { origin?: unknown } | null } | null,
): boolean {
  return d?.seriesArc?.origin === ONBOARDING_FIRST_READING_ORIGIN;
}

/** The series name the server's onboarding job gives the first reading. */
export const ONBOARDING_FIRST_READING_SERIES_NAME = 'Your First Devotional';

/**
 * Whether a row is the first reading. A pull can drop the first-reading arc,
 * so the sample id marks the row too.
 */
export function isFirstReadingRow(devotional: Pick<Devotional, 'id' | 'seriesArc'>): boolean {
  return isOnboardingSampleDevotionalId(devotional.id) || isOnboardingFirstReading(devotional);
}

/**
 * The series name and the devotional title for a series. A first reading's
 * stored title has two writers: this phone names the row by its day, and the
 * server's onboarding job names it "Your First Devotional". A pull takes the
 * one the server holds, so the series name is the constant and day 1 names
 * the devotional.
 */
export function seriesDisplayNames(
  devotional: Pick<Devotional, 'id' | 'title' | 'days' | 'seriesArc'>,
): { seriesName: string; devotionalTitle: string; isFirstReading: boolean } {
  if (!isFirstReadingRow(devotional)) {
    return { seriesName: devotional.title, devotionalTitle: devotional.title, isFirstReading: false };
  }
  const dayTitle = asTrimmedString(devotional.days.find((day) => day.dayNumber === 1)?.title);
  return {
    seriesName: ONBOARDING_FIRST_READING_SERIES_NAME,
    devotionalTitle: dayTitle ?? devotional.title,
    isFirstReading: true,
  };
}

export function withOnboardingFirstReadingArc(
  existing: SeriesArc | undefined,
  createdAt: string,
): SeriesArc {
  if (!existing) {
    return {
      totalDaysPlanned: 1,
      overarchingTheme: '',
      narrativeShape: '',
      dayHints: [],
      isOpenEnded: false,
      createdAt,
      origin: ONBOARDING_FIRST_READING_ORIGIN,
    };
  }
  const { seriesKind: _seriesKind, ...rest } = existing;
  return {
    ...rest,
    origin: ONBOARDING_FIRST_READING_ORIGIN,
  };
}

export function isOnboardingSampleDevotionalId(id?: string | null): boolean {
  return typeof id === 'string' && id.startsWith('onboarding-sample-');
}

export function asTrimmedString(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export function asNextPick(v: unknown): NextPick | undefined {
  if (v === null || typeof v !== 'object') return undefined;
  const row = v as Record<string, unknown>;
  if (typeof row.theme !== 'string' || row.theme.length === 0) return undefined;
  if (typeof row.themeName !== 'string' || row.themeName.length === 0) return undefined;
  if (typeof row.type !== 'string' || row.type.length === 0) return undefined;
  if (row.suggestedLength !== 7 && row.suggestedLength !== 14) return undefined;
  if (typeof row.line !== 'string' || row.line.length === 0) return undefined;
  return {
    theme: row.theme,
    themeName: row.themeName,
    type: row.type,
    suggestedLength: row.suggestedLength,
    line: row.line,
  };
}

export function shouldInsertPulledDevotional(
  mapped: Pick<Devotional, 'id'> & { seriesArc?: Devotional['seriesArc'] },
  hasAutoTrialSeries: boolean,
): boolean {
  if (isOnboardingFirstReading(mapped)) return true;
  return !(isOnboardingSampleDevotionalId(mapped.id) && hasAutoTrialSeries);
}
