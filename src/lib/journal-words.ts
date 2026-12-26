import type { JournalEntry } from '@/lib/store';

type Written = Pick<JournalEntry, 'content' | 'soapResponses' | 'questionResponses' | 'prayerRequests'>;

/** An entry is replaced when it changes, so its words are read once. */
const read = new WeakMap<Written, string[]>();

/** Everything the reader wrote in an entry, in reading order, without blanks. */
export function entryTexts(entry: Written): string[] {
  const known = read.get(entry);
  if (known) return known;
  const soap = entry.soapResponses;
  const texts = [
    entry.content,
    ...(entry.questionResponses ?? []).map(({ response }) => response),
    soap?.scripture, soap?.observation, soap?.application, soap?.prayer,
    ...(entry.prayerRequests ?? []).flatMap((prayer) => [prayer.text, prayer.how]),
  ].map((text) => (text ?? '').replace(/\s+/g, ' ').trim()).filter(Boolean);
  read.set(entry, texts);
  return texts;
}

/** The first thing the reader wrote in an entry, or nothing for one left blank. */
export function entryWords(entry: Written): string {
  return entryTexts(entry)[0] ?? '';
}

const OPENING = 240;

/** As much of a long page as is worth hearing in a list. */
export function openingWords(words: string): string {
  if (words.length <= OPENING) return words;
  const space = words.lastIndexOf(' ', OPENING);
  return `${words.slice(0, space > 0 ? space : OPENING)}…`;
}
