import { WrittenRow } from '@/components/journal/WrittenRow';
import { pageWords, type WrittenPage } from '@/lib/journal-days';
import { openingWords } from '@/lib/journal-words';

/** An entry or a note under a day's heading: the reader's words, then what they belong to. */
export function PageRow({ page, title, when, onPress }: {
  page: WrittenPage;
  /** The reading an entry answers, or the note's name. */
  title?: string;
  /** Said last, such as "2025". */
  when?: string;
  onPress: () => void;
}) {
  const words = pageWords(page);
  const kind = page.kind === 'entry' ? `Day ${page.entry.dayNumber}` : 'Note';
  const meta = [title !== kind ? title : null, kind, when].filter(Boolean);
  return <WrittenRow words={words} meta={meta.join(' · ')} label={[...meta, openingWords(words)].join('. ')} onPress={onPress} />;
}
