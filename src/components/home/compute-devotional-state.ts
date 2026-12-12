/**
 * Pure function state machine for the DevotionalCard.
 * Computes which of 7 visual states the card should render
 * based on devotional data, reading progress, and time constraints.
 *
 * Keeps all logic testable and free of React/RN dependencies.
 */

import type { DevotionalDay, Devotional } from '@/lib/store';
import { seriesDisplayNames } from '@/lib/auto-trial-series';
import type { PremiumAccessPolicy } from '@/lib/premium-access-policy';
import type { ReflectionStatus } from '@/lib/reflection-status';
import type { DailyGenerationRecoveryState } from '@/lib/daily-generation-recovery';
import { readSeriesWeeks, type SeriesWeeks } from '@/lib/series-weeks';

export type { ReflectionStatus } from '@/lib/reflection-status';

// ─── State discriminated union ──────────────────────────────────

export type DayLabel = 'Overdue' | 'Today' | 'Tomorrow';
export type DailyRecoveryCardState = DailyGenerationRecoveryState & {
  onCheckAgain: () => Promise<void>;
  onRetry: () => Promise<void>;
  onOpenReadingOptions?: () => void;
};

export type DevotionalCardState =
  | { type: 'empty'; onCreateNew: () => void }
  | { type: 'preparing'; progress: number; seriesTitle: string; dayNumber: number; activity: 'active' | 'idle' | 'unknown'; onCreateNew: () => void; recovery?: DailyRecoveryCardState }
  | { type: 'first-series-failed'; message: string; onTryAgain: () => void; onDismiss: () => void }
  | { type: 'pending-initial-resume'; onResume: () => void }
  | {
      type: 'premium-paused';
      seriesTitle: string;
      daysCompleted: number;
      totalDays: number;
      onOpenBible: () => void;
      onRenewPremium: () => void;
    }
  | {
      type: 'unread';
      /** Week framing of a chaptered series. Absent for a legacy series (R6). */
      weeks?: SeriesWeeks;
      dayData: DevotionalDay;
      dayLabel: DayLabel;
      seriesTitle: string;
      progress: number;
      daysCompleted: number;
      totalDays: number;
      onContinue: (dayNumber?: number) => void;
      onCreateNew: () => void;
      ctaText: string;
    }
  | {
      type: 'complete-today';
      /** Week framing of a chaptered series. Absent for a legacy series (R6). */
      weeks?: SeriesWeeks;
      dayData: DevotionalDay;
      dayLabel: DayLabel;
      seriesTitle: string;
      progress: number;
      daysCompleted: number;
      totalDays: number;
      onContinue: (dayNumber?: number) => void;
      onReflect: (dayNumber?: number) => void;
      onCreateNew: () => void;
      reflectionStatus: ReflectionStatus;
      /** Existing free-write text for the completed day (prefills the inline composer). */
      freeWriteDraft: string;
      /** Persist inline free-write for the completed day. */
      onSaveFreeWrite: (dayNumber: number, text: string) => void;
    }
  | {
      type: 'tomorrow-locked';
      /** Week framing of a chaptered series. Absent for a legacy series (R6). */
      weeks?: SeriesWeeks;
      devotionalId: string;
      /** Tomorrow's reading — the locked day the card previews. */
      dayData: DevotionalDay;
      dayLabel: DayLabel;
      seriesTitle: string;
      progress: number;
      daysCompleted: number;
      totalDays: number;
      tomorrowTeaser: string | null;
      /**
       * The day the reader finished today. The inline reflect composer writes
       * to this day, not to `dayData`. Null only when the series carries no
       * read day at all.
       */
      completedDayData: DevotionalDay | null;
      onContinue: (dayNumber?: number) => void;
      onReflect: (dayNumber?: number) => void;
      onCreateNew: () => void;
      /** Persist inline free-write for the completed day. */
      onSaveFreeWrite: (dayNumber: number, text: string) => void;
    }
  | {
      type: 'reveal-ready';
      /** Week framing of a chaptered series. Absent for a legacy series (R6). */
      weeks?: SeriesWeeks;
      dayData: DevotionalDay;
      dayLabel: DayLabel;
      seriesTitle: string;
      dayNumber: number;
      totalDays: number;
      onReveal: () => void;
    }
  | {
      type: 'journey-complete';
      seriesTitle: string;
      /** The finished sentence under the series name. */
      subtitle: string;
      onCreateNew: () => void;
    };

// ─── Input shape ────────────────────────────────────────────────

export interface ComputeInput {
  currentDevotional: Devotional | null;
  currentDayData: DevotionalDay | null;
  hasReadToday: boolean;
  dayLabel: DayLabel;
  isJourneyComplete: boolean;
  isPreparing: boolean;
  dailyRecovery?: DailyRecoveryCardState | null;
  /**
   * A series the reader left /generating for ("Go home — we'll keep writing")
   * is still being written on the server and has not reached the store.
   * Renders the preparing card for its day 1 in place of whatever the store
   * would show: the new-user empty state, or the finished journey the reader
   * tapped "Start study" from. The caller decides whether it has landed.
   */
  preparingInflightSeries?: { seriesTitle: string } | null;
  /**
   * That series failed after the reader left /generating for Today and never
   * reached the store. Renders a visible failure with a retry in place of a
   * card that would say nothing about it.
   */
  inflightSeriesFailed?: { message: string; onTryAgain: () => void; onDismiss: () => void } | null;
  /**
   * The first-series request survived a close before a job record landed.
   * Today stays put so Profile remains reachable; the card offers resume.
   */
  pendingInitialResume?: { onResume: () => void } | null;
  premiumPolicy: PremiumAccessPolicy;
  daysCompleted: number;
  totalDays: number;
  progress: number;
  tomorrowTeaser: string | null;
  onContinue: (dayNumber?: number) => void;
  onReflect?: (dayNumber?: number) => void;
  onCreateNew: () => void;
  onOpenBible: () => void;
  onRenewPremium: () => void;
  onReveal: () => void;
  ctaText: string;
  reflectionStatus?: ReflectionStatus;
  freeWriteDraft?: string;
  onSaveFreeWrite?: (dayNumber: number, text: string) => void;
  autoTrialActive?: boolean;
}

// ─── State machine ──────────────────────────────────────────────

/**
 * The day the reader finished most recently — by `readAt`, then by day
 * number when timestamps tie or are missing. With `hasReadToday` true this
 * is the day completed today.
 */
export function findMostRecentlyReadDay(days: readonly DevotionalDay[]): DevotionalDay | null {
  let latest: DevotionalDay | null = null;
  for (const day of days) {
    if (!day.isRead) continue;
    if (latest === null) {
      latest = day;
      continue;
    }
    const readAt = day.readAt ?? '';
    const latestReadAt = latest.readAt ?? '';
    if (readAt > latestReadAt || (readAt === latestReadAt && day.dayNumber > latest.dayNumber)) {
      latest = day;
    }
  }
  return latest;
}

/**
 * Compute the DevotionalCard state from app data.
 *
 * Priority order (first match wins):
 * 0. In-flight series not in the store yet  -> preparing (day 1)
 * 0. In-flight series failed                -> first-series-failed
 * 0. Pending first-series request, no job, no readable series -> pending-initial-resume
 * 1. No devotional                          -> empty
 * 2. !hasReadToday && (preparing/no data)   -> preparing
 * 3. No day data (fallback)                 -> preparing
 * 4. isJourneyComplete                      -> journey-complete
 * 5. hasReadToday & next day unread         -> tomorrow-locked
 *    (carries the day completed today so the reflect composer still renders)
 * 6. dayData.isRead                         -> complete-today
 * 7. !isRead & !isRevealed & dayNumber > 1  -> reveal-ready
 * 8. else                                   -> unread  (daysCompleted may be > 0)
 */
export function computeDevotionalState(input: ComputeInput): DevotionalCardState {
  const {
    currentDevotional,
    currentDayData,
    hasReadToday,
    dayLabel,
    isJourneyComplete,
    isPreparing,
    dailyRecovery = null,
    preparingInflightSeries = null,
    inflightSeriesFailed = null,
    pendingInitialResume = null,
    premiumPolicy,
    daysCompleted,
    totalDays,
    progress,
    tomorrowTeaser,
    onContinue,
    onReflect = onContinue,
    onCreateNew,
    onOpenBible,
    onRenewPremium,
    onReveal,
    ctaText,
    reflectionStatus = 'empty',
    freeWriteDraft = '',
    onSaveFreeWrite = () => {},
    autoTrialActive = false,
  } = input;

  // 0. A series the reader is waiting on from Today. It is not in the store,
  // so every store-driven state below — the empty state, the finished journey
  // the reader tapped "Start study" from — would read as "nothing is
  // happening", which is exactly what "Go home — we'll keep writing" looked
  // like. The card must say the series is being written, or that it failed.
  if (preparingInflightSeries) {
    return ({
      type: 'preparing' as const,
      progress: 0,
      seriesTitle: preparingInflightSeries.seriesTitle,
      dayNumber: 1,
      activity: 'active',
      onCreateNew,
    });
  }
  if (inflightSeriesFailed) {
    return { type: 'first-series-failed', ...inflightSeriesFailed };
  }
  if (pendingInitialResume && !currentDevotional) {
    return { type: 'pending-initial-resume', onResume: pendingInitialResume.onResume };
  }

  // 1. No devotional at all.
  if (!currentDevotional) {
    return { type: 'empty', onCreateNew };
  }

  // One source for the series name in every state, so the first reading
  // reads the same whichever writer set its stored title.
  const { seriesName: seriesTitle, devotionalTitle, isFirstReading } = seriesDisplayNames(currentDevotional);
  const weeks = readSeriesWeeks(currentDevotional.seriesArc, { totalDays });
  const weekFraming = weeks ? { weeks } : {};

  // Auto trial: journey-complete wins over premium-denied (TS-6).
  if (
    isJourneyComplete
    && (autoTrialActive || hasReadToday || currentDayData != null || premiumPolicy !== 'denied')
  ) {
    // The first reading does not count toward the streak, so its sentence
    // makes no streak claim. The rhythm card below says when the streak starts.
    const streakLine = isFirstReading ? '' : ' Your streak continues across series.';
    // A free reader has no next study or tomorrow's reading until they unlock one.
    const nextStepLine = premiumPolicy === 'denied'
      ? 'Unlock your next study whenever you’re ready.'
      : 'Prepare your next study now or tomorrow, then return for tomorrow’s reading.';
    return {
      type: 'journey-complete',
      seriesTitle,
      subtitle: `${devotionalTitle} is complete.${streakLine} ${nextStepLine}`,
      onCreateNew,
    };
  }

  // 2. Confirmed churned users should not see generation-progress copy for a
  // missing next day. The series is paused, not being prepared.
  if (!hasReadToday && !currentDayData && premiumPolicy === 'denied') {
    return {
      type: 'premium-paused',
      seriesTitle,
      daysCompleted,
      totalDays,
      onOpenBible,
      onRenewPremium,
    };
  }

  // 4. Content is still being generated or no day data available.
  // Missing day data always anchors as preparing so the series does not
  // disappear. If the user already read today and day data exists, skip
  // preparing so the completed day stays visible while the next day generates.
  if (!currentDayData || (!hasReadToday && isPreparing)) {
    return ({
      type: 'preparing' as const,
      progress: 0,
      seriesTitle,
      dayNumber: currentDevotional.currentDay,
      activity: dailyRecovery
        ? dailyRecovery.status === 'checking' || dailyRecovery.status === 'running' || dailyRecovery.status === 'slow'
          ? 'active'
          : dailyRecovery.status === 'idle'
            ? 'idle'
            : 'unknown'
        : isPreparing
          ? 'active'
          : 'unknown',
      onCreateNew,
      ...(dailyRecovery ? { recovery: dailyRecovery } : {}),
    });
  }

  // After completion, preserve reflection and keep the next reading locked until tomorrow.
  if (hasReadToday && !currentDayData.isRead) {
    return ({
      type: 'tomorrow-locked' as const,
      devotionalId: currentDevotional.id,
      dayData: currentDayData,
      dayLabel: 'Tomorrow' as DayLabel,
      seriesTitle,
      progress,
      daysCompleted,
      totalDays,
      tomorrowTeaser,
      completedDayData: findMostRecentlyReadDay(currentDevotional.days ?? []),
      onContinue,
      onReflect,
      onCreateNew,
      onSaveFreeWrite,
      ...weekFraming,
    });
  }

  // 5. Current day already read (complete-today — may still browse)
  if (currentDayData.isRead) {
    return ({
      type: 'complete-today' as const,
      dayData: currentDayData,
      dayLabel,
      seriesTitle,
      progress,
      daysCompleted,
      totalDays,
      onContinue,
      onReflect,
      onCreateNew,
      reflectionStatus,
      freeWriteDraft,
      onSaveFreeWrite,
      ...weekFraming,
    });
  }

  // 6. Content available but not yet revealed — show teaser card
  //    Day 1 bypasses this (uses generating screen flow).
  if (!currentDayData.isRead && !currentDayData.isRevealed && currentDayData.dayNumber > 1) {
    return ({
      type: 'reveal-ready' as const,
      dayData: currentDayData,
      dayLabel,
      seriesTitle,
      dayNumber: currentDayData.dayNumber,
      totalDays,
      onReveal,
      ...weekFraming,
    });
  }

  // 7. Unread — covers both brand-new (daysCompleted=0) and in-progress (daysCompleted>0)
  return ({
    type: 'unread' as const,
    dayData: currentDayData,
    dayLabel,
    seriesTitle,
    progress,
    daysCompleted,
    totalDays,
    onContinue,
    onCreateNew,
    ctaText,
    ...weekFraming,
  });
}
