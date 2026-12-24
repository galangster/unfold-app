/**
 * Where Today's light stands. It crosses the page as the sun does: low on the
 * left at six in the morning, overhead at noon, low on the right by eight in
 * the evening, and faint through the night.
 */
const RISE = 6;
const SET = 20;

export function dayLight(hour: number): { at: { x: number; y: number }; strength: number } {
  if (hour < RISE || hour >= SET) return { at: { x: 0.5, y: -0.04 }, strength: 0.5 };
  const along = (hour - RISE) / (SET - RISE);
  // 0 at either end of the day, 1 at noon or so.
  const height = Math.sin(along * Math.PI);
  return { at: { x: 0.1 + along * 0.8, y: 0.12 - height * 0.12 }, strength: 0.85 + height * 0.15 };
}
