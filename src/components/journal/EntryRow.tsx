import { WrittenRow } from '@/components/journal/WrittenRow';
import { englishDate } from '@/lib/english-date';
import { formatJournalDay } from '@/lib/journal-month-groups';
import { entryTexts, entryWords, openingWords } from '@/lib/journal-words';
import type { JournalEntry } from '@/lib/store';
import { wordsAround } from '@/lib/word-search';

/** One written page in the list: its date, the reader's own words, and the day they answer. */
export function EntryRow({ entry, dayTitle, seriesTitle, when, query = '', onPress }: {
  entry: JournalEntry;
  dayTitle?: string;
  seriesTitle?: string;
  /** Said after the day, such as "2 weeks ago". */
  when?: string;
  /** What was searched for. The row shows the words around it. */
  query?: string;
  onPress: () => void;
}) {
  const day = `Day ${entry.dayNumber}`;
  const title = dayTitle ?? seriesTitle;
  // The series goes unsaid beside its day's title, unless it is what was found.
  const found = seriesTitle !== title && seriesTitle && wordsAround(seriesTitle, query) ? seriesTitle : null;
  const words = wordsAround(entryTexts(entry).join(' '), query)
    ?? wordsAround((entry.questionResponses ?? []).map(({ question }) => question).join(' '), query)
    ?? entryWords(entry);
  const written = englishDate(new Date(entry.createdAt), { month: 'long', day: 'numeric' });
  return (
    <WrittenRow
      day={formatJournalDay(entry.createdAt)}
      words={words || title || day}
      meta={[title && title !== day ? title : null, found, day, when].filter(Boolean).join(' · ')}
      label={[`Reflection, day ${entry.dayNumber}${seriesTitle ? `, ${seriesTitle}` : ''}`, written, openingWords(words)].filter(Boolean).join('. ')}
      query={query}
      onPress={onPress}
    />
  );
}
