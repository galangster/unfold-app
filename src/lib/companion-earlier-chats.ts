/** The earlier chats the companion looked at while writing a reply. */
import { companionDayLabel } from './companion-day-label';

export interface EarlierChat {
  conversationId: string;
  /** When the newest message it saw there was sent. */
  at: number;
}

const MAX_EARLIER_CHATS = 4;

/** Reads the server's list. Anything malformed is left out. */
export function readEarlierChats(value: unknown): EarlierChat[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const chats = value.flatMap((item): EarlierChat[] => {
    const { id, at } = (item ?? {}) as { id?: unknown; at?: unknown };
    return typeof id === 'string' && id && typeof at === 'number' && Number.isFinite(at)
      ? [{ conversationId: id, at }]
      : [];
  });
  return chats.length > 0 ? chats.slice(0, MAX_EARLIER_CHATS) : undefined;
}

/**
 * "Looked back at your chat from Sunday". It says what happened, not that the
 * reply leans on it, because a chat can be looked at and turn out not to help.
 */
export function earlierChatLabel(at: number, now: number): string {
  // Zero is always another day, so the label is never left out.
  const day = companionDayLabel(at, 0, now) ?? 'Today';
  return `Looked back at your chat from ${day === 'Today' || day === 'Yesterday' ? day.toLowerCase() : day}`;
}
