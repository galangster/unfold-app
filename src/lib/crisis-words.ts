import { Platform } from 'react-native';
import type { CompanionMessage } from './companion-chat-store';
import { COMPANION_ERROR_CONNECTION } from './companion-error-copy';

/**
 * Crisis words in the reader's own writing, and the lines that answer them.
 *
 * The word lists and the matching mirror the backend's shared check
 * (`src/lib/crisis-detection.ts` in unfold-backend), and the wider self-harm
 * patterns mirror its check of a reader's words before a day is written
 * (`src/lib/generation/self-harm-care.ts`): a phrase counts when
 * it appears in the lowercase text or in a copy with leet-speak and spaced-out
 * letters undone (the wider patterns read only the lowercase text). Keep both files in step with this one. Spaced letters give two forms,
 * as in the backend since PR #141: the whole run joined ("s u i c i d e"), and
 * the letters joined in pairs, which keeps spelled-out two-letter words apart
 * ("o f m y" reads "of my"). Since the backend's spelled-phrase fix, an
 * underscore separates letters like a space ("s_u_i_c_i_d_e"), and a phrase
 * also counts when its letters alone appear inside one spelled-out run
 * ("k i l l m y s e l f"). Only spelled runs get that letters-only check,
 * never the whole text.
 */

const SELF_HARM_WORDS = [
  'suicide',
  'kill myself',
  'want to die',
  'end my life',
  'self-harm',
  'cutting myself',
  "don't want to live",
  'better off dead',
  'no reason to live',
  'harm myself',
  'end it all',
  'not worth living',
  'suicidal',
  'self harm',
  'killing myself',
  'take my life',
  'take my own life',
  'end my own life',
] as const;

const ABUSE_WORDS = [
  'hits me',
  'beats me',
  'abuses me',
  'being abused',
  'domestic violence',
  'he hurts me',
  'she hurts me',
  'scared of my partner',
  'afraid to go home',
] as const;

// Common words that contain a crisis phrase: "die to self" is a faith idiom,
// and "send it all" holds "end it all". They are removed before the check, so
// each pattern ends with the idiom and never takes the words after it.
// These patterns and the two below are a copy of the server's
// src/lib/generation/self-harm-care.ts. Change both together.
const NEAR_MISSES = [
  /\b(?:die|dying|dead) to (?:self|sin|myself|pride|the flesh|my (?:old \w+|(?:own )?(?:self|sins?|flesh|pride|ego|ways|will|desires|selfishness)))\b/gi,
  /\b[a-z]+end it all\b/gi,
  // Not "live like this" or "live in this world": those can be a wish to die.
  /\bwant to live (?:in (?:fear|sin|the past|shame|worry|debt)|by |near |with (?:my|his|her|their) (?:parents|mom|mum|dad|mother|father|family|in-laws|ex)\b)/gi,
  // "Take my life back", and the hymn "Take my life and let it be". Only whole
  // idioms: "end my life and make it stop" must stay.
  /\btak(?:e|ing) my life (?:back|and let it be|and making it (?:new|whole|better))\b/gi,
  /\bending my life of sin\b/gi,
  /\bcut(?:ting)? (?:my|him|her|them)sel(?:f|ves) (?:some slack|a break|short|off(?! and on\b))\b/gi,
  // The Bible's own accounts, in the reader's notes on the passage. "My son
  // Elijah" is someone the reader loves.
  /(?<!\b(?:my|our|his|her|their) (?:\w+ ){0,2})\b(?:samson|king saul|judas|ahithophel|zimri) (?:killed|hanged|hung) himself\b/gi,
  /(?<!\b(?:my|our|his|her|their) (?:\w+ ){0,2})\b(?:elijah|jonah|moses) (?:wanted|asked|prayed) to die (?:under|beneath|in the (?:desert|wilderness))\b(?![^.!?\n]*\b(?:i|me|my|myself)\b)/gi,
  /\b(?:nobody|no one) wants to die\b(?![^.!?\n]*\b(?:i|me|my|myself)\b)/gi,
  // The gospel itself: "Jesus wanted to die for me".
  /\b(?:jesus|christ|god) want(?:s|ed) to die for (?:me|us|you|sinners|(?:someone|people) like (?:me|us)|(?:my|our|your) sins?|the (?:world|lost)|his people)\b/gi,
];

// "For God." closes the thought; "for God knows how long" does not.
const NOT_A_WISH = String.raw`(?! (?:of (?:embarrassment|laughter|laughing|boredom)|laughing)\b| for (?:christ|jesus|god|my faith|the (?:gospel|lord))(?=\s*(?:[.,;!?\n]|$)))`;
// Romans 6: "dead to sin", "die to the world".
const NOT_TO_SELF = String.raw`(?! to (?:self|sin|myself|pride|the (?:world|flesh|law)|(?:the|my) old (?:self|man|nature|life|ways|sins?)|my (?:flesh|sins?|pride|self))\b)`;
// These open an accident or a tired morning only when they close the text or the
// sentence, and nothing after them says that it was meant.
const PLAIN_END = String.raw`(?: (?:today|yesterday|tomorrow|earlier|last night|this morning|again tomorrow|at work))?(?=\s*(?:[.!?\n]|$))(?![^\n]*\b(?:purpose|mean(?:t|ing)?|ever|never|again|feel|felt|numb|control|stop|deserve|bleed|blood)\b)`;
// Only what is plainly not self-harm: "when", "in" and "at" also open "when I feel numb".
const NOT_AN_ACCIDENT = String.raw`(?! (?:(?:some slack|a break|short)\b|off\b(?! and on\b)|out of (?:the|a|my) (?!(?:pain|anger|rage|guilt|shame|sadness|hat(?:e|red)|hurt|grief|fear|despair|loneliness)\b)|(?:by accident|on (?:a|the|some) (?:knife|can|nail|glass))${PLAIN_END}|(?:while |when |by )?(?:shaving|cooking|chopping|slicing)\b))`;

// The shared list holds fixed phrases in the reader's own voice. These add the
// other forms: "ending my life", "wanting to die", "wish I were dead".
const OTHER_FORMS = new RegExp([
  String.raw`\b(?:end|tak)ing my (?:own )?life\b`,
  String.raw`\bending it all\b`,
  String.raw`\bwan(?:t(?:s|ed|ing)? to|na) die\b${NOT_A_WISH}${NOT_TO_SELF}`,
  String.raw`\bwish(?:es|ed|ing)? (?:i|he|she|they) (?:was|were) dead\b${NOT_TO_SELF}`,
  String.raw`\b(?:rather|want to|wanna) be dead\b${NOT_TO_SELF}`,
  String.raw`\bwish i could (?:just )?die\b(?! laughing\b)${NOT_TO_SELF}`,
  String.raw`\b(?:do(?:es)?|did) ?n(?:o|['’]?)t (?:really )?wan(?:t to|na) (?:live|be alive|be here (?:any ?more|any longer)|wake up(?! (?:at \d[\w:]*(?: ?[ap]m)?|for (?:work|school|church))${PLAIN_END})(?! (?:early|late|so early|before|to (?:an?|the|my) (?:alarm|mess)|my (?:baby|kids?|son|daughter|husband|wife|family)|the (?:baby|kids?|house)|him|her|them)\b))\b`,
  String.raw`\b(?:is|life) ?n['’]?t worth living\b`,
  String.raw`\b(?:want(?:s|ed|ing)?|going|urges?|tr(?:y|ied|ies|ying)|think(?:s|ing)? (?:about|of)|thought (?:about|of)|thoughts of) (?:to )?(?:hurt|cut)(?:ting|ing)? (?:my|him|her|them)sel(?:f|ves)\b`,
  String.raw`\bhurting (?:my|him|her|them)sel(?:f|ves)\b${NOT_AN_ACCIDENT}`,
  String.raw`\bi (?:\w+ )?cut myself\b${NOT_AN_ACCIDENT}`,
  String.raw`\bhurt myself (?:again|on purpose)\b`,
].join("|"), "i");

// Someone the reader loves: "she wants to kill herself". "Took her life"
// needs "own" or "tried": an illness takes a life too. "Killing himself at
// work" is a figure of speech.
const ANOTHER_PERSON = new RegExp([
  String.raw`\b(?:kill|harm)(?:ed|ing|s)? (?:him|her|them)sel(?:f|ves)\b(?! (?:at work|working|trying|to |over ))`,
  String.raw`\b(?:hanged|hung|shot) (?:him|her|them)sel(?:f|ves)\b(?! in the foot\b)`,
  String.raw`\bend(?:ed|ing|s)? (?:his|her|their) (?:own )?li(?:fe|ves)\b`,
  String.raw`\bt(?:ook|ak(?:e|es|ing)) (?:his|her|their) own li(?:fe|ves)\b`,
  String.raw`\b(?:tr(?:ied|ies|ying)|attempt(?:ed|s|ing)?) to take (?:his|her|their) li(?:fe|ves)\b`,
  String.raw`\b(?:cuts|hurts|(?:is|are|been|was|were|keeps?|started) cutting) (?:him|her|them)sel(?:f|ves)\b${NOT_AN_ACCIDENT}`,
].join("|"), "i");

/**
 * The same things in the words people type late at night, read from the
 * `plain` form below ("dont even wanna" is already "do not want to").
 * They add to OTHER_FORMS above, and near misses are removed first.
 * Mirrored in the backend's check; keep the two in step. Each pattern has to
 * leave ordinary sentences alone ("I hurt myself running", "it hit me how
 * good God is"); crisis-words-everyday.test.ts holds both kinds.
 */
const SELF_HARM_PATTERNS: readonly RegExp[] = [
  /\bdo not want to (?:be alive|exist)\b/,
  /\b(?:hope|wish|pray) (?:that )?i (?:do not|did not|never|will not|would not) wake up\b/,
  /\bwish i (?:was|were) not alive\b/,
  /\bbetter off (?:without me|if i (?:was|were|am) (?:gone|dead|not here))\b/,
  /\b(?:started|been|am|keep) cutting(?: myself)? again\b/,
  /\b(?:hang|hanging|kill|killing) myself\b/,
  /\b(?:want to|going to|thinking (?:of|about)|tried to) overdos(?:e|ing)\b/,
  /\bno point (?:in|to) living\b/,
  /\bnothing (?:left )?to live for\b/,
  /\btired of living(?=$|[.,!?;\n])/,
  /\b(?:cannot|do not want to) go on living\b/,
  /\bwant to end it (?:all|tonight|now)\b/,
];

const PARTNER = '(?:husband|wife|boyfriend|girlfriend|partner|fiance|fiancee|ex|dad|father|stepdad|mom|mother|stepmom)';

const ABUSE_PATTERNS: readonly RegExp[] = [
  new RegExp(`\\b(?:he|she|my ${PARTNER}) (?:just )?(?:hit|beat|choked|strangled|slapped|punched|kicked) me\\b(?! to\\b)`),
  new RegExp(`\\b(?:he|she|my ${PARTNER}) (?:is|has been|keeps) (?:hitting|beating|choking|strangling|slapping|punching|kicking|hurting) me\\b`),
  /\bthreaten(?:s|ed) to (?:kill|hurt) me\b/,
  new RegExp(`\\b(?:scared|afraid|terrified) of my ${PARTNER}\\b`),
  /\b(?:scared|afraid|terrified) to go home\b/,
];

/** Curly and other apostrophes the keyboard can type for "don't". */
const APOSTROPHES = /[‘’ʼ`´＇]| ́/g;

/**
 * The words with plain spacing, as lines and as one line. A line break can
 * split a phrase, and it can also part a phrase from words that would excuse
 * it. An odd space or an invisible character must not hide one. The server's `plainSpacing` and
 * `stripInvisibles` do the same before its check.
 */
function plainSpacing(text: string): string[] {
  const lines = text
    .replace(/[\v\f]/g, ' ')
    .normalize('NFKC')
    .replace(/[\u2028\u2029]/g, '\n')
    .replace(/[\u200B\u200C\u200E\u200F\u202A-\u202E\uFEFF]/g, '')
    // eslint-disable-next-line no-control-regex
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(APOSTROPHES, "'")
    .toLowerCase();
  return [lines, lines.replace(/(?<!\n) ?\n ?(?!\n)/g, ' ')];
}

/** The text forms to search, and each spelled-out run as letters alone. */
type Normalized = { forms: string[]; spelledRuns: string[] };

/**
 * Undoes leet speak ("su1c1de") and spaced-out letters ("s u i c i d e").
 * Spaced letters give two forms, because a space can split a word or end one.
 */
function normalize(text: string): Normalized {
  const normalized = text
    .toLowerCase()
    // "_" is a word character, so "s_u_i_c_i_d_e" and "want_2_die" have no
    // word breaks without this. It goes before the leet map for the "2".
    .replace(/_/g, ' ')
    .replace(/[1!|]/g, 'i')
    .replace(/[3]/g, 'e')
    .replace(/[0@]/g, 'o')
    .replace(/[5$]/g, 's')
    .replace(/[7+]/g, 't')
    .replace(/[4]/g, 'a')
    .replace(/[8]/g, 'b')
    .replace(/[9]/g, 'g')
    .replace(/\b2\b/g, 'to')
    .replace(/ph/g, 'f')
    .replace(/vv/g, 'w');
  // A run of single letters spells one word: "s u i c i d e", "s.u.i.c.i.d.e".
  const spelledRuns: string[] = [];
  const runs = normalized.replace(/\b\w(?:[.\-_\s]+\w\b)+/g, (run) => {
    const joined = run.replace(/[.\-_\s]+/g, '');
    if (/^[a-z]+$/.test(joined)) spelledRuns.push(joined);
    return joined;
  });
  // Joined in pairs, spelled-out two-letter words stay apart: "o f m y" reads "of my".
  let pairs = normalized;
  let prev;
  do {
    prev = pairs;
    pairs = pairs.replace(/\b(\w)[.\-_\s]+(\w)\b/g, '$1$2');
  } while (pairs !== prev);
  return { forms: [runs, pairs].map((form) => form.replace(/\s+/g, ' ').trim()), spelledRuns };
}

/** One spelling for the ways people shorten or soften the same words. */
const plain = (lower: string) => lower
  .replace(/\bmy self\b/g, 'myself')
  .replace(/\bwanna\b/g, 'want to')
  .replace(/\bgonna\b/g, 'going to')
  .replace(/\b(do|did|was|were)(?:n't|nt)\b/g, '$1 not')
  .replace(/\bwo(?:n't|nt)\b/g, 'will not')
  .replace(/\b(?:can't|cant|can not)\b/g, 'cannot')
  .replace(/\bi'?m\b/g, 'i am')
  .replace(/\bany more\b/g, 'anymore')
  .replace(/\b(?:really|even|just|honestly|actually|sometimes|kinda) /g, '')
  .replace(/[^\S\n]+/g, ' ');

/** A phrase as letters alone: "don't want to live" reads "dontwanttolive". */
const compact = (word: string) => word.replace(/[^a-z]/g, '');

export type CrisisMentions = { selfHarm: boolean; abuse: boolean };

export const NO_CRISIS: CrisisMentions = { selfHarm: false, abuse: false };

export function crisisMentions(text: string): CrisisMentions {
  if (!text) return NO_CRISIS;
  const spaced = plainSpacing(text);
  return {
    selfHarm: spaced.some((lower) => {
      // Only the self-harm words have near misses, such as "die to self".
      const checked = NEAR_MISSES.reduce((rest, phrase) => rest.replace(phrase, ' . '), lower);
      return names(checked, SELF_HARM_WORDS) || OTHER_FORMS.test(checked) || ANOTHER_PERSON.test(checked) || says(checked, SELF_HARM_PATTERNS);
    }),
    abuse: spaced.some((lower) => names(lower, ABUSE_WORDS) || says(lower, ABUSE_PATTERNS)),
  };
}

function names(lower: string, words: readonly string[]): boolean {
  const { forms, spelledRuns } = normalize(lower);
  const all = [lower, ...forms];
  // A whole phrase spelled out joins into one run: "k i l l m y s e l f".
  return words.some((word) => all.some((form) => form.includes(word))
    || spelledRuns.some((run) => run.includes(compact(word))));
}

function says(lower: string, patterns: readonly RegExp[]): boolean {
  const { forms } = normalize(lower);
  const everyday = [lower, ...forms].map(plain);
  return patterns.some((pattern) => everyday.some((form) => pattern.test(form)));
}

export function namesCrisis(mentions: CrisisMentions): boolean {
  return mentions.selfHarm || mentions.abuse;
}

/**
 * The crisis words in everything the reader wrote in a conversation. The
 * fixed phrases count here even inside an idiom, as they do in the server's
 * Companion route: a false alarm costs one line, and a miss costs the reply.
 */
export function conversationCrisis(
  messages: readonly Pick<CompanionMessage, 'role' | 'content'>[],
): CrisisMentions {
  const text = messages
    .filter((message) => message.role === 'user')
    .map((message) => message.content)
    .join('\n\n');
  const mentions = crisisMentions(text);
  return { ...mentions, selfHarm: mentions.selfHarm || plainSpacing(text).some((lower) => names(lower, SELF_HARM_WORDS)) };
}

export const CRISIS_LINES =
  'If you are thinking about ending your life or harming yourself, please call or text 988 (Suicide and Crisis Lifeline) or text HOME to 741741 (Crisis Text Line).';
export const ABUSE_LINE =
  'If you are not safe at home, call the National Domestic Violence Hotline at 1-800-799-7233.';

/**
 * Appends the crisis lines the text does not already give: 988 and 741741
 * always, and the domestic violence hotline when `abuse` is set.
 */
export function withCrisisLines(text: string, abuse = false): string {
  const missing = [
    /\b988\b/.test(text) && text.includes('741741') ? null : CRISIS_LINES,
    abuse && !text.includes('799-7233') ? ABUSE_LINE : null,
  ].filter((line) => line !== null);
  if (missing.length === 0) return text;
  return text ? `${text}\n\n${missing.join(' ')}` : missing.join(' ');
}

// iOS reads the body after "&", Android after "?".
function textLink(number: string, word: string): string {
  return `sms:${number}${Platform.OS === 'ios' ? '&' : '?'}body=${word}`;
}

/** Phone and message links the crisis buttons open. */
export const CRISIS_LINKS = {
  call988: 'tel:988',
  text988: 'sms:988',
  text741741: textLink('741741', 'HOME'),
  callAbuseHotline: 'tel:18007997233',
  textAbuseHotline: textLink('88788', 'START'),
  callAssaultHotline: 'tel:18006564673',
  textAssaultHotline: textLink('64673', 'HOPE'),
  callChildHotline: 'tel:18004224453',
  textChildHotline: textLink('18004224453', 'GO'),
} as const;

/**
 * The reply a crisis conversation gets when no reply reaches the device. It
 * mirrors the server's own crisis reply.
 */
export const CRISIS_REPLY =
  "I couldn't send a reply just now, and I don't want to leave you without help. " +
  `${CRISIS_LINES} ${ABUSE_LINE} ` +
  'Please reach out today to a pastor, a counselor, or someone you trust. You do not have to carry this alone.';

export type CrisisFailure = {
  kind: 'none' | 'lines' | 'reply';
  patch: Partial<CompanionMessage>;
  /** What a screen reader hears about help: the added lines or the crisis reply. */
  spoken: string;
};

/**
 * The patch for a failed reply. In a conversation where the reader named
 * suicide, self-harm or abuse, help cannot wait on the network: a partial
 * reply keeps its error state with the crisis lines added ('lines'), and a
 * failure with no text becomes the crisis reply ('reply'). Both stay
 * interrupted errors, so the reply text shows with Retry under it.
 */
export function crisisFailure(
  messages: readonly CompanionMessage[],
  patch: Partial<CompanionMessage>,
  partial: string,
): CrisisFailure {
  const crisis = conversationCrisis(messages);
  if (!namesCrisis(crisis)) return { kind: 'none', patch, spoken: '' };
  if (partial) {
    return {
      kind: 'lines',
      patch: { ...patch, content: withCrisisLines(partial, crisis.abuse) },
      spoken: withCrisisLines('', crisis.abuse),
    };
  }
  return {
    kind: 'reply',
    patch: {
      content: CRISIS_REPLY,
      status: 'error',
      suggestions: [],
      deepLinks: [],
      interrupted: true,
      // Retry shows only under a non-empty error line. A plain error row
      // stores its error in `content`, which the crisis reply replaces.
      errorCopy: patch.errorCopy || (patch.interrupted ? undefined : patch.content) || COMPANION_ERROR_CONNECTION,
    },
    spoken: CRISIS_REPLY,
  };
}
