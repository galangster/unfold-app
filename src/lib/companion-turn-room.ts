/**
 * How much room a reply gets below the message it answers.
 *
 * A message the reader sends goes to the top of the page, and the reply fills
 * the room under it. While it fits there nothing on the page moves, so the
 * reader can read from the first word on while the rest arrives.
 */
import { Spacing } from '@/constants/spacing';

/** Below the newest row. */
export const CHAT_FOOT = Spacing['4'];
/** A message longer than this share of the page shows its end, or the reply would have no room. */
const MOST_OF_THE_PAGE = 0.4;

interface TurnRoom {
  /** The list's height with no keyboard. 0 until it is known. */
  page: number;
  /** What the keyboard takes from it. */
  keyboard: number;
  /** The height of the message that was sent. */
  message: number;
  /** The heights of finished rows between that message and the newest row. */
  between: number;
}

export function roomForReply({ page, keyboard, message, between }: TurnRoom): number {
  const height = page - keyboard;
  if (page <= 0 || height <= 0) return 0;
  return Math.max(0, Math.round(height - CHAT_FOOT - Math.min(message, height * MOST_OF_THE_PAGE) - between));
}
