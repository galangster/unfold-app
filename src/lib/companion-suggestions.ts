/**
 * The suggestion chips under a finished companion reply.
 *
 * The server sends a list with every finished reply, and an empty list is a
 * decision, not a gap: a refused turn and the server's crisis reply carry
 * none. The app used to swap every empty list for the same three chips, so a
 * reader in crisis saw "How do I apply this?" under the 988 reply.
 *
 * When the model gives no list, today's server sends that same fixed trio
 * itself. The app reads the trio as no list, so the trio never shows with
 * either server. A reply with no list (the trio, or a frame without the
 * field) borrows chips from a seeded bag, so the same three do not follow
 * every such reply.
 */
import { drawConsecutive } from '@/lib/variation-bag';

/**
 * Chips for a reply that arrived without a list. They are the reader's own
 * words when tapped, and they have to fit under any reply.
 *
 * Keep the length one that drawsStayApart accepts at three a reply (twelve
 * or more, in threes), so two consecutive replies never share a chip.
 */
export const FALLBACK_SUGGESTIONS = [
  'Tell me more',
  'Go a little deeper',
  'Say that another way',
  'Show me a verse for this',
  'Help me pray about this',
  'What would this look like today?',
  'Give me one small step',
  'What does this ask of me?',
  'Where do I start?',
  'What matters most here?',
  'Where is God in this?',
  'Help me think this through',
] as const;

export const FALLBACK_SUGGESTIONS_PER_REPLY = 3;

/** A list as a key that ignores order and edge spaces. */
const chipsKey = (chips: readonly string[]) => JSON.stringify(chips.map((chip) => chip.trim()).sort());

/** The chips today's server sends in place of a list the model did not give. */
const SERVER_FALLBACK_TRIO = chipsKey(['Tell me more', 'How do I apply this?', 'Help me with a prayer']);

/**
 * The list a reply carried: undefined when the field is absent or not a
 * list, or when it is exactly the server's fixed trio, in any order.
 * Otherwise its non-blank strings. An empty result stays empty.
 */
export function readSuggestionList(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const list = value.filter((item): item is string => typeof item === 'string' && item.trim() !== '');
  return chipsKey(list) === SERVER_FALLBACK_TRIO ? undefined : list;
}

/** A word for reaching a line, in any form: "call", "calling", "texted", "contact", "reach". */
const REACH = String.raw`\b(?:call|text|dial|phone|chat|contact|reach)\w*`;

const TEXT_LINE_NUMBER = /\b741[- ]?741\b/;
const ABUSE_HOTLINE_NUMBER = /\b799[- .]?(?:7233|safe)\b/i;
const ABUSE_TEXT_NUMBER = /\b88788\b/;
const ASSAULT_HOTLINE_NUMBER = /\b656[- .]?(?:4673|hope)\b/i;
const ASSAULT_TEXT_NUMBER = /\b64673\b/;
const CHILD_HOTLINE_NUMBER = /\b422[- .]?4453\b|\b4[- ]?a[- ]?child\b/i;

/**
 * Crisis lines as a reply can give them, matched loosely on purpose: hiding
 * chips under a reply that did not need it costs little, and a chip under a
 * crisis answer is the harm this module exists to stop.
 *
 * - 988 or 911 with a way to reach it in the same sentence, on either side:
 *   "call 911", "Since 988 answers all night, please call." A year cue does
 *   not excuse it.
 * - 988 near "suicide" or "crisis", in either order.
 * - Every other 988, in any wording ("988 is still there", 988lifeline.org),
 *   unless a year cue sits next to it: in, year, around or circa before it,
 *   "of" after a time word ("the summer of 988"), or AD, CE or BC after it.
 *   A bare "of" is no cue: "the support of 988" counts.
 * - A lifeline, hotline, helpline or crisis line by name, plural too, and
 *   inside an address (thehotline.org). The metaphor counts too.
 * - The numbers: 741741 for the Crisis Text Line; 799-7233, 799-SAFE and
 *   88788 for the domestic violence hotline; 656-4673, 656-HOPE and 64673
 *   for the sexual assault hotline; 422-4453 and 4-A-CHILD for the child
 *   abuse hotline; 273-8255 and 273-TALK, the old
 *   Lifeline number. Any dash or a space may sit inside them.
 */
const CRISIS_LINES: readonly RegExp[] = [
  /\b988\b[^.!?]{0,40}\b(?:suicid|crisis)|\b(?:suicid\w*|crisis)\b[^.!?]{0,40}\b988\b/i,
  new RegExp(String.raw`${REACH}\b[^.!?]{0,60}\b(?:988|911)\b`, 'i'),
  new RegExp(String.raw`\b(?:988|911)\b[^.!?]{0,60}${REACH}`, 'i'),
  /(?:life|hot|help)lines?\b|\bcrisis (?:text )?lines?\b/i,
  TEXT_LINE_NUMBER,
  ABUSE_TEXT_NUMBER,
  ABUSE_HOTLINE_NUMBER,
  ASSAULT_HOTLINE_NUMBER,
  ASSAULT_TEXT_NUMBER,
  CHILD_HOTLINE_NUMBER,
  /\b273[- .]?(?:8255|talk)\b/i,
];

/** Every 988 that is not part of a longer number: "1988", "988,000" and "9.88" do not count. */
const NINE_EIGHT_EIGHT = /(^|\D)988(?!\d|[.,]\d)/g;
/** The words right before a year: "in 988", "the year 988", "circa 988", "the summer of 988". */
const YEAR_BEFORE =
  /\b(?:in|year|around|circa|c\.|(?:year|summer|winter|spring|autumn|fall|end|beginning|start|middle|century) of)\s+$/i;
/** An era right after a year: "988 AD", "988 CE", "988 B.C." */
const YEAR_AFTER = /^\s*(?:A\.?D|C\.?E|B\.?C\.?E?)\b/;

/**
 * The reply as the patterns read it: every dash as "-", "U.S." without its
 * periods, and line breaks as spaces, so none of them breaks a match.
 */
function crisisReadable(text: string): string {
  return text.replace(/[‐-―−]/g, '-').replace(/\bU\.S\./g, 'US').replace(/\s+/g, ' ');
}

function namesNineEightEight(text: string): boolean {
  for (const match of text.matchAll(NINE_EIGHT_EIGHT)) {
    const at = (match.index ?? 0) + match[1].length;
    if (!YEAR_BEFORE.test(text.slice(0, at)) && !YEAR_AFTER.test(text.slice(at + 3))) return true;
  }
  return false;
}

/**
 * Whether a reply gives the reader a crisis line. The server sends no chips
 * with its own crisis reply, but a crisis answer the model wrote can still
 * carry them. No chip belongs under a reply that sends the reader to 988.
 */
export function sharesCrisisLine(text: string): boolean {
  const readable = crisisReadable(text);
  return namesNineEightEight(readable) || CRISIS_LINES.some((pattern) => pattern.test(readable));
}

/** The lines a reply gives by number, so each can have a button that opens it. */
export function crisisLinesIn(text: string): {
  lifeline: boolean;
  textLine: boolean;
  abuseHotline: boolean;
  abuseText: boolean;
  assaultHotline: boolean;
  assaultText: boolean;
  childHotline: boolean;
} {
  const readable = crisisReadable(text);
  return {
    lifeline: namesNineEightEight(readable),
    textLine: TEXT_LINE_NUMBER.test(readable),
    abuseHotline: ABUSE_HOTLINE_NUMBER.test(readable),
    abuseText: ABUSE_TEXT_NUMBER.test(readable),
    assaultHotline: ASSAULT_HOTLINE_NUMBER.test(readable),
    assaultText: ASSAULT_TEXT_NUMBER.test(readable),
    childHotline: CHILD_HOTLINE_NUMBER.test(readable),
  };
}

/**
 * Where a reply without a list draws its chips: the install seed, the
 * conversation (each one is its own sequence), and the reply's place among
 * that conversation's replies.
 */
export interface FallbackChipDraw {
  seed: string;
  conversationId: string;
  replyIndex: number;
}

/**
 * Three fallback chips for one reply. Deterministic in the draw: the same
 * reply always shows the same chips, and consecutive replies share none.
 */
export function fallbackSuggestions({ seed, conversationId, replyIndex }: FallbackChipDraw): string[] {
  return drawConsecutive(
    FALLBACK_SUGGESTIONS,
    { seed, dayIndex: replyIndex },
    `companion-chips|${conversationId}`,
    FALLBACK_SUGGESTIONS_PER_REPLY,
  );
}

/**
 * The chips to show under a finished reply.
 *
 * - A reply that gives a crisis line shows none, whatever the server sent.
 * - A list the server sent is final, an empty one included.
 * - Only a reply with no list draws from the fallback pool. `sent` comes
 *   from readSuggestionList, which reads the server's fixed trio as no list.
 */
export function replySuggestions(
  sent: readonly string[] | undefined,
  replyText: string,
  fallback: FallbackChipDraw,
): string[] {
  if (sharesCrisisLine(replyText)) return [];
  if (sent) return [...sent];
  return fallbackSuggestions(fallback);
}

/** The parts of a stored turn that decide its chips. */
interface StoredTurn {
  role: 'user' | 'companion';
  status?: string;
  content: string;
  suggestions?: readonly string[];
}

const NO_CHIPS: readonly string[] = [];

/**
 * The chips for a conversation as it stands: those stored with its newest
 * turn, when that is a finished reply. They come back with the conversation
 * after a switch or a relaunch.
 *
 * Replies stored by older versions kept whatever the server sent, so the
 * crisis check and the fixed trio are read again here.
 */
export function suggestionsForConversation(messages: readonly StoredTurn[]): readonly string[] {
  const last = messages[messages.length - 1];
  if (last?.role !== 'companion' || last.status !== 'complete') return NO_CHIPS;
  if (sharesCrisisLine(last.content)) return NO_CHIPS;
  return readSuggestionList(last.suggestions) ?? NO_CHIPS;
}
