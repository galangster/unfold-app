import type { Devotional, DevotionalDay } from './store';
import { isSeriesComplete } from './book-of-seasons';
import type { PulledDevotionalContent } from './devotional-sync-pull';
import type { ActiveSeriesCandidate } from './devotional-active-selection';
import { getCalendarDayNumber, getTodayReaderDayNumber, isDevotionalDaySelectable } from './devotional-day-access';
import { canPulledSeriesTakeEmptyToday } from './devotional-resume-selection';
import { isStrictActiveSeriesWinner } from './devotional-active-selection';
import { canonicalGeneratedDayId } from './devotional-canonical-days';
import {
  didDevotionalLifecycleChange,
  isDevotionalArchived,
  lifecycleTimestampMs,
  mergeDevotionalLifecycle,
  parseLifecycleTimestamp,
} from './devotional-lifecycle';
import { assertSyncSessionCurrent } from './sync-session-fence';
import { peekSyncOutbox } from './sync-outbox';
import { wasSeriesDeleted } from './deleted-series';
import { buildDevotionalSyncMetadataPatch } from './devotional-sync-metadata';
import {
  clampCurrentDayToSeriesBoundary,
  filterDaysWithinSeriesBoundary,
  getServerOwnedSeriesTotalDays,
} from './devotional-series-boundary';

const pullSessions = new WeakMap<PulledDevotionalContent, number>();

export function bindPulledDevotionalSession(pulled: PulledDevotionalContent, session: number): void {
  pullSessions.set(pulled, session);
}

function assertBoundPulledSession(pulled: PulledDevotionalContent): void {
  const session = pullSessions.get(pulled);
  if (session === undefined) return;
  assertSyncSessionCurrent(session, 'devotional apply');
}

function normalizePulledDaysForDevotional(
  devotionalId: string,
  days: DevotionalDay[],
  updatedAt: string,
): DevotionalDay[] {
  return days
    .map((day) => ({
      ...day,
      id: day.id ?? canonicalGeneratedDayId(devotionalId, day.dayNumber),
      devotionalId,
      updatedAt: day.updatedAt ?? updatedAt,
    }))
    .sort((a, b) => a.dayNumber - b.dayNumber);
}

function buildPulledDevotionalShell(
  devotionalId: string,
  pulled: PulledDevotionalContent,
): Devotional | null {
  if (!pulled.devotional && pulled.days.length === 0) return null;

  const updatedAt = pulled.devotional?.updatedAt ?? pulled.timestamp ?? new Date().toISOString();
  const normalizedDays = normalizePulledDaysForDevotional(devotionalId, pulled.days, updatedAt);
  const boundarySource = {
    totalDays: pulled.devotional?.totalDays ?? 0,
    seriesArc: pulled.devotional?.seriesArc,
  };
  const days = filterDaysWithinSeriesBoundary(normalizedDays, boundarySource);
  const highestPulledDayNumber = days.reduce((highest, day) => Math.max(highest, day.dayNumber), 0);
  const boundaryTotalDays = getServerOwnedSeriesTotalDays(boundarySource);
  const totalDays = Math.max(
    boundaryTotalDays,
    highestPulledDayNumber,
    days.length,
    1,
  );
  const currentDay = clampCurrentDayToSeriesBoundary(
    Math.max(1, pulled.devotional?.currentDay ?? days[0]?.dayNumber ?? 1),
    { totalDays, seriesArc: pulled.devotional?.seriesArc },
  );

  // The calendar anchor decides which day is due today and, once pushed back
  // on the first read, becomes the server's anchor too. The server's own
  // seriesStartDate is authoritative; a shell rebuilt from a pull used to
  // derive it from the first pulled day (or the row's updatedAt — days after
  // the real start), which could lock a restored reader out of days they were
  // owed and then push that wrong anchor upstream.
  const seriesStartDate = pulled.devotional?.seriesStartDate ?? days[0]?.generatedAt ?? updatedAt;
  const lifecycle = mergeDevotionalLifecycle({
    incoming: {
      archivedAt: pulled.devotional?.archivedAt,
      archivedStateAt: pulled.devotional?.archivedStateAt,
    },
  });

  return {
    id: devotionalId,
    title: pulled.devotional?.title ?? days[0]?.title ?? 'Your Devotional',
    totalDays,
    currentDay,
    days,
    // When the series was made, not its first day at noon: a later series
    // dated by its noon looked older than one the reader asked for before it.
    createdAt: pulled.devotional?.createdAt ?? seriesStartDate,
    updatedAt,
    seriesStartDate,
    userContext: {
      name: '',
      aboutMe: '',
      currentSituation: '',
      emotionalState: '',
    },
    generationMode: 'progressive',
    ...(pulled.devotional?.seriesArc ? { seriesArc: pulled.devotional.seriesArc } : {}),
    ...lifecycle,
  };
}

/** An exact saved reading in both known boundaries, without implying activation. */
export function findExactPulledReading(
  devotionalId: string,
  dayNumber: number,
  pulled: PulledDevotionalContent,
  held: Devotional | null | undefined,
): DevotionalDay | undefined {
  if (pulled.seriesDeleted || wasSeriesDeleted(devotionalId, pulled.devotional?.updatedAt)) return;
  const localLimit = getServerOwnedSeriesTotalDays(held);
  const pulledLimit = getServerOwnedSeriesTotalDays({
    totalDays: pulled.devotional?.totalDays ?? 0, seriesArc: pulled.devotional?.seriesArc,
  });
  if ([localLimit, pulledLimit].some((limit) => limit > 0 && dayNumber > limit)) return;
  const rows = pulled.days.filter((day) => day.dayNumber === dayNumber);
  const exact = rows[0];
  return rows.length === 1 && exact?.devotionalId === devotionalId
    && exact.id === canonicalGeneratedDayId(devotionalId, dayNumber) ? exact : undefined;
}

/**
 * Prove the destination from exact fresh rows before any local store edit.
 * A cached day cannot fill a hole in this proof, and a newer local intent or
 * locally advanced progress must not be overridden by a full pull.
 */
export function findPulledActiveReading(
  devotionalId: string,
  pulled: PulledDevotionalContent,
  held: readonly Devotional[],
  now = new Date(),
): number | null {
  const candidate = pulled.devotional;
  const canonical = pulled.canonicalSeries ?? [];
  const previous = held.find((series) => series.id === devotionalId);
  if (pulled.seriesDeleted || candidate?.id !== devotionalId || candidate.generationMode !== 'progressive'
    || !candidate.currentDay || !Number.isInteger(candidate.currentDay) || candidate.currentDay < 1
    || !candidate.createdAt || !Number.isFinite(Date.parse(candidate.createdAt))
    || !candidate.seriesStartDate || wasSeriesDeleted(devotionalId, candidate.updatedAt)
    || new Set(canonical.map((series) => series.id)).size !== canonical.length
    || !isStrictActiveSeriesWinner(devotionalId, canonical)) return null;
  if (getServerOwnedSeriesTotalDays({ totalDays: candidate.totalDays ?? 0, seriesArc: candidate.seriesArc }) <= 0) return null;
  const shell = buildPulledDevotionalShell(devotionalId, pulled);
  const heldArchiveClock = Math.max(lifecycleTimestampMs(previous?.archivedStateAt), lifecycleTimestampMs(previous?.archivedAt));
  const serverArchiveClock = lifecycleTimestampMs(candidate.archivedStateAt);
  // A verified newer remote resume may supersede a stale cached archive.
  // Do not select on an omitted, equal or older lifecycle intent.
  const conflictsWithHeldArchive = isDevotionalArchived(previous)
    && (candidate.archivedAt !== null || serverArchiveClock <= heldArchiveClock);
  if (!shell || isSeriesComplete(shell) || isDevotionalArchived(shell) || conflictsWithHeldArchive
    || (previous && (previous.currentDay > shell.currentDay || heldArchiveClock > serverArchiveClock))
    || pendingLifecycleClocksById().size > 0) return null;
  // This explicit full pull can prove a newer cached sibling was archived.
  // Apply the same lifecycle clocks as full sync for ranking only, never to storage.
  const ranked = applyPulledSeriesLifecycleToDevotionals([
    ...held.filter((series) => series.id !== devotionalId), { ...shell, createdAt: candidate.createdAt },
  ], devotionalId, pulled);
  if (!canPulledSeriesTakeEmptyToday(devotionalId, ranked, canonical)) return null;
  const day = getTodayReaderDayNumber(shell, now);
  const calendarDay = getCalendarDayNumber(shell, now);
  const exact = pulled.days.filter((row) => row.dayNumber === day);
  if (exact.length !== 1 || exact[0]?.devotionalId !== devotionalId
    || exact[0]?.id !== canonicalGeneratedDayId(devotionalId, day)
    || calendarDay === null || day > calendarDay || !isDevotionalDaySelectable(shell, day, now)) return null;
  if (previous) {
    const limit = getServerOwnedSeriesTotalDays(shell);
    if (isSeriesComplete(previous) || (limit > 0 && previous.days.some((local) => local.dayNumber > limit))) return null;
    // Match the day merge's local read precedence before deciding whether we
    // would reopen a finished series or pass the reader's daily pace.
    const localByDay = new Map(previous.days.map((local) => [local.dayNumber, local]));
    for (const incoming of shell.days) {
      const local = localByDay.get(incoming.dayNumber);
      localByDay.set(incoming.dayNumber, local?.isRead
        ? { ...incoming, isRead: true, readAt: local.readAt } : incoming);
    }
    const merged = { ...shell, days: [...localByDay.values()] };
    if (isSeriesComplete(merged) || getTodayReaderDayNumber(merged, now) !== day) return null;
  }
  return day;
}

export function applyPulledDevotionalMetadataToDevotionals(
  devotionals: Devotional[],
  devotionalId: string,
  pulled: PulledDevotionalContent,
): Devotional[] {
  assertBoundPulledSession(pulled);
  if (!pulled.devotional) return devotionals;

  let didChange = false;
  const nextDevotionals = devotionals.map((devotional) => {
    if (devotional.id !== devotionalId) return devotional;

    const patch = buildDevotionalSyncMetadataPatch(devotional, pulled.devotional);
    if (Object.keys(patch).length === 0) return devotional;

    didChange = true;
    return { ...devotional, ...patch };
  });

  return didChange ? nextDevotionals : devotionals;
}

function pulledSeriesBesides(pulled: PulledDevotionalContent, devotionalId: string) {
  return pulled.canonicalSeries?.filter((series) => series.id !== devotionalId) ?? [];
}

function requestFullSyncForDelete(): void {
  // Loaded only when a delete arrives: full-sync-pull brings the store and the
  // network stack, which every screen that applies a pull would load too.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const pull = require('./full-sync-pull') as typeof import('./full-sync-pull');
  void pull.triggerUserDataPullAfterInFlight('series-deleted');
}

/** Lifecycle clocks still waiting in the outbox count as local, as in the full sync. */
function pendingLifecycleClocksById(): Map<string, string> {
  const pending = new Map<string, string>();
  for (const change of peekSyncOutbox()) {
    if (change.table !== 'devotionals' || change.deleted) continue;
    const archivedStateAt = parseLifecycleTimestamp(change.data.archivedStateAt);
    if (typeof archivedStateAt !== 'string') continue;
    const existing = pending.get(change.id);
    if (!existing || existing < archivedStateAt) pending.set(change.id, archivedStateAt);
  }
  return pending;
}

/**
 * The other rows' archive and resume clocks, with the same compare-and-set
 * as the full sync. Their content and progress, and rows this device does not
 * hold, wait for the full sync.
 */
function applyPulledSeriesLifecycleToDevotionals(
  devotionals: Devotional[],
  devotionalId: string,
  pulled: PulledDevotionalContent,
): Devotional[] {
  assertBoundPulledSession(pulled);
  const incomingById = new Map(pulledSeriesBesides(pulled, devotionalId).map((series) => [series.id, series]));
  if (incomingById.size === 0) return devotionals;

  const pending = pendingLifecycleClocksById();
  let didChange = false;
  const nextDevotionals = devotionals.map((devotional) => {
    const incoming = incomingById.get(devotional.id);
    if (!incoming) return devotional;
    const lifecycle = mergeDevotionalLifecycle({
      local: devotional,
      incoming: { archivedAt: incoming.archivedAt, archivedStateAt: incoming.archivedStateAt },
      pendingArchivedStateAt: pending.get(devotional.id),
    });
    if (!didDevotionalLifecycleChange(devotional, lifecycle)) return devotional;
    didChange = true;
    return { ...devotional, ...lifecycle };
  });

  return didChange ? nextDevotionals : devotionals;
}

function applyPulledRequestedSeries(
  devotionals: Devotional[],
  devotionalId: string,
  pulled: PulledDevotionalContent,
): Devotional[] {
  const existing = devotionals.some((devotional) => devotional.id === devotionalId);
  if (existing) {
    return applyPulledDevotionalMetadataToDevotionals(devotionals, devotionalId, pulled);
  }

  const shell = buildPulledDevotionalShell(devotionalId, pulled);
  return shell ? [shell, ...devotionals] : devotionals;
}

function endsCurrentSeries(
  before: readonly Devotional[],
  after: readonly Devotional[],
  currentDevotionalId: string | null | undefined,
): boolean {
  if (!currentDevotionalId) return false;
  const current = before.find((devotional) => devotional.id === currentDevotionalId);
  if (!current || isDevotionalArchived(current)) return false;
  return isDevotionalArchived(after.find((devotional) => devotional.id === currentDevotionalId));
}

/**
 * A pull of one series returns every series row that changed. "Continue this
 * series" on another device resumes one series and pauses the current one on
 * the same clock. When this pull ends the series Today shows, apply the other
 * rows' archive and resume clocks with it, so the resume it carries can
 * still take Today. Otherwise leave them for the full sync, as before this
 * release: a resume applied while the current series stays live no longer
 * reads as newer once the pause lands, and Today would stay empty for good.
 */
export function applyPulledDevotionalContentToDevotionals(
  devotionals: Devotional[],
  devotionalId: string,
  pulled: PulledDevotionalContent,
  currentDevotionalId?: string | null,
): Devotional[] {
  assertBoundPulledSession(pulled);
  const withLifecycle = applyPulledSeriesLifecycleToDevotionals(devotionals, devotionalId, pulled);
  if (withLifecycle !== devotionals) {
    const withSeriesLifecycle = applyPulledRequestedSeries(withLifecycle, devotionalId, pulled);
    if (endsCurrentSeries(devotionals, withSeriesLifecycle, currentDevotionalId)) return withSeriesLifecycle;
  }
  return applyPulledRequestedSeries(devotionals, devotionalId, pulled);
}

export function applyPulledDevotionalContent({
  devotionalId,
  pulled,
  updateDevotionalDays,
  updateDevotionals,
}: {
  devotionalId: string;
  pulled: PulledDevotionalContent;
  updateDevotionalDays: (devotionalId: string, days: DevotionalDay[], title?: string) => void;
  /**
   * Applies the updater and selects the current series. The updater needs
   * the current series id: only a pull that ends it applies the other rows'
   * lifecycle clocks. It receives every pulled series row too: a row this
   * device does not hold can still be the series the server writes, and
   * Today must not follow an older one.
   */
  updateDevotionals: (
    updater: (devotionals: Devotional[], currentDevotionalId?: string | null) => Devotional[],
    pulledSeries?: readonly ActiveSeriesCandidate[],
  ) => void;
}): void {
  assertBoundPulledSession(pulled);
  // Another device deleted this series. The full sync applies that delete,
  // with its checks for writes still waiting here, so this pull leaves the
  // series to it. Without it, a read here would bring the series back.
  if (pulled.seriesDeleted) {
    requestFullSyncForDelete();
    return;
  }
  // A deleted series stays deleted. The server returns its live copy until a
  // delete made here lands, and a pull already out when a delete applied
  // answers with it too. A copy the server kept past the delete is live.
  if (wasSeriesDeleted(devotionalId, pulled.devotional?.updatedAt)) return;
  if (pulled.devotional || pulled.days.length > 0 || pulledSeriesBesides(pulled, devotionalId).length > 0) {
    updateDevotionals(
      (devotionals, currentDevotionalId) => applyPulledDevotionalContentToDevotionals(
        devotionals,
        devotionalId,
        pulled,
        currentDevotionalId,
      ),
      pulled.canonicalSeries,
    );
  }

  const daysToApply = pulled.days.length > 0
    ? filterDaysWithinSeriesBoundary(pulled.days, {
      totalDays: pulled.devotional?.totalDays ?? 0,
      seriesArc: pulled.devotional?.seriesArc,
    })
    : [];

  if (daysToApply.length > 0) {
    updateDevotionalDays(devotionalId, daysToApply, pulled.devotional?.title);
  }
}
