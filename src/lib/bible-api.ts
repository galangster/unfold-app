/**
 * Bible API Client
 *
 * Fetches full verse text from bible-api.com (free, no API key required).
 * Results are cached in MMKV with infinite TTL since verse text never changes.
 *
 * Used by the Contextual Scripture Tap feature to display verse text
 * when a user taps a detected scripture reference.
 */

import { MMKV } from 'react-native-mmkv';
import { logger } from '@/lib/logger';
import { referenceToRoute, parseCitationSpans, BIBLE_BOOKS, type CitationSpan, formatScriptureReference, normalizeScriptureReference } from '@/lib/bible-constants';
import { getChapter, getVerseByReference, getBibleDbStatus, type BibleTranslation } from '@/lib/bible-db';
import { expectedVerseNumbers, versesMatchExpected } from '@/lib/bible-verse-integrity';
import { PRIMARY_BACKEND_URL, getAuthHeaders, sanitizeForPrompt } from '@/lib/api-config';
import { authenticatedFetch } from './device-credential';
import { externalFetch } from './external-fetch';
import { checkRateLimit, incrementRateLimit } from '@/lib/rate-limit';
import { getSharedEncryptionKey } from '@/lib/mmkv-storage';
import { toSuperscript } from '@/lib/superscript';

// ---------- Types ----------

export interface VersePassage {
  bookId: number;
  bookName: string;
  chapter: number;
  translation: BibleTranslation;
  verses: { verse: number; text: string }[];
}

export interface VerseResult {
  /** The canonical reference string, e.g. "John 3:16" */
  reference: string;
  /** The full verse text */
  text: string;
  /** Translation abbreviation, e.g. "web" or "kjv" */
  translation: string;
  /**
   * Per-verse structure, present only for local-DB results. Lets a surface
   * render the passage verse by verse and address Bible highlights by verse.
   */
  passage?: VersePassage;
}

/** Shape of the bible-api.com JSON response */
interface BibleApiResponse {
  reference: string;
  verses: {
    book_id: string;
    book_name: string;
    chapter: number;
    verse: number;
    text: string;
  }[];
  text: string;
  translation_id: string;
  translation_name: string;
  translation_note: string;
}

/** Input for generating AI commentary on a scripture passage */
export interface CommentaryInput {
  reference: string;
  verseText: string;
  todayTheme: string;
  todayTitle: string;
}

/** Result of commentary generation */
export interface CommentaryResult {
  commentary: string;
}

// ---------- Constants ----------

const BIBLE_API_BASE_URL = 'https://bible-api.com';
const DEFAULT_TRANSLATION = 'web';
const FETCH_TIMEOUT_MS = 10_000;
const CACHE_KEY_PREFIX = 'verse';
const COMMENTARY_CACHE_PREFIX = 'commentary';
// ---------- Cache ----------

/**
 * Dedicated MMKV instance for Bible verse caching.
 * Separate from the Zustand store instance to keep concerns isolated.
 * Infinite TTL — verse text is immutable.
 */
const bibleEncKey = getSharedEncryptionKey();
const verseCache = bibleEncKey
  ? new MMKV({ id: 'unfold-verse-cache', encryptionKey: bibleEncKey })
  : new MMKV({ id: 'unfold-verse-cache' });

/**
 * Build a deterministic cache key for a verse lookup.
 *
 * @example buildCacheKey("John 3:16", "web") => "verse_john 3:16_web"
 */
function buildCacheKey(reference: string, translation: string): string {
  return `${CACHE_KEY_PREFIX}_${reference.toLowerCase()}_${translation.toLowerCase()}`;
}

/**
 * Attempt to retrieve a cached verse result.
 */
function getCachedVerse(reference: string, translation: string): VerseResult | null {
  const key = buildCacheKey(reference, translation);
  const raw = verseCache.getString(key);

  if (!raw) {
    return null;
  }

  try {
    return JSON.parse(raw) as VerseResult;
  } catch {
    // Corrupted cache entry — delete it and return null
    verseCache.delete(key);
    return null;
  }
}

/**
 * Store a verse result in the cache.
 */
function setCachedVerse(reference: string, translation: string, result: VerseResult): void {
  const key = buildCacheKey(reference, translation);
  verseCache.set(key, JSON.stringify(result));
}

// ---------- API ----------

/**
 * Fetch the full text of a Bible verse or passage from bible-api.com.
 *
 * @param reference - A scripture reference string, e.g. "John 3:16", "Romans 8:28-30"
 * @param translation - Translation code. Defaults to "web" (World English Bible).
 *                       Also supports "kjv" (King James Version).
 * @returns The verse text and metadata, or null if the fetch failed or the reference was not found.
 *
 * @example
 * ```ts
 * const verse = await fetchVerse("John 3:16");
 * if (verse) {
 *   console.log(verse.text);
 *   // "For God so loved the world, that he gave his one and only Son, ..."
 * }
 * ```
 */
export async function fetchVerse(
  reference: string,
  translation: string = DEFAULT_TRANSLATION,
): Promise<VerseResult | null> {
  // Check cache first
  const cached = getCachedVerse(reference, translation);
  if (cached) {
    logger.log('[BibleAPI] Cache hit:', reference, translation);
    // MMKV cache has infinite TTL and may hold pre-normalization plural refs
    return { ...cached, reference: normalizeScriptureReference(cached.reference) };
  }

  logger.log('[BibleAPI] Cache miss, fetching:', reference, translation);

  // Build the URL: replace spaces with '+' per bible-api.com convention
  const encodedRef = encodeURIComponent(reference);
  const url = `${BIBLE_API_BASE_URL}/${encodedRef}?translation=${translation}`;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const response = await externalFetch(url, {
      method: 'GET',
      headers: {
        'Accept': 'application/json',
      },
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      logger.warn(
        '[BibleAPI] Non-OK response:',
        response.status,
        response.statusText,
        'for',
        reference,
      );
      return null;
    }

    const data: BibleApiResponse = await response.json();

    // Build text with inline verse numbers from individual verses
    // Falls back to combined text field if verses array is missing
    const cleanText = data.verses?.length
      ? data.verses
          .map((v) => `${toSuperscript(v.verse)} ${v.text.trim()}`)
          .join(' ')
      : data.text.replace(/\r\n/g, '\n').trim();

    if (!cleanText) {
      logger.warn('[BibleAPI] Empty text returned for:', reference);
      return null;
    }

    const result: VerseResult = {
      reference: normalizeScriptureReference(data.reference),
      text: cleanText,
      translation: data.translation_id ?? translation,
    };

    // Cache the result (infinite TTL — verse text is immutable)
    setCachedVerse(reference, translation, result);
    logger.log('[BibleAPI] Fetched and cached:', result.reference);

    return result;
  } catch (error: unknown) {
    clearTimeout(timeoutId);

    if (error instanceof Error && error.name === 'AbortError') {
      logger.warn('[BibleAPI] Request timed out after', FETCH_TIMEOUT_MS, 'ms for:', reference);
    } else {
      logger.error('[BibleAPI] Fetch error for', reference, error);
    }

    return null;
  }
}

// ---------- Local DB Fetch ----------

/**
 * Fetch verse text from the local SQLite Bible database.
 * Supports BSB and KJV — the translations stored locally.
 * Falls back to null if the DB isn't ready or the reference can't be parsed.
 */
export async function fetchVerseLocal(
  reference: string,
  translation: BibleTranslation = 'BSB',
): Promise<VerseResult | null> {
  // Check if the local DB is available
  const status = getBibleDbStatus();
  if (status.status !== 'ready') return null;

  // Parse the reference string into bookId, chapter, verse(s)
  const parsed = referenceToRoute(reference);
  if (!parsed) {
    logger.warn('[BibleAPI] Could not parse reference for local DB:', reference);
    return null;
  }

  const expected = expectedVerseNumbers({
    translation,
    bookId: parsed.bookId,
    chapter: parsed.chapter,
    verseStart: parsed.verse,
    verseEnd: parsed.verseEnd,
  });
  if (!expected) return null;

  const verses = parsed.verse === undefined
    ? await getChapter(parsed.bookId, parsed.chapter, translation)
    : await getVerseByReference(
        parsed.bookId,
        parsed.chapter,
        parsed.verse,
        parsed.verseEnd,
        translation,
      );

  if (!versesMatchExpected(verses, expected)) return null;

  const text = verses.map((v) => `${toSuperscript(v.verse)} ${v.text.trim()}`).join(' ');
  const book = BIBLE_BOOKS.find((b) => b.id === parsed.bookId);
  const bookName = book?.name ?? '';

  // Build canonical reference string
  const refStr = formatScriptureReference(bookName, parsed.chapter, parsed.verse, parsed.verseEnd);

  return {
    reference: refStr,
    text,
    translation,
    passage: {
      bookId: parsed.bookId,
      bookName,
      chapter: parsed.chapter,
      translation,
      verses: verses.map((v) => ({ verse: v.verse, text: v.text.trim() })),
    },
  };
}

async function loadSpan(span: CitationSpan, translation: BibleTranslation) {
  const { bookId, chapter, verse } = span;
  let verseEnd = span.verseEnd;
  if (span.toChapterEnd) {
    verseEnd = expectedVerseNumbers({ translation, bookId, chapter })?.at(-1);
    if (verseEnd === undefined) return null;
  }
  const expected = expectedVerseNumbers({ translation, bookId, chapter, verseStart: verse, verseEnd });
  if (!expected) return null;
  const verses = verse === undefined
    ? await getChapter(bookId, chapter, translation)
    : await getVerseByReference(bookId, chapter, verse, verseEnd, translation);
  return versesMatchExpected(verses, expected) ? verses : null;
}

/**
 * Like `fetchVerseLocal`, for a citation as someone wrote it: it may list
 * verses or run into the next chapter. Each part is a paragraph. A citation
 * with any part missing is unavailable, never shown short.
 */
export async function fetchCitationLocal(
  reference: string,
  translation: BibleTranslation = 'BSB',
): Promise<VerseResult | null> {
  const spans = parseCitationSpans(reference);
  if (!spans || spans.length === 1) return fetchVerseLocal(reference, translation);
  if (getBibleDbStatus().status !== 'ready') return null;

  const parts = await Promise.all(spans.map((span) => loadSpan(span, translation)));
  const paragraphs: string[] = [];
  for (const verses of parts) {
    if (!verses) return null;
    paragraphs.push(verses.map((v) => `${toSuperscript(v.verse)} ${v.text.trim()}`).join(' '));
  }
  return { reference: reference.trim(), text: paragraphs.join('\n\n'), translation };
}

// ---------- AI Commentary ----------

/**
 * Build a cache key for commentary on a verse in the context of a devotional day.
 */
function buildCommentaryCacheKey(reference: string, todayTitle: string): string {
  return `${COMMENTARY_CACHE_PREFIX}_${reference.toLowerCase()}_${todayTitle.toLowerCase().slice(0, 40)}`;
}

/**
 * Fetch cached commentary for a scripture reference + devotional day.
 */
function getCachedCommentary(reference: string, todayTitle: string): string | null {
  const key = buildCommentaryCacheKey(reference, todayTitle);
  return verseCache.getString(key) ?? null;
}

/**
 * Store commentary in the cache.
 */
function setCachedCommentary(reference: string, todayTitle: string, text: string): void {
  const key = buildCommentaryCacheKey(reference, todayTitle);
  verseCache.set(key, text);
}

/**
 * Generate a short AI commentary connecting a scripture passage to today's
 * devotional theme. Uses the Railway backend with Sonnet for generation.
 *
 * Returns 2-3 sentences (~40-60 words) or null on failure.
 * Results are cached in MMKV per reference+day.
 */
export async function fetchCommentary(input: CommentaryInput): Promise<string | null> {
  const cached = getCachedCommentary(input.reference, input.todayTitle);
  if (cached) {
    logger.log('[BibleAPI] Commentary cache hit:', input.reference);
    return cached;
  }

  logger.log('[BibleAPI] Generating commentary for:', input.reference);

  // Rate limit check before network call
  try {
    const rateCheck = await checkRateLimit('commentary');
    if (!rateCheck.allowed) {
      logger.warn('[BibleAPI] Commentary rate limit reached for:', input.reference);
      return null;
    }
  } catch (rateLimitError) {
    // Fail open — don't block commentary if rate limit storage fails
    logger.warn('[BibleAPI] Rate limit check failed, proceeding:', rateLimitError);
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const response = await authenticatedFetch(`${PRIMARY_BACKEND_URL}/api/generate-commentary`, {
      method: 'POST',
      headers: await getAuthHeaders(),
      body: JSON.stringify({
        reference: sanitizeForPrompt(input.reference, 100),
        verseText: sanitizeForPrompt(input.verseText, 1000),
        todayTheme: sanitizeForPrompt(input.todayTheme, 200),
        todayTitle: sanitizeForPrompt(input.todayTitle, 200),
      }),
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      logger.warn('[BibleAPI] Commentary generation failed:', response.status);
      return null;
    }

    const data = await response.json();
    // Backend returns Anthropic-format: { content: [{ type: "text", text: "..." }], ... }
    const commentary = data.commentary
      ?? data.content?.[0]?.text
      ?? (typeof data.text === 'string' ? data.text : null);

    if (!commentary || typeof commentary !== 'string') {
      logger.warn('[BibleAPI] Invalid commentary response:', JSON.stringify(data).slice(0, 200));
      return null;
    }

    setCachedCommentary(input.reference, input.todayTitle, commentary);
    await incrementRateLimit('commentary');
    logger.log('[BibleAPI] Commentary generated and cached:', input.reference);

    return commentary;
  } catch (error: unknown) {
    clearTimeout(timeoutId);

    if (error instanceof Error && error.name === 'AbortError') {
      logger.warn('[BibleAPI] Commentary request timed out for:', input.reference);
    } else {
      logger.error('[BibleAPI] Commentary error for', input.reference, error);
    }

    return null;
  }
}

/** Clear all cached Bible verses and commentary (used by performFullLocalReset). */
export function clearVerseCache(): void {
  verseCache.clearAll();
}
