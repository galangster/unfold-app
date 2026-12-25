import type { SQLiteDatabase } from 'expo-sqlite';
import repairs from './bible-text-repairs.json';

/** Raise this whenever the list of repairs changes, so that phones go through it again. */
const REPAIRED = 1;

const letters = (text: string) => text.replace(/[\s-]/g, '');

/** The verse as it should read, for what counts its words: the study data was made from the mended text. */
export function mendedText(verse: { bookId: number; chapter: number; verse: number; translation: string; text: string }): string {
  const repair = repairs.find((one) => (
    one.bookId === verse.bookId && one.chapter === verse.chapter && one.verse === verse.verse && one.translation === verse.translation
  ));
  return repair && letters(repair.text) === letters(verse.text) ? repair.text : verse.text;
}

/**
 * Sets apart the words that the Bible file has run together ("O Daughter of Zion!Shout"),
 * mostly in Zechariah 9 to 13. The right spaces come from the Berean Standard Bible's own
 * files. It is done once for each downloaded file, in the search index too.
 */
export async function repairBibleText(db: SQLiteDatabase): Promise<void> {
  const version = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  if ((version?.user_version ?? 0) >= REPAIRED) return;
  await db.withTransactionAsync(async () => {
    for (const { bookId, chapter, verse, translation, text } of repairs) {
      const row = await db.getFirstAsync<{ id: number; text: string }>(
        'SELECT id, text FROM verses WHERE book_id = ? AND chapter = ? AND verse = ? AND translation = ?',
        [bookId, chapter, verse, translation],
      );
      // Only spaces and hyphens may change. A later file with other words keeps them.
      if (!row || row.text === text || letters(row.text) !== letters(text)) continue;
      await db.runAsync("INSERT INTO verses_fts(verses_fts, rowid, text) VALUES ('delete', ?, ?)", [row.id, row.text]);
      await db.runAsync('UPDATE verses SET text = ? WHERE id = ?', [text, row.id]);
      await db.runAsync('INSERT INTO verses_fts(rowid, text) VALUES (?, ?)', [row.id, text]);
    }
    await db.execAsync(`PRAGMA user_version = ${REPAIRED}`);
  });
}
