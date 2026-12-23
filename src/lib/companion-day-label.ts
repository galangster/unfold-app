import { startOfLocalDay, startOfLocalDayOffset } from './companion-drawer-model';

/**
 * The day shown above the first message of a day, or null when the message
 * continues the same day. A conversation that is all from today shows none:
 * there is nothing to tell apart.
 */
export function companionDayLabel(
  timestamp: number,
  previousTimestamp: number | null,
  now: number,
): string | null {
  const day = startOfLocalDay(timestamp);
  const today = startOfLocalDay(now);
  if (previousTimestamp === null) {
    if (day >= today) return null;
  } else if (startOfLocalDay(previousTimestamp) === day) {
    return null;
  }

  if (day >= today) return 'Today';
  if (day === startOfLocalDayOffset(now, -1)) return 'Yesterday';
  const date = new Date(timestamp);
  if (day >= startOfLocalDayOffset(now, -6)) {
    return date.toLocaleDateString('en-US', { weekday: 'long' });
  }
  return date.toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    ...(date.getFullYear() === new Date(now).getFullYear() ? {} : { year: 'numeric' }),
  });
}
