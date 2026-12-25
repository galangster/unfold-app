/**
 * What a study method needs to be read by hand: phrases to choose from, a
 * psalm's paired lines, a story in steps. It comes with the day as `experience`,
 * written by a model, so nothing in it is trusted. The shape is checked here,
 * and every quoted word must stand in the passage. If anything is off the
 * reader keeps the plain page and never learns there was more.
 *
 * The server has a copy of these limits and checks, so that it saves nothing
 * the app would turn away. A change here has to be made there too.
 */

import { follow, isShaped, plain, readShaped, shapedFault, standsIn, type AnyShaped, type Said, type Verse } from './method-shapes';

export type { Verse } from './method-shapes';

export interface LectioExperience {
  method: 'lectio_divina';
  translation: string;
  /** The passage in short breaths, in order. Each has a thought for whoever stays with it. */
  phrases: { text: string; thought: string }[];
}

export interface PoetryExperience {
  method: 'poetry_psalms';
  translation: string;
  /** Lines that answer each other: the dark one, then the light one. */
  pairs: { verse: number; night: string; morning: string }[];
  /** One line once the morning has come all the way across. */
  after: string;
}

export interface NarrativeExperience {
  method: 'narrative_study';
  translation: string;
  /** The story tightening, a step at a time. */
  beats: { verse: number; text: string }[];
  /** The verse where it gives. */
  turn: { verse: number; text: string };
  meaning: string;
  question: string;
}

/** The first three have a shape of their own here. The rest are in `method-shapes`. */
export type MethodExperience = LectioExperience | PoetryExperience | NarrativeExperience | AnyShaped;

/** What each is called at the top of its screen, and what the button that opens it says. */
export const METHOD_NAMES: Record<MethodExperience['method'], { title: string; invite: string }> = {
  lectio_divina: { title: 'Lectio divina', invite: 'Rest in this passage' },
  poetry_psalms: { title: 'Psalms', invite: 'Bring in the morning' },
  narrative_study: { title: 'Story', invite: 'Feel the story turn' },
  breath_prayer: { title: 'Breath prayer', invite: 'Breathe this passage' },
  scripture_meditation: { title: 'Learn by heart', invite: 'Learn a line by heart' },
  praying_psalms: { title: 'Pray the Psalm', invite: 'Make this prayer yours' },
  lament_study: { title: 'Lament', invite: 'Bring Him what hurts' },
  examen_with_scripture: { title: 'Examen', invite: 'Look back over your day' },
  covenant_study: { title: 'Covenant', invite: 'Hold your end of the promise' },
  soap_journal: { title: 'SOAP', invite: 'Write one small page' },
  swedish_method: { title: 'Three marks', invite: 'Mark up the passage' },
  ignatian_contemplation: { title: 'Step inside', invite: 'Step into the scene' },
  storytelling_renarration: { title: 'Storytelling', invite: 'Sit down and hear it told' },
  character_study: { title: 'One life', invite: 'Walk through one life' },
  parable_study: { title: 'Parable', invite: 'Play the parable out' },
  historical_cultural: { title: 'Back then', invite: 'Look inside their world' },
  expository: { title: 'Line by line', invite: 'Unroll it line by line' },
  inductive_oia: { title: 'See, ask, do', invite: 'Find the word that comes back' },
  word_study: { title: 'Word study', invite: 'Turn one word in the light' },
  rhetorical_analysis: { title: 'How it is built', invite: 'Fold the passage in half' },
  manuscript: { title: 'Manuscript', invite: 'Read it without the numbers' },
  verse_mapping: { title: 'Verse map', invite: 'Map one verse' },
  comparative_translation: { title: 'Two translations', invite: 'Compare two translations' },
  epistle_study: { title: 'Letter', invite: 'Open the letter' },
  typological: { title: 'Shadow and shape', invite: 'See what it was a shadow of' },
  cross_reference: { title: 'Connections', invite: 'Follow it through the Bible' },
  topical: { title: 'One subject', invite: 'Hear several voices on it' },
  thematic_thread: { title: 'One thread', invite: 'Pull the thread' },
  redemptive_historical: { title: 'The whole story', invite: 'Step back to the whole story' },
  prophetic_study: { title: 'Prophecy', invite: 'Look near, then far' },
  wisdom_study: { title: 'Wisdom', invite: 'Weigh two proverbs' },
  discovery_bible_study: { title: 'Around the table', invite: 'Take a seat at the table' },
};

/** How much each screen holds without crowding, on the smallest phone and at the largest text it is drawn in. */
const LIMIT = {
  phrases: [3, 7], phrase: 42, thought: 130,
  pairs: [2, 3], line: 32, after: 36,
  beats: [3, 6], beat: 100, turn: 80, meaning: 120, question: 44,
} as const;

type Raw = Record<string, unknown>;
const isObject = (value: unknown): value is Raw => typeof value === 'object' && value !== null && !Array.isArray(value);

const LETTER = /\p{L}/u;
const words = (value: unknown, most: number): string | null => {
  if (typeof value !== 'string') return null;
  // One run of text: a line break or a hidden character inside it would push the page apart.
  const text = value.replace(/[\s\p{C}]+/gu, ' ').trim();
  return LETTER.test(text) && text.length <= most ? text : null;
};
/** Words of the writer's own. Nothing in them may look quoted, since a quote there is never checked. */
const own = (value: unknown, most: number): string | null => {
  const text = words(value, most);
  return text && !/["\u201C\u201D\u00AB\u00BB]/.test(text) ? text : null;
};
const verseNumber = (value: unknown): number | null =>
  typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : null;

/** Every item read, or nothing at all. */
function each<T>(value: unknown, [least, most]: readonly [number, number], read: (item: Raw) => T | null): T[] | null {
  if (!Array.isArray(value) || value.length < least || value.length > most) return null;
  const items: T[] = [];
  for (const item of value) {
    const one = isObject(item) ? read(item) : null;
    if (!one) return null;
    items.push(one);
  }
  return items;
}

const quote = (item: Raw, most: number) => {
  const verse = verseNumber(item.verse);
  const text = words(item.text, most);
  return verse && text ? { verse, text } : null;
};

/** The day's `experience` for its method, or null if any part is missing, too long or the wrong shape. */
export function parseMethodExperience(method: string | undefined, raw: unknown): MethodExperience | null {
  if (isShaped(method)) return readShaped(method, raw).page;
  if (!isObject(raw)) return null;
  const translation = words(raw.translation, 8);
  if (!translation) return null;

  if (method === 'lectio_divina') {
    const phrases = each(raw.phrases, LIMIT.phrases, (item) => {
      const text = words(item.text, LIMIT.phrase);
      const thought = own(item.thought, LIMIT.thought);
      return text && thought ? { text, thought } : null;
    });
    return phrases ? { method, translation, phrases } : null;
  }
  if (method === 'poetry_psalms') {
    const pairs = each(raw.pairs, LIMIT.pairs, (item) => {
      const verse = verseNumber(item.verse);
      const night = words(item.night, LIMIT.line);
      const morning = words(item.morning, LIMIT.line);
      return verse && night && morning ? { verse, night, morning } : null;
    });
    const after = own(raw.after, LIMIT.after);
    return pairs && after ? { method, translation, pairs, after } : null;
  }
  if (method === 'narrative_study') {
    const beats = each(raw.beats, LIMIT.beats, (item) => quote(item, LIMIT.beat));
    const turn = isObject(raw.turn) ? quote(raw.turn, LIMIT.turn) : null;
    const meaning = own(raw.meaning, LIMIT.meaning);
    const question = own(raw.question, LIMIT.question);
    return beats && turn && meaning && question ? { method, translation, beats, turn, meaning, question } : null;
  }
  return null;
}

/**
 * Whether every quoted word is in the passage, in the verse it claims and in
 * the passage's own order: a phrase after the last, a morning after its night,
 * a story's turn after its steps. `verses` must be the same translation the
 * experience names.
 */
export function quotesStand(experience: MethodExperience, verses: readonly Verse[]): boolean {
  if (verses.length === 0) return false;
  if (isFromShape(experience)) return quotesOf(experience).day.every((one) => standsIn(one, verses)) && shapedFault(experience, verses) === null;
  const verseText = (verse: number) => plain(verses.find((v) => v.verse === verse)?.text ?? '');

  switch (experience.method) {
    case 'lectio_divina':
      return follow(experience.phrases.map((phrase) => phrase.text), plain(verses.map((v) => v.text).join(' ')));
    case 'poetry_psalms':
      return experience.pairs.every((pair) => follow([pair.night, pair.morning], verseText(pair.verse)));
    case 'narrative_study': {
      const steps = [...experience.beats, experience.turn];
      return steps.every((step, i) => i === 0 || step.verse >= steps[i - 1].verse)
        && [...new Set(steps.map((step) => step.verse))].every((verse) =>
          follow(steps.filter((step) => step.verse === verse).map((step) => step.text), verseText(verse)));
    }
  }
}

const isFromShape = (experience: MethodExperience): experience is AnyShaped => isShaped(experience.method);

/** Every quote a page makes: from the day, from elsewhere in the Bible, and from the day in the other translation. */
export const quotesOf = (experience: MethodExperience): Pick<Said, 'day' | 'cites' | 'other'> =>
  (isFromShape(experience) ? readShaped(experience.method, experience).said : { day: [], cites: [], other: [] });

/** "Psalm 30:5, 11" from the chapter's name and the verses quoted. */
export function verseList(chapter: string, verses: readonly number[]): string {
  return `${chapter}:${[...new Set(verses)].join(', ')}`;
}

/** Books with one chapter are often cited by verse alone, as in "Jude 3-5". */
const ONE_CHAPTER = /^(Obadiah|Philemon|2 John|3 John|Jude)\b(?!.*:)/;

/** The chapter a reference starts in: "Daniel 6" from "Daniel 6:16-23". */
export function chapterOf(reference: string): string {
  const alone = ONE_CHAPTER.exec(reference.trim());
  return alone ? `${alone[1]} 1` : reference.replace(/:.*$/, '').trim();
}
