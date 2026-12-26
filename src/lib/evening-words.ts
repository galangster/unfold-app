/**
 * What an evening says: five small things from the day, each with a few words
 * of prayer, and the verse at the end. There is always one: with no signal and
 * nothing saved, the same five turns come from the Psalms.
 */
import { fetchVerse, fetchVerseLocal } from '@/lib/bible-api';
import { formatScriptureReference } from '@/lib/bible-constants';
import { labelReference } from '@/lib/bible-translations';
import { generateExamen, savedExamen, type ExamenContext, type ExamenInput, type ExamenPrayer } from '@/lib/examen-service';
import type { JournalEntry } from '@/lib/store';

export interface EveningLight {
  /** Under the light. */
  label: string;
  /** The reader wrote it, so it may be cut short there. */
  own?: boolean;
  /** What stands there where the label has no room. */
  plain?: string;
  /** Over its words. */
  title: string;
  words: string;
}
export interface EveningVerse {
  text: string;
  reference: string;
}
export interface EveningWords {
  lights: EveningLight[];
  /** The line under the prayer on its plain page. */
  closingLine: string | null;
}

/** Berean Standard Bible. */
const PSALMS: readonly EveningLight[] = [
  { label: 'What was good', title: 'Psalm 103:2', words: 'Bless the LORD, O my soul, and do not forget all His kind deeds.' },
  { label: 'Where God was', title: 'Psalm 139:7', words: 'Where can I go to escape Your Spirit? Where can I flee from Your presence?' },
  { label: 'What was hard', title: 'Psalm 34:18', words: 'The LORD is near to the brokenhearted; He saves the contrite in spirit.' },
  { label: 'What you carry', title: 'Psalm 55:22', words: 'Cast your burden upon the LORD and He will sustain you; He will never let the righteous be shaken.' },
  { label: 'Tomorrow', title: 'Psalm 30:5', words: 'Weeping may stay the night, but joy comes in the morning.' },
];
const LAST_VERSE: EveningVerse = { text: 'Cast all your anxiety on Him, because He cares for you.', reference: '1 Peter 5:7 BSB' };

/** The fourth of the five is what someone carries. */
const CARRIED = 3;
/** Nobody waits longer than this for words: then they come from the phone (ms). Until then the page says that it gathers their day. */
const WAITS = 14_000;
const VERSE_WAITS = 4000;
/** A verse longer than this is too much to end a day on (letters). */
const MOST = 260;
const DAY_MS = 24 * 60 * 60 * 1000;
/** A prayer older than this may have been left behind (days). */
const RECENT = 45;

/**
 * The newest prayer a reader wrote that is still open, for the evening to hand
 * over. Not from a journal that is under lock: these words stand on the page.
 */
export function openPrayerOf(entries: readonly Pick<JournalEntry, 'prayerRequests'>[], locks: boolean, now: Date): string | undefined {
  if (locks) return undefined;
  let newest: { text: string; at: number } | undefined;
  for (const entry of entries) {
    for (const prayer of entry.prayerRequests ?? []) {
      const at = Date.parse(prayer.createdAt);
      const text = prayer.text.trim();
      if (prayer.isAnswered || !text || !(now.getTime() - at < RECENT * DAY_MS) || (newest && newest.at >= at)) continue;
      newest = { text, at };
    }
  }
  return newest?.text;
}

/**
 * The reader's own prayer under the fourth light, in their words. A Psalm
 * answers it, picked on the phone: the evening doesn't send what they asked for to the AI.
 */
const withTheirs = (lights: readonly EveningLight[], openPrayer?: string): EveningLight[] => (
  lights.map((light, index) => (index === CARRIED && openPrayer ? { ...PSALMS[index], label: openPrayer, own: true, plain: PSALMS[index].label } : light))
);

const fromPrayer = (prayer: ExamenPrayer, openPrayer?: string): EveningWords => ({
  lights: withTheirs(prayer.movements.map(({ title, prayer: words }, index) => ({ label: title, plain: PSALMS[index].label, title, words })), openPrayer),
  closingLine: prayer.closingLine,
});

/** The same evening without the day's own prayer. */
export const wordsFromThePsalms = (openPrayer?: string): EveningWords => ({ lights: withTheirs(PSALMS, openPrayer), closingLine: 'Amen.' });

const orAfter = <T>(ms: number, asked: Promise<T | null>): Promise<T | null> => {
  let timer: ReturnType<typeof setTimeout>;
  const waited = new Promise<null>((resolve) => { timer = setTimeout(() => resolve(null), ms); });
  return Promise.race([asked.catch(() => null), waited]).finally(() => clearTimeout(timer));
};

/**
 * Tonight's words, written when the evening is opened. Without a signal, or with
 * one that is slow, they come from the phone. A prayer that comes too late is
 * kept for the next time the evening is opened.
 */
export async function eveningWords(input: ExamenInput, context: ExamenContext, now: Date, openPrayer?: string): Promise<EveningWords> {
  const prayer = await orAfter(WAITS, generateExamen(input, context, now)) ?? savedExamen(context, now);
  return prayer ? fromPrayer(prayer, openPrayer) : wordsFromThePsalms(openPrayer);
}

const plain = (text: string) => text.replace(/[⁰¹²³⁴-⁹]+\s*/g, '').replace(/\s+/g, ' ').trim();

/** The verse a day ends on, from the Bible on the phone if it is there. A long passage gives its last verse. */
export async function eveningVerse(reference: string | undefined): Promise<EveningVerse> {
  if (!reference) return LAST_VERSE;
  const local = await fetchVerseLocal(reference, 'BSB').catch(() => null);
  const found = local ?? await orAfter(VERSE_WAITS, fetchVerse(reference));
  if (!found) return LAST_VERSE;
  const text = plain(found.text);
  if (text && text.length <= MOST) return { text, reference: labelReference(found.reference, found.translation) };
  const last = found.passage?.verses.at(-1);
  if (!found.passage || !last || last.text.length > MOST) return LAST_VERSE;
  return {
    text: plain(last.text),
    reference: labelReference(formatScriptureReference(found.passage.bookName, found.passage.chapter, last.verse), found.translation),
  };
}
