/** The most a stamp moves past the clock it follows, in ms. */
const MAX_STEP_MS = 1000;

/**
 * A clock just after `clock`, for writing on a phone whose own clock is behind
 * it. The step is random: two phones that both answer the same row one fixed
 * step later would always carry the same clock, and each would take the other's
 * writing for its own and replace it. Now they match once in a thousand times. Undefined when `clock` is not a date.
 */
export function clockAfter(clock: string | undefined): string | undefined {
  const ms = clock ? Date.parse(clock) : Number.NaN;
  if (!Number.isFinite(ms)) return undefined;
  return new Date(ms + 1 + Math.floor(Math.random() * MAX_STEP_MS)).toISOString();
}
