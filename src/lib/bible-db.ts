/**
 * Bible Database — SQLite Wrapper
 *
 * Manages the offline Bible database lifecycle:
 *   1. Download the pre-built .db file from the backend
 *   2. Open a singleton SQLite connection via expo-sqlite
 *   3. Provide typed query functions for chapters, verses, and search
 *
 * The database contains KJV and BSB translations with FTS5 full-text search.
 * Once downloaded (~25 MB), all Bible reading is fully offline.
 *
 * Expo SDK 55 notes:
 *   - Uses expo-file-system/legacy for download with progress tracking
 *     (the new File API doesn't support progress callbacks)
 *   - expo-sqlite openDatabaseAsync uses the document directory by default
 */

import {
  documentDirectory,
  getInfoAsync,
  makeDirectoryAsync,
  deleteAsync,
  createDownloadResumable,
} from 'expo-file-system/legacy';
import { openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';
import { MMKV } from 'react-native-mmkv';
import { repairBibleText } from '@/lib/bible-text-repairs';
import { logger } from '@/lib/logger';
import { getAuthHeaders, PRIMARY_BACKEND_URL } from '@/lib/api-config';
import { resolveBookName } from '@/lib/bible-constants';
import { booksOf, fullTextQuery, LIT_FROM, LIT_TO, type BookCount, type SearchOrder, type SearchPlace } from '@/lib/bible-search';
import { placeTyped } from '@/lib/bible-typed-place';
import { expectedVerseNumbers, versesMatchExpected } from '@/lib/bible-verse-integrity';

// ─── Types ───────────────────────────────────────────────────────────────────

export type BibleTranslation = 'BSB' | 'KJV';

export type BibleDbStatus = 'not_downloaded' | 'downloading' | 'ready' | 'error';

export interface BibleVerse {
  id: number;
  bookId: number;
  chapter: number;
  verse: number;
  text: string;
  translation: BibleTranslation;
}

export interface BibleSearchResult {
  id: number;
  bookId: number;
  chapter: number;
  verse: number;
  text: string;
  translation: BibleTranslation;
  /** The text, with the words that were found between `LIT_FROM` and `LIT_TO`. */
  marked: string;
}

export interface BibleDbMeta {
  status: BibleDbStatus;
  downloadedAt: string | null;
  version: string | null;
  sizeBytes: number | null;
  errorMessage: string | null;
}

// ─── Constants ───────────────────────────────────────────────────────────────

const DB_FILENAME = 'unfold-bible-v1.db';
const DB_VERSION = 'v1';
const DB_DOWNLOAD_URL = `${PRIMARY_BACKEND_URL}/public/${DB_FILENAME}`;

/** Directory where expo-sqlite expects databases to live */
const SQLITE_DIR = `${documentDirectory}SQLite/`;
const DB_FILE_PATH = `${SQLITE_DIR}${DB_FILENAME}`;

const META_KEY_STATUS = 'bible_db_status';
const META_KEY_DOWNLOADED_AT = 'bible_db_downloaded_at';
const META_KEY_VERSION = 'bible_db_version';
const META_KEY_SIZE = 'bible_db_size';
const META_KEY_ERROR = 'bible_db_error';

// ─── MMKV meta store ─────────────────────────────────────────────────────────

/**
 * Separate MMKV instance for Bible DB metadata.
 * Tracks download status, version, and error state.
 */
const bibleMeta = new MMKV({ id: 'unfold-bible-meta' });

// ─── Singleton DB connection ─────────────────────────────────────────────────

let dbInstance: SQLiteDatabase | null = null;
let opening: Promise<SQLiteDatabase | null> | null = null;

// ─── In-process download ─────────────────────────────────────────────────────

// The stored 'downloading' status outlives the process. Only this says whether
// a download is really running.
let activeDownload: Promise<boolean> | null = null;
const downloadProgressListeners = new Set<(progress: number) => void>();
const statusListeners = new Set<() => void>();

/**
 * The file, and the notes SQLite keeps beside it: old ones would write over the next download.
 * All are asked for at once, so that none is left to fall on a download that starts meanwhile.
 */
async function deleteBibleFile(): Promise<void> {
  await Promise.all(['', '-wal', '-shm'].map((ending) => deleteAsync(`${DB_FILE_PATH}${ending}`, { idempotent: true })));
}

// ─── Status management ───────────────────────────────────────────────────────

function setMeta(key: string, value: string | null): void {
  if (value === null) {
    bibleMeta.delete(key);
  } else {
    bibleMeta.set(key, value);
  }
}

function getMeta(key: string): string | null {
  return bibleMeta.getString(key) ?? null;
}

function setStoredStatus(status: BibleDbStatus, errorMessage: string | null = null): void {
  setMeta(META_KEY_ERROR, errorMessage);
  setMeta(META_KEY_STATUS, status);
  statusListeners.forEach((listener) => listener());
}

/**
 * Be told when the status changes, so every screen holds the same one.
 * Returns the function that stops listening.
 */
export function subscribeBibleDbStatus(listener: () => void): () => void {
  statusListeners.add(listener);
  return () => {
    statusListeners.delete(listener);
  };
}

/**
 * Get the current Bible database status and metadata.
 */
export function getBibleDbStatus(): BibleDbMeta {
  const stored = (getMeta(META_KEY_STATUS) as BibleDbStatus) ?? 'not_downloaded';
  return {
    // A download that died with its process leaves 'downloading' stored, and
    // nothing would ever start another one.
    status: stored === 'downloading' && !activeDownload ? 'not_downloaded' : stored,
    downloadedAt: getMeta(META_KEY_DOWNLOADED_AT),
    version: getMeta(META_KEY_VERSION),
    sizeBytes: getMeta(META_KEY_SIZE) ? Number(getMeta(META_KEY_SIZE)) : null,
    errorMessage: getMeta(META_KEY_ERROR),
  };
}

/**
 * Check if the database file actually exists on disk.
 * If metadata says "ready" but the file is missing, resets status.
 */
export async function verifyBibleDb(): Promise<BibleDbStatus> {
  if (activeDownload) return 'downloading';

  const meta = getBibleDbStatus();

  if (meta.status === 'ready') {
    const fileInfo = await getInfoAsync(DB_FILE_PATH);
    if (activeDownload) return 'downloading';
    if (!fileInfo.exists) {
      logger.warn('[BibleDB] Database file missing despite ready status, resetting');
      setStoredStatus('not_downloaded');
      return 'not_downloaded';
    }
  }

  // Auto-detect DB file if status isn't 'ready' (e.g., stuck download, manual copy)
  if (meta.status !== 'ready') {
    const fileInfo = await getInfoAsync(DB_FILE_PATH);
    // A download that starts during any wait below owns the file from then on.
    if (activeDownload) return 'downloading';
    if (fileInfo.exists) {
      const sizeBytes = 'size' in fileInfo ? (fileInfo.size ?? 0) : 0;
      if (sizeBytes >= 5 * 1024 * 1024) {
        // DAT-5: createDownloadResumable writes progressively to the final path;
        // an app-kill after >5 MB leaves a truncated SQLite file. Always verify
        // before promoting to 'ready' — verifyDownloadedDb() is hoisted below.
        const verified = await verifyDownloadedDb();
        if (activeDownload) return 'downloading';
        if (!verified) {
          logger.warn('[BibleDB] Existing DB file failed verification — deleting partial file');
          try { await deleteBibleFile(); } catch {}
          if (activeDownload) return 'downloading';
          setStoredStatus('not_downloaded');
          return 'not_downloaded';
        }
        logger.log('[BibleDB] Found existing DB file, marking as ready');
        setMeta(META_KEY_VERSION, DB_VERSION);
        setMeta(META_KEY_SIZE, String(sizeBytes));
        setMeta(META_KEY_DOWNLOADED_AT, new Date().toISOString());
        setStoredStatus('ready');
        return 'ready';
      }
    }
  }

  // Read again: a download may have finished or failed during the waits above.
  return getBibleDbStatus().status;
}

// ─── Download ────────────────────────────────────────────────────────────────

/**
 * Clamp download progress to [0,1]. Returns -1 when Content-Length is absent
 * (-1 or 0 from expo-file-system), so callers can render an indeterminate bar.
 *
 * NET-14: totalBytesExpectedToWrite is -1 or 0 when the server omits
 * Content-Length — dividing by those values produces negative/Infinity.
 */
export function computeDownloadProgress(
  written: number,
  totalExpected: number,
): number {
  if (totalExpected <= 0) return -1;
  return Math.min(written / totalExpected, 1);
}

/**
 * Download the Bible database file from the backend.
 * Writes to the expo-sqlite directory so it can be opened directly.
 *
 * A caller that arrives during a running download joins it.
 *
 * @param onProgress - Optional callback receiving download progress (0-1)
 * @returns true on success, false on failure
 */
export function downloadBibleDb(
  onProgress?: (progress: number) => void,
): Promise<boolean> {
  if (onProgress) downloadProgressListeners.add(onProgress);
  if (activeDownload) return activeDownload;

  activeDownload = runBibleDbDownload().finally(() => {
    activeDownload = null;
    downloadProgressListeners.clear();
  });
  // After activeDownload is set, so that a listener reads 'downloading'.
  setStoredStatus('downloading');
  return activeDownload;
}

function reportDownloadProgress(progress: number): void {
  downloadProgressListeners.forEach((listener) => listener(progress));
}

async function runBibleDbDownload(): Promise<boolean> {
  logger.log('[BibleDB] Starting download from', DB_DOWNLOAD_URL);

  try {
    // Ensure the SQLite directory exists
    const dirInfo = await getInfoAsync(SQLITE_DIR);
    if (!dirInfo.exists) {
      await makeDirectoryAsync(SQLITE_DIR, { intermediates: true });
      logger.log('[BibleDB] Created SQLite directory');
    }

    // Remove any partial previous download
    const existingFile = await getInfoAsync(DB_FILE_PATH);
    if (existingFile.exists) {
      await deleteBibleFile();
    }

    // Download with progress tracking via legacy API. Include the same app headers
    // used by fetch() calls so Cloudflare allows api.unfoldapp.co binary downloads.
    const downloadHeaders = await getAuthHeaders();
    delete downloadHeaders['Content-Type'];

    const downloadResumable = createDownloadResumable(
      DB_DOWNLOAD_URL,
      DB_FILE_PATH,
      { headers: downloadHeaders },
      (downloadProgress) => {
        reportDownloadProgress(computeDownloadProgress(
          downloadProgress.totalBytesWritten,
          downloadProgress.totalBytesExpectedToWrite,
        ));
      },
    );

    const result = await downloadResumable.downloadAsync();

    if (!result || result.status !== 200) {
      const statusCode = result?.status ?? 'unknown';
      throw new Error(`Download failed with status ${statusCode}`);
    }

    // Verify the file was written
    const fileInfo = await getInfoAsync(DB_FILE_PATH);
    if (!fileInfo.exists) {
      throw new Error('File not found after download');
    }

    const sizeBytes = 'size' in fileInfo ? (fileInfo.size ?? 0) : 0;

    // Sanity check: the Bible DB should be at least 5 MB
    if (sizeBytes < 5 * 1024 * 1024) {
      throw new Error(`Downloaded file too small (${sizeBytes} bytes), likely corrupt`);
    }

    // Verify the DB can be opened and has the expected tables
    const verified = await verifyDownloadedDb();
    if (!verified) {
      throw new Error('Database verification failed — tables or data missing');
    }

    setMeta(META_KEY_DOWNLOADED_AT, new Date().toISOString());
    setMeta(META_KEY_VERSION, DB_VERSION);
    setMeta(META_KEY_SIZE, String(sizeBytes));
    setStoredStatus('ready');

    logger.log('[BibleDB] Download complete', { sizeBytes });
    reportDownloadProgress(1);
    return true;
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown download error';
    logger.error('[BibleDB] Download failed:', message);

    // Clean up partial download
    try {
      await deleteBibleFile();
    } catch {
      // Ignore cleanup errors
    }

    // Only now, because a retry during the cleanup would join this dead download.
    setStoredStatus('error', message);

    return false;
  }
}

/**
 * Verify that a freshly downloaded database has the expected schema and data.
 */
async function verifyDownloadedDb(): Promise<boolean> {
  try {
    const db = await openDatabaseAsync(DB_FILENAME);

    // Check books table
    const bookCount = await db.getFirstAsync<{ count: number }>(
      'SELECT COUNT(*) as count FROM books',
    );
    if (!bookCount || bookCount.count !== 66) {
      logger.error('[BibleDB] Verification failed: expected 66 books, got', bookCount?.count);
      await db.closeAsync();
      return false;
    }

    // Check verses table has substantial data (both translations)
    const verseCount = await db.getFirstAsync<{ count: number }>(
      'SELECT COUNT(*) as count FROM verses',
    );
    if (!verseCount || verseCount.count < 50000) {
      logger.error('[BibleDB] Verification failed: too few verses', verseCount?.count);
      await db.closeAsync();
      return false;
    }

    await db.closeAsync();
    return true;
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    logger.error('[BibleDB] Verification error:', message);
    return false;
  }
}

/**
 * Delete the downloaded Bible database and reset status.
 * Useful for re-downloading or debugging.
 */
export async function deleteBibleDb(): Promise<void> {
  if (opening) await opening;
  // Close any open connection first
  if (dbInstance) {
    try {
      await dbInstance.closeAsync();
    } catch {
      // Ignore close errors
    }
    dbInstance = null;
  }

  try {
    await deleteBibleFile();
  } catch {
    // Ignore if file doesn't exist
  }

  setMeta(META_KEY_DOWNLOADED_AT, null);
  setMeta(META_KEY_VERSION, null);
  setMeta(META_KEY_SIZE, null);
  setStoredStatus('not_downloaded');

  logger.log('[BibleDB] Database deleted and status reset');
}

// ─── Open connection ─────────────────────────────────────────────────────────

/**
 * Open or return the singleton SQLite database connection.
 * Returns null if the database hasn't been downloaded yet.
 */
export async function openBibleDb(): Promise<SQLiteDatabase | null> {
  if (dbInstance) return dbInstance;
  // Nobody reads before the text is mended.
  opening ??= openAndMend().finally(() => { opening = null; });
  return opening;
}

async function openAndMend(): Promise<SQLiteDatabase | null> {
  const status = await verifyBibleDb();
  if (status !== 'ready') {
    logger.warn('[BibleDB] Cannot open — status is', status);
    return null;
  }

  try {
    const db = await openDatabaseAsync(DB_FILENAME);

    // Performance PRAGMAs — optimized for read-heavy Bible queries
    try {
      await db.execAsync(`
        PRAGMA journal_mode = WAL;
        PRAGMA synchronous = NORMAL;
        PRAGMA cache_size = -8000;
        PRAGMA mmap_size = 30000000;
        PRAGMA temp_store = MEMORY;
      `);
      logger.log('[BibleDB] Performance PRAGMAs applied');
    } catch (pragmaError: unknown) {
      // Non-fatal — PRAGMAs enhance performance but DB works without them
      const msg = pragmaError instanceof Error ? pragmaError.message : 'Unknown error';
      logger.warn('[BibleDB] PRAGMA setup failed (non-fatal):', msg);
    }

    try {
      await repairBibleText(db);
    } catch (error: unknown) {
      // The Bible still opens. The next start tries again.
      logger.warn('[BibleDB] Text repair failed (non-fatal):', error instanceof Error ? error.message : 'Unknown error');
    }

    dbInstance = db;
    logger.log('[BibleDB] Database opened');
    return db;
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    logger.error('[BibleDB] Failed to open database:', message);
    return null;
  }
}

// ─── Query: Chapter ──────────────────────────────────────────────────────────

/**
 * Get all verses for a specific book/chapter/translation.
 *
 * @param bookId     - Book ID (1-66)
 * @param chapter    - Chapter number (1-based)
 * @param translation - 'BSB' or 'KJV' (defaults to 'BSB')
 * @returns Array of verses sorted by verse number, or empty array on error
 */
export async function getChapter(
  bookId: number,
  chapter: number,
  translation: BibleTranslation = 'BSB',
): Promise<BibleVerse[]> {
  try {
    const db = await openBibleDb();
    if (!db) return [];

    const rows = await db.getAllAsync<{
      id: number;
      book_id: number;
      chapter: number;
      verse: number;
      text: string;
      translation: string;
    }>(
      `SELECT id, book_id, chapter, verse, text, translation
       FROM verses
       WHERE book_id = ? AND chapter = ? AND translation = ?
       ORDER BY verse ASC`,
      [bookId, chapter, translation],
    );

    return rows.map(row => ({
      id: row.id,
      bookId: row.book_id,
      chapter: row.chapter,
      verse: row.verse,
      text: row.text,
      translation: row.translation as BibleTranslation,
    }));
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    logger.error('[BibleDB] getChapter failed:', message);
    return [];
  }
}

// ─── Query: Verse by Reference ───────────────────────────────────────────────

/**
 * Get a single verse or a range of verses.
 *
 * @param bookId      - Book ID (1-66)
 * @param chapter     - Chapter number
 * @param verseStart  - Starting verse number
 * @param verseEnd    - Ending verse number (inclusive). If omitted, returns only verseStart.
 * @param translation - 'BSB' or 'KJV' (defaults to 'BSB')
 */
export async function getVerseByReference(
  bookId: number,
  chapter: number,
  verseStart: number,
  verseEnd?: number,
  translation: BibleTranslation = 'BSB',
): Promise<BibleVerse[]> {
  try {
    const db = await openBibleDb();
    if (!db) return [];

    const endVerse = verseEnd ?? verseStart;

    const rows = await db.getAllAsync<{
      id: number;
      book_id: number;
      chapter: number;
      verse: number;
      text: string;
      translation: string;
    }>(
      `SELECT id, book_id, chapter, verse, text, translation
       FROM verses
       WHERE book_id = ? AND chapter = ? AND verse >= ? AND verse <= ? AND translation = ?
       ORDER BY verse ASC`,
      [bookId, chapter, verseStart, endVerse, translation],
    );

    return rows.map(row => ({
      id: row.id,
      bookId: row.book_id,
      chapter: row.chapter,
      verse: row.verse,
      text: row.text,
      translation: row.translation as BibleTranslation,
    }));
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    logger.error('[BibleDB] getVerseByReference failed:', message);
    return [];
  }
}

/**
 * The verses at these places, in the order they are given. A place this
 * translation leaves out is skipped.
 */
export async function getVersesAt(
  places: readonly { bookId: number; chapter: number; verse: number }[],
  translation: BibleTranslation = 'BSB',
): Promise<BibleVerse[]> {
  if (places.length === 0) return [];
  const db = await openBibleDb();
  if (!db) throw new Error('The Bible didn’t open');

  const rows = await db.getAllAsync<{ id: number; book_id: number; chapter: number; verse: number; text: string }>(
    `SELECT id, book_id, chapter, verse, text
     FROM verses
     WHERE translation = ? AND (book_id, chapter, verse) IN (VALUES ${places.map(() => '(?,?,?)').join(',')})`,
    [translation, ...places.flatMap((place) => [place.bookId, place.chapter, place.verse])],
  );
  const found = new Map(rows.map((row) => [`${row.book_id}:${row.chapter}:${row.verse}`, row]));

  return places.flatMap((place) => {
    const row = found.get(`${place.bookId}:${place.chapter}:${place.verse}`);
    return row ? [{ id: row.id, ...place, text: row.text, translation }] : [];
  });
}

// ─── Query: FTS5 Search ──────────────────────────────────────────────────────

interface SearchOptions {
  place?: SearchPlace;
  order?: SearchOrder;
  /** How many matches to pass over, to read on where the last ones ended. */
  offset?: number;
}

/** "Micah 6:" and "John 99:1" are not words to look for. */
function isBrokenReference(query: string): boolean {
  const start = query.trim().match(/^((?:[123]\s*)?[A-Za-z][A-Za-z\s.]*?)\s*\d/);
  return start !== null && resolveBookName(start[1]) !== null;
}

/**
 * The verses of a reference, or else the verses that have these words. English
 * endings don't matter: "love" finds "loved" too. Throws when the search fails.
 */
export async function searchBible(
  query: string,
  translation?: BibleTranslation,
  limit: number = 50,
  { place = 'all', order = 'best', offset = 0 }: SearchOptions = {},
): Promise<BibleSearchResult[]> {
  if (!query.trim()) return [];

  try {
    const db = await openBibleDb();
    if (!db) return [];

    const reference = placeTyped(query);
    if (reference) {
      const clauses = ['book_id = ?', 'chapter = ?'];
      const params: (string | number)[] = [reference.bookId, reference.chapter];
      if (reference.verse !== undefined) {
        clauses.push('verse >= ?', 'verse <= ?');
        params.push(reference.verse, reference.verseEnd ?? reference.verse);
      }
      if (translation) {
        clauses.push('translation = ?');
        params.push(translation);
      }

      const rows = await db.getAllAsync<{
        id: number;
        book_id: number;
        chapter: number;
        verse: number;
        text: string;
        translation: string;
      }>(
        `SELECT id, book_id, chapter, verse, text, translation
         FROM verses
         WHERE ${clauses.join(' AND ')}
         ORDER BY translation ASC, verse ASC`,
        params,
      );

      const translations: BibleTranslation[] = translation ? [translation] : ['BSB', 'KJV'];
      const validRows = translations.flatMap((version) => {
        const versionRows = rows.filter(row => row.translation === version);
        const expected = expectedVerseNumbers({
          translation: version,
          bookId: reference.bookId,
          chapter: reference.chapter,
          verseStart: reference.verse,
          verseEnd: reference.verseEnd,
        });
        return expected && versesMatchExpected(versionRows, expected) ? versionRows : [];
      });

      return validRows.map(row => ({
        id: row.id,
        bookId: row.book_id,
        chapter: row.chapter,
        verse: row.verse,
        text: row.text,
        translation: row.translation as BibleTranslation,
        marked: row.text,
      }));
    }

    const words = fullTextQuery(query);
    if (!words || isBrokenReference(query)) return [];

    const clauses = ['verses_fts MATCH ?'];
    const params: (string | number)[] = [words];
    if (translation) {
      clauses.push('v.translation = ?');
      params.push(translation);
    }
    if (place !== 'all') {
      clauses.push('v.book_id BETWEEN ? AND ?');
      params.push(...booksOf(place));
    }
    const rows = await db.getAllAsync<{
      id: number;
      book_id: number;
      chapter: number;
      verse: number;
      text: string;
      translation: string;
      marked: string;
    }>(
      `SELECT v.id, v.book_id, v.chapter, v.verse, v.text, v.translation,
         highlight(verses_fts, 0, '${LIT_FROM}', '${LIT_TO}') AS marked
       FROM verses_fts
       JOIN verses v ON v.id = verses_fts.rowid
       WHERE ${clauses.join(' AND ')}
       ORDER BY ${order === 'best' ? 'rank, v.id' : 'v.book_id, v.chapter, v.verse, v.translation'}
       LIMIT ? OFFSET ?`,
      [...params, limit, offset],
    );

    return rows.map(row => ({
      id: row.id,
      bookId: row.book_id,
      chapter: row.chapter,
      verse: row.verse,
      text: row.text,
      translation: row.translation as BibleTranslation,
      marked: row.marked,
    }));
  } catch (error: unknown) {
    logger.error('[BibleDB] searchBible failed:', error instanceof Error ? error.message : 'Unknown error');
    throw error;
  }
}

/** How many verses of each book have these words, in the order of the Bible. Throws when that fails. */
export async function countMatches(query: string, translation: BibleTranslation): Promise<BookCount[]> {
  const words = fullTextQuery(query);
  if (!words || isBrokenReference(query)) return [];
  try {
    const db = await openBibleDb();
    if (!db) return [];
    return await db.getAllAsync<BookCount>(
      `SELECT v.book_id AS bookId, COUNT(*) AS count
       FROM verses_fts
       JOIN verses v ON v.id = verses_fts.rowid
       WHERE verses_fts MATCH ? AND v.translation = ?
       GROUP BY v.book_id
       ORDER BY v.book_id`,
      [words, translation],
    );
  } catch (error: unknown) {
    logger.error('[BibleDB] countMatches failed:', error instanceof Error ? error.message : 'Unknown error');
    throw error;
  }
}

// ─── Query: Chapter verse count ──────────────────────────────────────────────

/**
 * Get the number of the last verse in a specific chapter. A translation can leave
 * verses out, so there may be fewer of them than this.
 * Useful for building chapter navigation UI.
 */
export async function getChapterVerseCount(
  bookId: number,
  chapter: number,
  translation: BibleTranslation = 'BSB',
): Promise<number> {
  try {
    const db = await openBibleDb();
    if (!db) return 0;

    const result = await db.getFirstAsync<{ count: number }>(
      `SELECT MAX(verse) as count FROM verses
       WHERE book_id = ? AND chapter = ? AND translation = ?`,
      [bookId, chapter, translation],
    );

    return result?.count ?? 0;
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    logger.error('[BibleDB] getChapterVerseCount failed:', message);
    return 0;
  }
}
