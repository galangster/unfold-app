import {
  deriveConversationTitleFromText,
  sentenceCaseTitle,
  type Conversation,
  type CompanionMessage,
} from './companion-chat-store';
import { plainReplyText } from './companion-announcements';
import { englishDate } from './english-date';

const ONE_DAY_MS = 24 * 60 * 60 * 1000;
const ONE_WEEK_MS = 7 * ONE_DAY_MS;

export type DrawerListItem =
  | { type: 'header'; label: string }
  | { type: 'conversation'; conversation: Conversation; excerpt?: SearchExcerpt };

/** The words around a match inside a message. */
export interface SearchExcerpt {
  messageId: string;
  before: string;
  match: string;
  after: string;
}

/** One letter is in nearly every message, so message text joins at two. */
const MESSAGE_QUERY_MIN_CHARS = 2;
/** Little enough before the match that it stays in view on a narrow drawer. */
const EXCERPT_BEFORE_CHARS = 24;
const EXCERPT_AFTER_CHARS = 80;

/** Finger speed, in points a second, that counts as a flick. */
const DRAWER_FLICK_VELOCITY = 500;
/** How far ahead a slower release is projected, in seconds. */
const DRAWER_VELOCITY_PROJECTION = 0.05;

/**
 * Whether the history rests open after the finger lifts. A flick decides by its
 * direction, however short it was. Otherwise the nearer end wins. `shown` runs
 * from 0 (closed) to 1 (open), and `reach` is how far a finger moves for all of it.
 */
export function drawerOpensOnRelease(shown: number, velocityX: number, reach: number): boolean {
  'worklet';
  if (Math.abs(velocityX) > DRAWER_FLICK_VELOCITY) return velocityX > 0;
  return shown * reach + DRAWER_VELOCITY_PROJECTION * velocityX > reach / 2;
}

export function startOfLocalDay(timestamp: number): number {
  const date = new Date(timestamp);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

/** Local midnight offset by whole calendar days. Do not subtract fixed milliseconds. */
export function startOfLocalDayOffset(timestamp: number, dayOffset: number): number {
  const date = new Date(timestamp);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + dayOffset).getTime();
}

export function getFullConversationTitle(conversation: Conversation): string {
  if (conversation.title) {
    const display = sentenceCaseTitle(
      conversation.title,
      (conversation.messages ?? []).filter((message) => message.role === 'user').map((message) => message.content).join('\n'),
    );
    if (display) return display;
  }
  const firstUser = (conversation.messages ?? []).find((message) => message.role === 'user');
  if (firstUser) {
    const derived = deriveConversationTitleFromText(firstUser.content);
    if (derived) return derived;
  }
  return 'New chat';
}

export function getConversationTitle(conversation: Conversation): string {
  const display = getFullConversationTitle(conversation);
  return display.length > 60 ? display.slice(0, 57) + '…' : display;
}

export function formatRelativeDate(timestamp: number, now = Date.now()): string {
  const diff = now - timestamp;

  if (diff < 60_000) return 'Just now';
  if (diff < 3_600_000) {
    return `${Math.max(1, Math.floor(diff / 60_000))}m ago`;
  }
  if (diff < ONE_DAY_MS) {
    return `${Math.floor(diff / 3_600_000)}h ago`;
  }
  if (diff < ONE_WEEK_MS) {
    return `${Math.floor(diff / ONE_DAY_MS)}d ago`;
  }
  return englishDate(new Date(timestamp), {
    month: 'short',
    day: 'numeric',
    ...yearUnlessCurrent(timestamp, now),
  });
}

/** "Dec 14" could be last year's, so another year is always named. */
function yearUnlessCurrent(timestamp: number, now: number): { year?: 'numeric' } {
  return new Date(timestamp).getFullYear() === new Date(now).getFullYear() ? {} : { year: 'numeric' };
}

/** Past the last week, months are the landmarks in a long history. */
function monthLabel(timestamp: number, now: number): string {
  const date = new Date(timestamp);
  const today = new Date(now);
  if (date.getFullYear() === today.getFullYear() && date.getMonth() === today.getMonth()) return 'Earlier this month';
  return englishDate(date, { month: 'long', ...yearUnlessCurrent(timestamp, now) });
}

export function conversationMatchesTitleQuery(
  conversation: Conversation,
  query: string,
): boolean {
  const needle = searchable(query.trim());
  if (!needle) return true;
  return searchable(getFullConversationTitle(conversation)).includes(needle);
}

/** Case and the shape of a quote mark do not matter to a search. */
function searchable(text: string): string {
  return text.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').toLowerCase();
}

// Messages are replaced, never edited in place, so each is read once.
const plainText = new WeakMap<CompanionMessage, string>();
function messageText(message: CompanionMessage): string {
  let text = plainText.get(message);
  if (text === undefined) {
    text = plainReplyText(message.content);
    plainText.set(message, text);
  }
  return text;
}

/** An error row holds the app's own error line unless a reply was cut short. */
const hasOwnWords = (message: CompanionMessage) => message.status !== 'error' || Boolean(message.interrupted);

function excerptAround(text: string, at: number, length: number): Omit<SearchExcerpt, 'messageId'> {
  let start = Math.max(0, at - EXCERPT_BEFORE_CHARS);
  if (start > 0) {
    const space = text.indexOf(' ', start);
    start = space !== -1 && space < at ? space + 1 : at;
  }
  const end = Math.min(text.length, at + length + EXCERPT_AFTER_CHARS);
  return {
    before: (start > 0 ? '…' : '') + text.slice(start, at),
    match: text.slice(at, at + length),
    after: text.slice(at + length, end) + (end < text.length ? '…' : ''),
  };
}

/** The newest message that holds the query, as a line to show under the title. */
export function findMessageExcerpt(conversation: Conversation, query: string): SearchExcerpt | undefined {
  const needle = searchable(query.trim());
  if (needle.length < MESSAGE_QUERY_MIN_CHARS) return undefined;
  const messages = conversation.messages ?? [];
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    if (!hasOwnWords(messages[i])) continue;
    const text = messageText(messages[i]);
    const at = searchable(text).indexOf(needle);
    if (at !== -1) return { messageId: messages[i].id, ...excerptAround(text, at, needle.length) };
  }
  return undefined;
}

/**
 * The history for a search: every conversation whose title or messages hold
 * the query. A title that matches explains itself, so only a match inside a
 * message carries an excerpt.
 */
export function searchHistory(conversations: Conversation[], query: string, now = Date.now()): DrawerListItem[] {
  const excerpts = new Map<string, SearchExcerpt>();
  const found = conversations.filter((conversation) => {
    if (conversationMatchesTitleQuery(conversation, query)) return true;
    const excerpt = findMessageExcerpt(conversation, query);
    if (excerpt) excerpts.set(conversation.id, excerpt);
    return excerpt !== undefined;
  });
  return buildListItems(found, now).map((item) => {
    const excerpt = item.type === 'conversation' ? excerpts.get(item.conversation.id) : undefined;
    return excerpt ? { ...item, excerpt } : item;
  });
}

export function buildListItems(
  conversations: Conversation[],
  now = Date.now(),
): DrawerListItem[] {
  const sorted = [...conversations].sort((a, b) => b.lastMessageAt - a.lastMessageAt);
  const todayStart = startOfLocalDay(now);
  const weekStart = startOfLocalDayOffset(now, -6);

  const starred: Conversation[] = [];
  const today: Conversation[] = [];
  const thisWeek: Conversation[] = [];
  // Newest first, because the conversations are.
  const months = new Map<string, Conversation[]>();

  for (const conversation of sorted) {
    if (conversation.pinned) {
      starred.push(conversation);
      continue;
    }
    const activityDay = startOfLocalDay(conversation.lastMessageAt);
    if (activityDay >= todayStart) today.push(conversation);
    else if (activityDay >= weekStart) thisWeek.push(conversation);
    else {
      const label = monthLabel(conversation.lastMessageAt, now);
      const month = months.get(label);
      if (month) month.push(conversation);
      else months.set(label, [conversation]);
    }
  }

  const items: DrawerListItem[] = [];
  const append = (label: string, group: Conversation[]) => {
    if (group.length === 0) return;
    items.push({ type: 'header', label });
    for (const conversation of group) {
      items.push({ type: 'conversation', conversation });
    }
  };

  append('Starred', starred);
  append('Today', today);
  append('This week', thisWeek);
  months.forEach((group, label) => append(label, group));
  return items;
}
