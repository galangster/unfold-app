/**
 * The land goes on from the questions into the wait without a cut: one screen
 * leaves it here as it stands, and the next one starts from there. A land left
 * longer ago than a screen change belongs to another series.
 */
import type { PathMoment } from './path-land';

const FRESH_MS = 4000;
let left: { moment: PathMoment; at: number } | null = null;

export function leavePath(moment: PathMoment): void {
  left = { moment, at: Date.now() };
}

export function takePath(): PathMoment | null {
  const found = left;
  left = null;
  return found && Date.now() - found.at < FRESH_MS ? found.moment : null;
}
