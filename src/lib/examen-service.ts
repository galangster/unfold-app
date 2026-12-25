/**
 * Examen Prayer Service
 *
 * Generates a personalized 5-movement Ignatian Examen prayer based on
 * the user's day, devotional theme, midday check-in data, and situation.
 *
 * Calls the Railway backend which uses Sonnet for
 * cost-effective generation (~$0.0007/prayer).
 *
 * The five movements:
 *   1. Gratitude — What am I thankful for today?
 *   2. Presence  — Where did I sense God today?
 *   3. Honesty   — What challenged me?
 *   4. Turning   — Where do I need grace?
 *   5. Hope      — What am I looking forward to?
 */

import { MMKV } from 'react-native-mmkv';
import { logger } from '@/lib/logger';
import { PERSONA_FULL } from '@/constants/persona';
import { getBackendCandidates, getAuthHeaders, sanitizeForPrompt } from '@/lib/api-config';
import { authenticatedFetch } from './device-credential';
import { checkRateLimit, incrementRateLimit } from '@/lib/rate-limit';
import { getSharedEncryptionKey } from '@/lib/mmkv-storage';
import { SONNET_REQUEST_MODEL } from './ai-model';
import { countWords, endsSentence, trimTrailing } from '@/lib/bridge-text';
import { copyVariationFor } from '@/lib/copy-variation';
import { localDayKey } from '@/lib/home-devotional-state';
import { avoidList, isString, openingWords, promptHistory } from '@/lib/prompt-history';
import { examenShapeFor, type ExamenShape } from '@/lib/prompt-variety';

// ---------------------------------------------------------------------------
// MMKV cache instance
// ---------------------------------------------------------------------------
const examenEncKey = getSharedEncryptionKey();
const examenCache = examenEncKey
  ? new MMKV({ id: 'unfold-examen-cache', encryptionKey: examenEncKey })
  : new MMKV({ id: 'unfold-examen-cache' });

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/**
 * No name: the examen is the reader's own prayer, and a name in the request
 * is a name the model can slip into it.
 */
export interface ExamenInput {
  todayTheme: string;
  todayScripture: string;
  middayCheckIn?: {
    mood: number;
    moodLabel: string;
    chipAnswer?: string;
    freeText?: string;
  };
  currentSituation: string;
  /** A prayer of their own that is still open. The fourth movement hands it over for the night. */
  openPrayer?: string;
}

export interface ExamenMovement {
  title: string;
  prayer: string;
}

export interface ExamenPrayer {
  movements: ExamenMovement[];
  totalWordCount: number;
  /** The line the evening screen prints under the prayer, drawn for its day. Null is a night with no line. */
  closingLine: string | null;
  /** What the day looked like when it was written (`basisOf`). */
  basis?: string;
  /** The reader's own prayer that its fourth movement hands over. */
  carries?: string;
}

// ---------------------------------------------------------------------------
// Cache helpers
// ---------------------------------------------------------------------------

const KEY = 'examen_';

/**
 * `day` is the reader's local day (`localDayKey`). Keys carried the UTC date
 * before 2026-10-16, so a reader in the Americas could get a second examen
 * on one local evening once UTC rolled over.
 */
function buildCacheKey(
  devotionalId: string,
  dayNumber: number,
  day: string
): string {
  return `${KEY}${devotionalId}_${dayNumber}_${day}`;
}

/**
 * A cached examen, or null when the entry is unreadable or is not one this
 * build writes: five movements and a closing line, null for a night with no
 * line. Every key carries the local day since closingLine was added, so no
 * entry from before it is ever read.
 */
function parseCachedExamen(raw: string): ExamenPrayer | null {
  try {
    const parsed = JSON.parse(raw) as Partial<ExamenPrayer>;
    if (!Array.isArray(parsed.movements) || parsed.movements.length !== 5) return null;
    if (parsed.closingLine !== null && typeof parsed.closingLine !== 'string') return null;
    return parsed as ExamenPrayer;
  } catch {
    return null;
  }
}

/**
 * Everything of the day that a prayer is written from. A prayer can be written
 * hours before the evening, so one from before the afternoon's check-in is
 * written again.
 */
function basisOf(input: ExamenInput): string {
  const { todayTheme, todayScripture, middayCheckIn, currentSituation, openPrayer } = input;
  return JSON.stringify([
    todayTheme, todayScripture, currentSituation, openPrayer ?? '',
    middayCheckIn?.mood ?? '', middayCheckIn?.chipAnswer ?? '', middayCheckIn?.freeText ?? '',
  ]);
}

function getCachedExamen(cacheKey: string): ExamenPrayer | null {
  try {
    const raw = examenCache.getString(cacheKey);
    if (!raw) return null;
    const parsed = parseCachedExamen(raw);
    if (parsed) {
      logger.log(`[Examen] Cache hit for ${cacheKey}`);
      return parsed;
    }
  } catch {
    // An unreadable entry is treated like a bad one.
  }
  examenCache.delete(cacheKey);
  return null;
}

/** What one examen leaves in the history: the first few words and the title of each movement. */
interface ExamenLines {
  openings: string[];
  titles: string[];
}

function isExamenLines(value: unknown): value is ExamenLines {
  const lines = value as Partial<ExamenLines> | null;
  return (
    !!lines &&
    Array.isArray(lines.openings) &&
    lines.openings.every(isString) &&
    Array.isArray(lines.titles) &&
    lines.titles.every(isString)
  );
}

/**
 * The openings and titles of the reader's newest examens, newest first. No
 * earlier examen was ever sent before 2026-10-16, so nothing stopped the
 * model from opening the same way every night.
 */
const recentExamens = promptHistory(examenCache, 'recent_examen_lines', 7, isExamenLines);

function setCachedExamen(cacheKey: string, prayer: ExamenPrayer, day: string): void {
  try {
    // Earlier evenings are over, and may hold a prayer that has since been deleted.
    for (const key of examenCache.getAllKeys()) if (key.startsWith(KEY) && !key.endsWith(day)) examenCache.delete(key);
    examenCache.set(cacheKey, JSON.stringify(prayer));
    logger.log(`[Examen] Cached result for ${cacheKey}`);
  } catch (error) {
    logger.warn('[Examen] Failed to write cache', error);
    return;
  }
  // A later request may be written after their prayer was answered, deleted or locked away, so nothing of it is kept to send.
  if (prayer.carries) return;
  recentExamens.record({
    openings: prayer.movements.map((movement) => openingWords(movement.prayer)),
    titles: prayer.movements.map((movement) => movement.title),
  });
}

// ---------------------------------------------------------------------------
// Network request with backend fallback
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Examen prompt — sent to the generic /api/generate/go-deeper endpoint
// ---------------------------------------------------------------------------

// Each movement used to come with a quoted opener ("Lord, I thank you
// for...", "I felt you near when...", "I confess that...", "I release...",
// "Tomorrow, I trust that...") under the same five titles every night, and
// the model prayed those words back verbatim. Each movement now says what it
// does, the model writes a fresh title, and the request names tonight's close
// and the openings of recent examens.
const EXAMEN_SYSTEM_PROMPT = `${PERSONA_FULL}

WHAT YOU'RE DOING: Writing a personalized evening Examen prayer for someone to pray aloud or silently.

Generate a 5-movement evening prayer in FIRST PERSON: the user is speaking directly to God. Use "I" and "we". In the prayer, "you" always means God, never the user. These are words the user prays, not instructions about how to pray. Think Common Prayer by Shane Claiborne: liturgical, intimate, honest.

CRITICAL: Each movement MUST be one to three short sentences, no more than 28 words. The app shows one at a time, large, on a dark page before sleep. Be plain, quiet and intimate. Do NOT write long paragraphs.

The 5 movements, in this order. Each line says what the movement does, not how it begins:
1. GRATITUDE: thank God for one or two specific gifts from today, woven into their devotional theme.
2. PRESENCE: name where God was near today, or was at work without being noticed.
3. HONESTY: name what was hard today, plainly and without shame.
4. TURNING: set down what they are carrying, and ask for grace.
5. HOPE: look toward tomorrow with trust and some light.

OPENINGS:
- Begin each movement in a different way. No two movements start with the same word.
- Ways to begin include a name for God, a plain detail from the day, a short question to God, a statement of fact, or the middle of a thought.
- Never begin a movement with an opening listed under RECENT OPENINGS in the request, or with a close variant of one.

TITLES:
- Each title names one small thing the person could hold in their hand and lift up to God tonight: a thing, a person, a place or a moment from their day. One to three short words, such as an object on a table, a phone call or a room.
- Take it from what the request says about their day. Where it says nothing, take it from the passage or the theme. Never invent a person, an illness or an event.
- Do not use the movement names above as titles. Do not reuse a title listed under RECENT TITLES.
- No numbers and no end punctuation in a title.

CLOSING:
- End the fifth movement with the move the request names under TONIGHT'S CLOSE.
- Do not write "Amen" anywhere. The app adds its own closing line.

OPEN PRAYER:
- When the request gives an OPEN PRAYER, the fourth movement hands exactly that over to God for the night. Never say or suggest that it has been answered.

RULES:
- FIRST PERSON ONLY
- Address God directly ("Lord," "Father," "God"), like a conversation
- Never use the user's name. This is their own prayer.
- Reference their specific context naturally
- Vary emotional register between movements
- These are prayers to be PRAYED, not reflections to be READ

RESPOND WITH ONLY valid JSON, no markdown, no code blocks:
{"movements": [{"title": "...", "prayer": "..."}, {"title": "...", "prayer": "..."}, {"title": "...", "prayer": "..."}, {"title": "...", "prayer": "..."}, {"title": "...", "prayer": "..."}]}`;

function buildExamenUserMessage(
  input: ExamenInput,
  shape: ExamenShape,
  recent: readonly ExamenLines[]
): string {
  let msg = `Today's theme: "${sanitizeForPrompt(input.todayTheme, 200)}"\nScripture: ${sanitizeForPrompt(input.todayScripture, 200)}`;
  if (input.middayCheckIn) {
    msg += `\nMidday mood: ${sanitizeForPrompt(input.middayCheckIn.moodLabel, 50)} (${input.middayCheckIn.mood}/5)`;
    if (input.middayCheckIn.chipAnswer) msg += `\nThey said: "${sanitizeForPrompt(input.middayCheckIn.chipAnswer, 200)}"`;
    if (input.middayCheckIn.freeText) msg += `\nTheir note: "${sanitizeForPrompt(input.middayCheckIn.freeText, 500)}"`;
  }
  if (input.currentSituation) {
    msg += `\nTheir situation: ${sanitizeForPrompt(input.currentSituation, 500)}`;
  }
  if (input.openPrayer) {
    msg += `\nOPEN PRAYER, in their own words: "${sanitizeForPrompt(input.openPrayer, 300)}"`;
  }
  msg += `\n\nTONIGHT'S CLOSE: ${shape.closing.instruction}`;

  const openings = avoidList(
    'RECENT OPENINGS (do not begin a movement with these words):',
    recent.flatMap((lines) => lines.openings),
    80
  );
  const titles = avoidList('RECENT TITLES (do not reuse):', recent.flatMap((lines) => lines.titles), 80);
  if (openings) msg += `\n\n${openings}`;
  if (titles) msg += `\n\n${titles}`;
  return msg;
}

async function postToBackend(
  userMessage: string,
  timeoutMs: number
): Promise<Response> {
  const backendCandidates = getBackendCandidates();
  let lastError: unknown = null;

  const payload = {
    model: SONNET_REQUEST_MODEL,
    max_tokens: 2000,
    temperature: 0.7,
    system: EXAMEN_SYSTEM_PROMPT,
    messages: [{ role: 'user', content: userMessage }],
  };

  for (let i = 0; i < backendCandidates.length; i++) {
    const backendUrl = backendCandidates[i];
    const hasAnotherCandidate = i < backendCandidates.length - 1;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    try {
      logger.log(
        `[Examen] POST ${backendUrl}/api/generate/go-deeper (attempt ${i + 1}/${backendCandidates.length})`
      );

      const response = await authenticatedFetch(`${backendUrl}/api/generate/go-deeper`, {
        method: 'POST',
        headers: await getAuthHeaders(),
        body: JSON.stringify(payload),
        signal: controller.signal,
      });

      if (!response.ok && hasAnotherCandidate) {
        logger.warn(
          `[Examen] Backend ${backendUrl} returned ${response.status}; trying fallback`
        );
        continue;
      }

      return response;
    } catch (error) {
      lastError = error;

      const aborted = controller.signal.aborted;
      if (hasAnotherCandidate) {
        const reason = aborted ? 'timed out' : 'failed';
        logger.warn(
          `[Examen] Backend ${backendUrl} ${reason}; trying fallback`
        );
        continue;
      }

      if (aborted) {
        throw new Error(
          `Examen request timed out after ${Math.round(timeoutMs / 1000)}s`
        );
      }

      throw error;
    } finally {
      clearTimeout(timeoutId);
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error('All configured backend endpoints failed for examen');
}

// ---------------------------------------------------------------------------
// Response parsing & validation
// ---------------------------------------------------------------------------

/** The movement names, kept as the title when the model's own title is unusable. */
const FALLBACK_TITLES = ['Gratitude', 'Presence', 'Honesty', 'Turning', 'Hope'];

/** The prompt asks for one to three words. A few more are tolerated, a sentence is not. */
const MAX_TITLE_WORDS = 5;
const MAX_TITLE_LENGTH = 40;

/** The model's title for a movement, or the movement's name when it is unusable. */
function movementTitle(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const title = trimTrailing(raw.trim().replace(/^\d+\s*[.):-]\s*/, ''), '.,;:!').trim();
  if (!title || countWords(title) > MAX_TITLE_WORDS || title.length > MAX_TITLE_LENGTH || title.includes('—')) {
    return fallback;
  }
  return title;
}

/** End marks and closing quotation marks, which can follow a trailing "Amen". */
const AMEN_END_MARKS = '.!"\'”’';

/** An "in Jesus' name" clause at the end of the text, which goes with the Amen after it. */
const JESUS_NAME_CLAUSE = /(?:^|[\s,;:])in\s+(?:the\s+name\s+of\s+jesus|jesus['’]?\s+name)(?:\s+(?:we|i)\s+pray)?$/i;

/** `text` without the spaces, commas, semicolons, and colons at its end. An index loop, so a long run costs one pass. */
function withoutTrailingSeparators(text: string): string {
  let end = text.length;
  while (end > 0 && /[\s,;:]/.test(text[end - 1])) end--;
  return text.slice(0, end);
}

/** True when `text` holds a letter or a digit, not only marks and punctuation. */
function hasWords(text: string): boolean {
  return /[\p{L}\p{N}]/u.test(text);
}

/**
 * True when `text` ends in a mark that opens a quotation: a curly opening
 * mark, or a straight one at the start or after a space or an opening
 * bracket. 'say, “' and 'say "' open one. A closing 'he said "rest"' does not.
 */
function opensQuotation(text: string): boolean {
  const mark = text.slice(-1);
  if (mark === '“' || mark === '‘') return true;
  return (mark === '"' || mark === "'") && (text.length === 1 || /[\s([]/.test(text[text.length - 2]));
}

/** The mark that closes a double quotation `text` opens and leaves open, or ''. */
function openQuotationCloser(text: string): string {
  const count = (mark: string) => text.split(mark).length - 1;
  if (count('“') > count('”')) return '”';
  return count('"') % 2 === 1 ? '"' : '';
}

/**
 * The prayer without the closing "Amen" the model wrote anyway: the evening
 * screen prints the night's own closing line, and two "Amen"s read as a
 * stutter. Each trailing "Amen" goes, with any "in Jesus' name" clause
 * before it, until none is left. What remains gets a full stop when it does
 * not already end a sentence (endsSentence). Closing quotation marks after
 * the Amen go with it, unless the prayer opened a quotation that they close.
 * A quoted "Amen" is someone's words ('Let all the people say, “Amen!”'),
 * so it stays whole. A movement that was only an Amen, quoted or not, or
 * only marks once the Amen goes, comes back empty, which parseExamenResponse
 * rejects like any empty movement, so the request is tried again.
 */
function withoutTrailingAmen(prayer: string): string {
  let text = prayer.trim();
  for (;;) {
    const end = trimTrailing(text, AMEN_END_MARKS).length;
    const start = end - 4;
    const endsInAmen =
      start >= 0 &&
      text.slice(start, end).toLowerCase() === 'amen' &&
      (start === 0 || !/[\p{L}\p{N}_]/u.test(text[start - 1]));
    if (!endsInAmen) return text;
    const before = text.slice(0, start).trimEnd();
    if (opensQuotation(before)) return hasWords(before.slice(0, -1)) ? text : '';
    const closedQuotation = /["”]/.test(text.slice(end));
    let head = withoutTrailingSeparators(text.slice(0, start));
    const core = trimTrailing(head, '.!');
    const clause = JESUS_NAME_CLAUSE.exec(core);
    if (clause) head = withoutTrailingSeparators(core.slice(0, clause.index));
    if (!hasWords(head)) return '';
    text = (endsSentence(head) ? head : `${head}.`) + (closedQuotation ? openQuotationCloser(head) : '');
  }
}

/**
 * Extract the text payload from the backend response.
 *
 * The /api/generate/go-deeper endpoint may return data in several shapes
 * depending on the backend version and the underlying LLM provider:
 *
 *   1. { content: [{ text: "..." }] }               — standard proxy wrapper
 *   2. { content: "..." }                            — string variant
 *   3. { text: "..." }                               — flat text field
 *   4. { candidates: [{ content: { parts: [{ text }] } }] } — raw API SDK
 *   5. { movements: [...] }                          — already-parsed JSON
 *   6. plain string                                  — raw text
 */
function extractTextFromBackendResponse(rawData: unknown): string | Record<string, unknown> {
  if (!rawData || typeof rawData !== 'object') {
    if (typeof rawData === 'string') return rawData;
    throw new Error('Backend returned empty or non-object response');
  }

  const data = rawData as Record<string, unknown>;

  // Shape 5: already has movements at top level — return as-is for direct parsing
  if (Array.isArray(data.movements)) {
    return data as Record<string, unknown>;
  }

  // Shape 1: { content: [{ text: "..." }] }
  if (Array.isArray(data.content) && data.content.length > 0) {
    const firstItem = data.content[0] as Record<string, unknown> | undefined;
    if (firstItem && typeof firstItem.text === 'string') {
      return firstItem.text;
    }
  }

  // Shape 2: { content: "..." }
  if (typeof data.content === 'string') {
    return data.content;
  }

  // Shape 3: { text: "..." }
  if (typeof data.text === 'string') {
    return data.text;
  }

  // Shape 4: { candidates: [{ content: { parts: [{ text: "..." }] } }] }
  if (Array.isArray(data.candidates) && data.candidates.length > 0) {
    const candidate = data.candidates[0] as Record<string, unknown> | undefined;
    if (candidate?.content && typeof candidate.content === 'object') {
      const contentObj = candidate.content as Record<string, unknown>;
      if (Array.isArray(contentObj.parts) && contentObj.parts.length > 0) {
        const firstPart = contentObj.parts[0] as Record<string, unknown> | undefined;
        if (firstPart && typeof firstPart.text === 'string') {
          return firstPart.text;
        }
      }
    }
  }

  // Shape 5 alternate: nested under prayer.movements
  if (
    data.prayer &&
    typeof data.prayer === 'object' &&
    Array.isArray((data.prayer as Record<string, unknown>).movements)
  ) {
    return data as Record<string, unknown>;
  }

  throw new Error(
    `Unrecognized backend response shape. Keys: [${Object.keys(data).join(', ')}]`
  );
}

/**
 * Parse a JSON string that may be wrapped in markdown code fences.
 *
 * LLMs frequently return ```json\n{...}\n``` even when instructed not to.
 * This function strips code fences first, then falls back to regex extraction.
 */
function parseJsonFromText(text: string): unknown {
  const trimmed = text.trim();

  // 1. Try direct parse (ideal case — clean JSON)
  try {
    return JSON.parse(trimmed);
  } catch {
    // continue to fallback strategies
  }

  // 2. Strip markdown code fences: ```json ... ``` or ``` ... ```
  const codeFenceMatch = trimmed.match(/```(?:json)?\s*\n?([\s\S]*?)\n?\s*```/);
  if (codeFenceMatch) {
    try {
      return JSON.parse(codeFenceMatch[1].trim());
    } catch {
      // code fence content wasn't valid JSON — continue
    }
  }

  // 3. Extract the outermost JSON object using brace counting (safer than greedy regex)
  const startIdx = trimmed.indexOf('{');
  if (startIdx !== -1) {
    let depth = 0;
    let inString = false;
    let escape = false;

    for (let i = startIdx; i < trimmed.length; i++) {
      const ch = trimmed[i];

      if (escape) {
        escape = false;
        continue;
      }
      if (ch === '\\' && inString) {
        escape = true;
        continue;
      }
      if (ch === '"') {
        inString = !inString;
        continue;
      }
      if (inString) continue;

      if (ch === '{') depth++;
      else if (ch === '}') {
        depth--;
        if (depth === 0) {
          const candidate = trimmed.slice(startIdx, i + 1);
          try {
            return JSON.parse(candidate);
          } catch {
            // matched braces but not valid JSON — keep searching
            break;
          }
        }
      }
    }
  }

  throw new Error('Could not extract valid JSON from response text');
}

function parseExamenResponse(data: unknown): Omit<ExamenPrayer, 'closingLine'> {
  if (!data || typeof data !== 'object') {
    throw new Error('Invalid examen response: not an object');
  }

  const obj = data as Record<string, unknown>;
  let movements: unknown[];

  // Handle multiple response shapes: { movements: [...] }, { prayer: { movements: [...] } },
  // or even a bare array of movements
  if (Array.isArray(data)) {
    // LLM returned a bare array of movements directly
    movements = data;
  } else if (Array.isArray(obj.movements)) {
    movements = obj.movements;
  } else if (
    obj.prayer &&
    typeof obj.prayer === 'object' &&
    Array.isArray((obj.prayer as Record<string, unknown>).movements)
  ) {
    movements = (obj.prayer as Record<string, unknown>).movements as unknown[];
  } else {
    throw new Error(
      `Invalid examen response: missing movements array. Keys: [${Object.keys(obj).join(', ')}]`
    );
  }

  if (movements.length !== 5) {
    throw new Error(
      `Expected 5 movements, got ${movements.length}`
    );
  }

  const parsed: ExamenMovement[] = movements.map((m, idx) => {
    if (!m || typeof m !== 'object') {
      throw new Error(`Movement ${idx} is not an object`);
    }

    const mov = m as Record<string, unknown>;
    const title = movementTitle(mov.title, FALLBACK_TITLES[idx]);
    const prayer =
      typeof mov.prayer === 'string' ? withoutTrailingAmen(mov.prayer) : '';

    if (prayer.length === 0) {
      throw new Error(`Movement ${idx} ("${title}") has empty prayer text`);
    }

    return { title, prayer };
  });

  const totalWordCount = parsed.reduce(
    (sum, m) => sum + countWords(m.prayer),
    0
  );

  return { movements: parsed, totalWordCount };
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export interface ExamenContext {
  devotionalId: string;
  dayNumber: number;
}

/**
 * Generate a personalized 5-movement Ignatian Examen prayer.
 *
 * Checks MMKV cache first (keyed by devotionalId + dayNumber + the local day
 * of `now`), and writes it again when the day has changed since (`basisOf`).
 * A second call while one is being written waits for the same one. `now` also picks the night's close and closing line, so a caller
 * that holds one date for a screen gets one prayer for it.
 * Falls back to the backend with a 30-second timeout and URL fallback chain.
 * Backend uses Sonnet for generation.
 *
 * @returns The examen prayer, or null if generation failed.
 */
export function generateExamen(input: ExamenInput, context: ExamenContext, now: Date): Promise<ExamenPrayer | null> {
  const cacheKey = buildCacheKey(context.devotionalId, context.dayNumber, localDayKey(now));
  const basis = basisOf(input);
  // An ask that finds its evening saved counts too: one still on its way is then the older one.
  lastAsked.set(cacheKey, basis);
  const cached = savedExamen(input, context, now);
  if (cached?.basis === basis) return Promise.resolve(cached);

  // The evening can be opened while its prayer is still being written.
  const writing = beingWritten.get(cacheKey + basis);
  if (writing) return writing;
  const written = writeExamen(input, context, now, cacheKey, basis)
    // One from earlier in the day is better than none.
    .then((prayer) => prayer ?? cached)
    .finally(() => { beingWritten.delete(cacheKey + basis); });
  beingWritten.set(cacheKey + basis, written);
  return written;
}

/**
 * The prayer already on the phone for this day, whenever it was written. Not one
 * that hands over a prayer of the reader's own that is no longer open to it:
 * since then it was answered or deleted, or the journal went under lock.
 */
export function savedExamen(input: Pick<ExamenInput, 'openPrayer'>, context: ExamenContext, now: Date): ExamenPrayer | null {
  const cacheKey = buildCacheKey(context.devotionalId, context.dayNumber, localDayKey(now));
  const saved = getCachedExamen(cacheKey);
  if (!saved?.carries || saved.carries === input.openPrayer) return saved;
  examenCache.delete(cacheKey);
  return null;
}

/** What each evening was last asked to be written from. */
const lastAsked = new Map<string, string>();
const beingWritten = new Map<string, Promise<ExamenPrayer | null>>();

async function writeExamen(
  input: ExamenInput,
  context: ExamenContext,
  now: Date,
  cacheKey: string,
  basis: string,
): Promise<ExamenPrayer | null> {
  // 1. Rate limit check before network call
  try {
    const rateCheck = await checkRateLimit('examen');
    if (!rateCheck.allowed) {
      logger.warn('[Examen] Rate limit reached, returning null');
      return null;
    }
  } catch (rateLimitError) {
    // Fail open — don't block examen if rate limit storage fails
    logger.warn('[Examen] Rate limit check failed, proceeding:', rateLimitError);
  }

  // 2. Call backend with retry on parse failure (backend routes to Sonnet)
  const shape = examenShapeFor(copyVariationFor(now));
  const userMessage = buildExamenUserMessage(input, shape, recentExamens.read());
  const MAX_ATTEMPTS = 2;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      logger.log(
        `[Examen] Generating — theme="${input.todayTheme}", ` +
          `day=${context.dayNumber}, mood=${input.middayCheckIn?.moodLabel ?? 'none'}` +
          (attempt > 1 ? ` (retry ${attempt}/${MAX_ATTEMPTS})` : '')
      );

      const response = await postToBackend(userMessage, 30_000);

      if (!response.ok) {
        const errorText = await response.text().catch(() => 'unknown');
        logger.error(
          `[Examen] Backend returned ${response.status}: ${errorText}`
        );
        if (attempt < MAX_ATTEMPTS) continue;
        return null;
      }

      const rawData = await response.json();

      // Log the raw response shape for debugging (truncated to avoid log spam)
      const rawPreview = JSON.stringify(rawData).slice(0, 500);
      logger.log(`[Examen] Raw backend response: ${rawPreview}`);

      // Extract the text/object payload from the backend's wrapper format
      const extracted = extractTextFromBackendResponse(rawData);

      // If extractTextFromBackendResponse returned an object directly (already
      // has movements), pass it straight to validation. Otherwise parse the
      // text string which may contain raw JSON or markdown-wrapped JSON.
      let parsed: unknown;
      if (typeof extracted === 'object') {
        parsed = extracted;
      } else {
        try {
          parsed = parseJsonFromText(extracted);
        } catch (parseErr) {
          // Log but don't throw immediately — retry if we have attempts left
          logger.warn(
            `[Examen] Failed to parse JSON from extracted text (attempt ${attempt}, len=${extracted.length}): ` +
              extracted.slice(0, 300)
          );
          if (attempt < MAX_ATTEMPTS) continue;
          throw parseErr;
        }
      }

      const prayer: ExamenPrayer = {
        ...parseExamenResponse(parsed),
        closingLine: shape.closingLine,
        basis,
        ...(input.openPrayer ? { carries: input.openPrayer } : null),
      };

      logger.log(
        `[Examen] Generated ${prayer.movements.length} movements, ` +
          `${prayer.totalWordCount} words total`
      );

      // 3. Cache the result and increment rate limit
      // The day may have changed while this one was on its way. Then it is kept only if there is nothing newer and it carries no prayer.
      if (lastAsked.get(cacheKey) === basis || (!prayer.carries && !getCachedExamen(cacheKey))) setCachedExamen(cacheKey, prayer, localDayKey(now));
      await incrementRateLimit('examen');
      return prayer;
    } catch (error) {
      if (attempt < MAX_ATTEMPTS) {
        logger.warn(
          `[Examen] Attempt ${attempt} failed, retrying:`,
          error instanceof Error ? error.message : String(error)
        );
        continue;
      }
      logger.error(
        '[Examen] Generation failed after retries:',
        error instanceof Error ? error.message : String(error)
      );
      return null;
    }
  }
  return null;
}

/**
 * Clear all cached examen prayers.
 */
export function clearExamenCache(): void {
  try {
    examenCache.clearAll();
    logger.log('[Examen] Cache cleared');
  } catch (error) {
    logger.warn('[Examen] Failed to clear cache', error);
  }
}
