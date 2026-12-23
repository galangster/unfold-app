import type { DailyGenerationRecoveryState } from './daily-generation-recovery';
import type { PausedSeriesMissingDayKind } from './devotional-day-access';

export function getDailyGenerationNotice(
  state: DailyGenerationRecoveryState | undefined,
  dayNumber: number,
): { title: string; body: string } | null {
  switch (state?.status) {
    case 'offline':
      return {
        title: 'No connection',
        body: 'It may still be writing.',
      };
    case 'blocked':
      if (state.reason === 'series-read-only') {
        return {
          title: 'This series is paused',
          body: 'Your current one is on Today.',
        };
      }
      // The day is open here; the server is still waiting on the last read.
      if (state.reason === 'read-sync-pending') {
        return {
          title: 'Saving your last reading',
          body: `Day ${dayNumber} starts after that.`,
        };
      }
      return {
        title: `Day ${dayNumber} isn’t open yet`,
        body: 'Your series is safe.',
      };
    case 'failed':
      // The server reopens a day whose retries are spent on the reader's next
      // local day. Until then, retrying or checking now cannot prepare it.
      return state.failureKind === 'job' && state.retriesExhausted
        ? {
            title: `Day ${dayNumber} didn’t finish`,
            body: 'It tries again tomorrow.',
          }
        : null;
    case 'service-error':
      return {
        title: `Day ${dayNumber} didn’t load`,
        body: 'Try again soon.',
      };
    default:
      return null;
  }
}

/**
 * A paused series (any series but the current one) is never generated
 * further. Once a full pull confirms a day is not on the server, checking
 * again cannot produce it, so the reader points to Today instead.
 */
export function getPausedSeriesDayNotice(
  dayNumber: number,
  kind: PausedSeriesMissingDayKind,
): { title: string; body: string } {
  if (kind === 'restore-failed') {
    return {
      title: `Day ${dayNumber} couldn’t be restored`,
      body: 'It isn’t on Unfold’s servers.',
    };
  }
  return {
    title: `Day ${dayNumber} wasn’t written`,
    body: 'The series was paused first.',
  };
}
