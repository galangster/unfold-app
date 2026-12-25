import { deleteDatabaseAsync, importDatabaseFromAssetAsync, openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';
import { readPassages, readVerseSteps, readWordSpans, versePlace, type OriginalWord, type PassageSpan, type VerseId, type WordSpan } from '@/lib/bible-study';
import studyData from '../../assets/bible/bible-study-v2.db';

/**
 * Linked passages, translators' notes and the Hebrew and Greek words, read from a
 * database inside the app. `scripts/prepare-bible-study.mjs` makes it.
 * New data gets a new file name, so that a phone doesn't keep the old copy.
 */
const FILE = 'bible-study-v2.db';

let opening: Promise<SQLiteDatabase> | null = null;

async function open(): Promise<SQLiteDatabase> {
  const copyAndOpen = async () => {
    await importDatabaseFromAssetAsync(FILE, { assetId: studyData });
    const db = await openDatabaseAsync(FILE);
    try {
      await db.getFirstAsync('SELECT id FROM links LIMIT 1');
      return db;
    } catch (error) {
      await db.closeAsync();
      throw error;
    }
  };
  try {
    return await copyAndOpen();
  } catch {
    // The app was closed while it copied the file. The broken copy goes first: iOS doesn't write over it.
    await deleteDatabaseAsync(FILE).catch(() => {});
    return copyAndOpen();
  }
}

function openStudyDb(): Promise<SQLiteDatabase> {
  opening ??= open().catch((error: unknown) => {
    opening = null;
    throw error;
  });
  return opening;
}

const places = (count: number) => Array(count).fill('?').join(',');

export interface VerseStudy {
  id: VerseId;
  passages: PassageSpan[];
  notes: string[];
}

/** What is known about these verses, in the order they are given. */
export async function getVerseStudy(ids: readonly VerseId[]): Promise<VerseStudy[]> {
  const db = await openStudyDb();
  const [links, notes] = await Promise.all([
    db.getAllAsync<{ id: number; passages: string }>(`SELECT id, passages FROM links WHERE id IN (${places(ids.length)})`, [...ids]),
    db.getAllAsync<{ id: number; notes: string }>(`SELECT id, notes FROM notes WHERE id IN (${places(ids.length)})`, [...ids]),
  ]);
  const linksOf = new Map(links.map((row) => [row.id, readPassages(row.passages)]));
  const notesOf = new Map(notes.map((row) => [row.id, JSON.parse(row.notes) as string[]]));
  return ids.map((id) => ({ id, passages: linksOf.get(id) ?? [], notes: notesOf.get(id) ?? [] }));
}

/** Which words of these verses, in the Berean Standard Bible, stand for which Hebrew or Greek word. */
export async function getWordSpans(ids: readonly VerseId[]): Promise<Map<VerseId, WordSpan[]>> {
  const db = await openStudyDb();
  const rows = await db.getAllAsync<{ id: number; words: string }>(`SELECT id, words FROM words WHERE id IN (${places(ids.length)})`, [...ids]);
  return new Map(rows.map((row) => [row.id, readWordSpans(row.words, versePlace(row.id).bookId)]));
}

type LexiconRow = { strong: string; word: string; sound: string; meaning: string; count: number };

/** The dictionary's lines for these words, without the verses that have them. */
export async function getWordMeanings(strongs: readonly string[]): Promise<Map<string, LexiconRow>> {
  const db = await openStudyDb();
  const rows = await db.getAllAsync<LexiconRow>(`SELECT strong, word, sound, meaning, count FROM lexicon WHERE strong IN (${places(strongs.length)})`, [...strongs]);
  return new Map(rows.map((row) => [row.strong, row]));
}

export async function getOriginalWord(strong: string): Promise<OriginalWord | null> {
  const db = await openStudyDb();
  const row = await db.getFirstAsync<LexiconRow & { renderings: string; verses: string }>('SELECT * FROM lexicon WHERE strong = ?', [strong]);
  if (!row) return null;
  return {
    ...row,
    renderings: (JSON.parse(row.renderings) as [string, number][]).map(([said, times]) => ({ said, times })),
    verses: readVerseSteps(row.verses),
  };
}
