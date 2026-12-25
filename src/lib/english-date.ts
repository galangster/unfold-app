const formatters = new Map<string, Intl.DateTimeFormat>();

/** The parts of a day. An hour would come out in UTC. */
type DayStyle = Pick<Intl.DateTimeFormatOptions, 'weekday' | 'day' | 'month' | 'year'>;

/**
 * `toLocaleDateString('en-US', style)` for lists. That call sets up a new
 * formatter every time, which is slow on a phone; this one keeps them. A kept
 * formatter stays in the time zone it was made in while the phone travels, so
 * the day is read from the date first and written as if it were in UTC.
 */
export function englishDate(date: Date, style: DayStyle): string {
  if (Number.isNaN(date.getTime())) return 'Invalid Date';
  const key = JSON.stringify(style);
  let formatter = formatters.get(key);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', { ...style, timeZone: 'UTC' });
    formatters.set(key, formatter);
  }
  return formatter.format(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
}
