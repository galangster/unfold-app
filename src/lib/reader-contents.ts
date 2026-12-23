import type { DevotionalDay } from '@/lib/store';
import type { OneThing } from '@/lib/reading-ending';
import type { ReaderSection } from '@/components/reading/DevotionalContent';

/** Rows for the reader Contents tab: the two fixed sections, then only what the day has. */
export interface ReaderContentsRow {
  section: ReaderSection;
  label: string;
  detail?: string;
}

/** `oneThing` is what the reading ends with; the other kind lives in More from this day. */
export function buildReaderContents(day: DevotionalDay, oneThing?: OneThing, reflectionFacing = false): ReaderContentsRow[] {
  const rows: ReaderContentsRow[] = [
    { section: 'scripture', label: 'Scripture', detail: day.scriptureReference },
    { section: 'devotional', label: 'Devotional', detail: day.title },
  ];
  const questions = oneThing && !reflectionFacing
    ? Number(oneThing === 'question')
    : day.reflectionQuestions?.length ?? 0;
  if (questions > 0) {
    rows.push({ section: 'reflection', label: 'For reflection', detail: `${questions} ${questions === 1 ? 'question' : 'questions'}` });
  }
  if (day.act && (!oneThing || oneThing === 'act')) rows.push({ section: 'act', label: 'Today', detail: 'One act for today' });
  if (day.closingPrayer) rows.push({ section: 'prayer', label: 'A prayer' });
  return rows;
}
