import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';
import { logger } from '@/lib/logger';
import type { BibleTranslation } from '@/lib/bible-db';
import { labelReference } from '@/lib/bible-translations';
import { MAX_RELATED_VERSES, scriptureWords } from '@/lib/scripture-words';
import { unwrapQuotes } from '@/lib/selection-share';
import { BOOK_PAGE, bookDays, seriesBookHTML, type SeriesBookOptions } from './series-book';
import { skyFigureFor } from './sky-figures';
import type { Devotional } from './store';

export interface PDFExportOptions extends SeriesBookOptions {
  /** The reader's Bible translation, for the words of each passage. */
  translation?: BibleTranslation;
}

/** Sanitize a devotional title into a safe filename */
function sanitizeFilename(title: string): string {
  return title
    .replace(/[^\w\s-]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
}

/**
 * The series with each passage in the Bible's own words, as the reader shows
 * it, and the translation after its reference. A passage the local Bible does
 * not have keeps the reading's own text and a plain reference, without quote
 * marks: the page adds them. Days that are not in the book stay as they are. `bible` is the Bible printed from, if any.
 */
async function withBibleWords(devotional: Devotional, held: Devotional['days'], translation: BibleTranslation = 'BSB'): Promise<{ devotional: Devotional; bible: BibleTranslation | null }> {
  let bible: BibleTranslation | null = null;
  const passage = async (reference: string, fallback: string, maxVerses: number) => {
    const found = reference ? await scriptureWords(reference, translation, { localOnly: true, maxVerses }) : null;
    if (found) bible = translation;
    return { reference: labelReference(reference, found?.translation), text: found?.text ?? unwrapQuotes(fallback ?? '') };
  };
  const days = await Promise.all(devotional.days.map(async (day) => {
    if (!held.includes(day)) return day;
    const scripture = await passage(day.scriptureReference, day.scriptureText, Infinity);
    return {
      ...day,
      scriptureReference: scripture.reference,
      scriptureText: scripture.text,
      crossReferences: day.crossReferences && await Promise.all(day.crossReferences.map(async (ref) => ({
        ...ref,
        ...await passage(ref.reference, ref.text, MAX_RELATED_VERSES),
      }))),
    };
  }));
  return { devotional: { ...devotional, days }, bible };
}

// Export devotional to PDF and share
export async function exportDevotionalToPDF(
  devotional: Devotional,
  options?: PDFExportOptions
): Promise<boolean> {
  try {
    // Guard: devotional must have at least a title and days array
    if (!devotional?.title || !devotional?.days) {
      logger.warn('[PDF Export] Invalid devotional data — missing title or days');
      return false;
    }

    const printed = await withBibleWords(devotional, bookDays(devotional.days, options?.journalEntries), options?.translation);
    const behind = await scriptureWords(skyFigureFor(devotional.id, devotional.createdAt).reference, options?.translation ?? 'BSB', { localOnly: true, maxVerses: 2 }).catch(() => null);
    const html = seriesBookHTML(printed.devotional, { ...options, pictureWords: behind?.text }, printed.bible ?? (behind ? options?.translation ?? 'BSB' : null));

    // Generate PDF (expo-print creates a UUID-named file)
    // The book draws its own margins, so its cover can run to the edges of the paper.
    const { uri } = await Print.printToFileAsync({
      html,
      base64: false,
      ...BOOK_PAGE,
      // Android sizes a printed page's letters by the phone's text size, which would push the cover's words together.
      textZoom: 100,
      margins: { top: 0, right: 0, bottom: 0, left: 0 },
    });

    logger.log('[PDF Export] Generated PDF at:', uri);

    // Copy the file with a clean name to the cache directory
    const sanitizedTitle = sanitizeFilename(devotional.title);
    const desiredName = `${sanitizedTitle || 'Devotional'}.pdf`;
    let finalUri = uri;

    try {
      const sourceFile = new File(uri);
      const cacheDir = Paths.cache;
      const destFile = new File(cacheDir, desiredName);
      // Remove existing file with same name if present
      if (destFile.exists) {
        destFile.delete();
      }
      await sourceFile.move(destFile);
      finalUri = destFile.uri;
      logger.log('[PDF Export] Moved PDF to:', finalUri);
    } catch (moveError: any) {
      logger.warn('[PDF Export] Move failed:', moveError?.message || moveError);
      // Fall back to the original UUID-named file
    }

    // Check if sharing is available
    const isAvailable = await Sharing.isAvailableAsync();

    if (isAvailable) {
      // Share the PDF with the clean filename
      await Sharing.shareAsync(finalUri, {
        mimeType: 'application/pdf',
        dialogTitle: `${devotional.title} - Unfold`,
        UTI: 'com.adobe.pdf',
      });
      return true;
    } else {
      logger.log('[PDF Export] Sharing not available on this platform');
      return false;
    }
  } catch (error) {
    logger.error('[PDF Export] Error:', error);
    return false;
  }
}

// Check if PDF export is supported on this platform
export function isPDFExportSupported(): boolean {
  // PDF export is supported on iOS and Android, not on web
  return Platform.OS !== 'web';
}
