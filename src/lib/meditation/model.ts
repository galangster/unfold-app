/**
 * What a guided meditation is made of. A meditation names a practice, a passage
 * and the lines that are its own. The practice gives it an order of parts, and
 * `assemble` turns the two into minutes when it is played.
 */

/** The parts a session goes through, and what a reader sees them called. */
export const PARTS = {
  arrive: 'Arrive',
  breath: 'Breathe',
  body: 'Rest your body',
  word: 'One word',
  dwell: 'Stay with the passage',
  imagine: 'Step inside',
  review: 'Look back',
  speak: 'Speak',
  listen: 'Listen',
  declare: 'Hold on to this',
  sendOff: 'Go',
} as const;
export type PartKind = keyof typeof PARTS;

export type PracticeId = 'dwelling' | 'review' | 'body' | 'story' | 'listening' | 'blessing' | 'psalm' | 'now' | 'sleep';

export interface Practice {
  name: string;
  about: string;
  flow: readonly PartKind[];
}

export const PRACTICES: Record<PracticeId, Practice> = {
  dwelling: { name: 'Stay with a verse', about: 'Hear one passage slowly, until a phrase stays with you.', flow: ['arrive', 'breath', 'word', 'dwell', 'listen', 'speak', 'declare', 'sendOff'] },
  review: { name: 'Look back on the day', about: 'Walk through your day again, with God beside you.', flow: ['arrive', 'breath', 'review', 'speak', 'declare', 'sendOff'] },
  body: { name: 'Body and rest', about: 'Let go of what you are holding, from head to foot.', flow: ['arrive', 'breath', 'body', 'dwell', 'listen', 'sendOff'] },
  story: { name: 'Enter the story', about: 'Stand inside a scene from the Bible and look around.', flow: ['arrive', 'word', 'dwell', 'imagine', 'speak', 'listen', 'sendOff'] },
  listening: { name: 'Listening prayer', about: 'Ask, then leave room for an answer.', flow: ['arrive', 'breath', 'dwell', 'speak', 'listen', 'sendOff'] },
  blessing: { name: 'Blessing', about: 'Pray good things over yourself, someone you love, someone you find hard.', flow: ['arrive', 'breath', 'speak', 'declare', 'listen', 'sendOff'] },
  psalm: { name: 'Pray a psalm', about: 'Borrow words from people who prayed them first.', flow: ['arrive', 'breath', 'word', 'dwell', 'speak', 'listen', 'declare', 'sendOff'] },
  now: { name: 'Right now', about: 'A few minutes for when it is too much.', flow: ['breath', 'body', 'declare', 'breath', 'sendOff'] },
  sleep: { name: 'Sleep', about: 'Slower and slower, until you are gone.', flow: ['arrive', 'breath', 'body', 'dwell', 'listen'] },
};

export const LENGTHS = ['short', 'standard', 'long'] as const;
export type Length = (typeof LENGTHS)[number];

/** How much is said. */
export const GUIDANCE = ['full', 'some', 'quiet'] as const;
export type Guidance = (typeof GUIDANCE)[number];

export const VOICES = ['phoebe', 'silas'] as const;
export type Voice = (typeof VOICES)[number];

/** Something said once. Without a recording it is only shown, for as long as it takes to read aloud. */
export interface Line {
  /** Never changes, so a line heard before can be passed over. */
  id: string;
  text: string;
  /** In place of words: the meditation's own passage in the reader's Bible, all of it or how it opens. */
  passage?: 'whole' | 'opening';
  /** A recording for each voice, and how long it is in seconds. */
  clips?: Partial<Record<Voice, { source: number; seconds: number }>>;
  /** Left out first when a reader wants fewer words. */
  extra?: true;
}

export interface Meditation {
  id: string;
  title: string;
  /** One line under the title. */
  line: string;
  practice: PracticeId;
  /** As a reader would write it: "Psalm 46:10". */
  reference: string;
  topics: readonly string[];
  /** Its own lines for a part, in place of the shared ones. A part that comes twice takes the second list the second time. */
  says?: Partial<Record<PartKind, readonly (readonly Line[])[]>>;
}

const MINUTES: Record<'now' | 'sleep' | 'other', Record<Length, number>> = {
  now: { short: 3, standard: 3, long: 3 },
  sleep: { short: 15, standard: 25, long: 45 },
  other: { short: 4, standard: 10, long: 18 },
};

/** One that is for right now is always short. */
export const lengthsOf = (practice: PracticeId): readonly Length[] => (practice === 'now' ? ['short'] : LENGTHS);

export const minutesOf = (practice: PracticeId, length: Length): number =>
  MINUTES[practice === 'now' || practice === 'sleep' ? practice : 'other'][length];
