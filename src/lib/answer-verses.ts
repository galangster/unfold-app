import TOUCHED from '@/constants/touched-verses.json';

/**
 * One verse of the Berean Standard Bible: its place in the Bible, counted from 0, its name, and its words.
 * `scripts/check-touched-verses.mjs` holds them to the app's Bible file.
 */
export interface BibleVerse { n: number; reference: string; text: string }

/** Verses that say something on their own. A finger on the field finds the nearest of these. */
const VERSES = new Map((TOUCHED as [number, string, string][]).map(([n, reference, text]) => [n, { n, reference, text }]));
/** Two of them begin in the middle of a sentence, and are only here for the answers they belong to. */
export const TOUCHED_VERSES: readonly number[] = [...VERSES.values()].filter(({ text }) => /^[“‘]?[A-Z]/.test(text)).map(({ n }) => n);
export const verseAt = (n: number): BibleVerse | undefined => VERSES.get(n);

/** The verse that lights with an answer, and the part of it that answers. */
export interface AnswerVerse { n: number; says: string }

const NAMED: AnswerVerse = { n: 18506, says: 'I have called you by your name; you are Mine!' };
const KNOWN: AnswerVerse = { n: 16240, says: 'O LORD, You have searched me and known me.' };
const HOPED: AnswerVerse = { n: 29351, says: 'He who began a good work in you will carry it on to completion' };

const FAITH: Record<string, AnswerVerse> = {
  new: { n: 19648, says: 'You will seek Me and find Me when you search for Me with all your heart.' },
  growing: { n: 30524, says: 'But grow in the grace and knowledge of our Lord and Savior Jesus Christ.' },
  mature: { n: 13942, says: 'He is like a tree planted by streams of water' },
};
const SEASON: Record<string, AnswerVerse> = {
  student: { n: 29743, says: 'Let no one despise your youth' },
  building: { n: 16843, says: 'Commit your works to the LORD' },
  midlife: { n: 29181, says: 'Let us not grow weary in well-doing' },
  reflective: { n: 15390, says: 'So teach us to number our days' },
};
const OBSTACLE: Record<string, AnswerVerse> = {
  busy: { n: 23487, says: 'Come to Me, all you who are weary and burdened, and I will give you rest.' },
  distracted: { n: 25397, says: 'But only one thing is necessary.' },
  alone: { n: 24212, says: 'And surely I am with you always' },
  doubt: { n: 24558, says: 'I do believe; help my unbelief!' },
  consistency: { n: 20377, says: 'They are new every morning; great is Your faithfulness!' },
  boring: { n: 15916, says: 'Open my eyes that I may see wondrous things from Your law.' },
  guilt: { n: 28102, says: 'Therefore, there is now no condemnation for those who are in Christ Jesus.' },
  understanding: { n: 16003, says: 'Your word is a lamp to my feet and a light to my path.' },
  motivation: { n: 18451, says: 'But those who wait upon the LORD will renew their strength' },
};
/** As many of the things in the way as leave room for the other answers. */
const MOST_OBSTACLES = 3;

export interface Answers {
  name?: string;
  aboutMe?: string;
  faithBackground?: string | null;
  lifeStage?: string | null;
  obstacles?: readonly string[];
  aspiration?: string;
}

/** Every verse that is lit by what someone has told us so far, in the order they were asked. */
export function versesFor(answers: Answers): { step: string; verse: AnswerVerse }[] {
  const lit: { step: string; verse: AnswerVerse | undefined }[] = [
    { step: 'name', verse: answers.name?.trim() ? NAMED : undefined },
    { step: 'aboutMe', verse: answers.aboutMe?.trim() ? KNOWN : undefined },
    { step: 'stylePreferences1', verse: FAITH[answers.faithBackground ?? ''] },
    { step: 'lifeStage', verse: SEASON[answers.lifeStage ?? ''] },
    // The last ones chosen are the ones just asked for.
    ...(answers.obstacles ?? []).filter((value) => value in OBSTACLE).slice(-MOST_OBSTACLES).map((value) => ({ step: 'obstacles', verse: OBSTACLE[value] })),
    { step: 'aspiration', verse: answers.aspiration?.trim() ? HOPED : undefined },
  ];
  return lit.filter((one): one is { step: string; verse: AnswerVerse } => one.verse !== undefined);
}

/** Everything an answer can light, for the test that holds each to its verse. */
export const ANSWER_VERSES: readonly AnswerVerse[] = [NAMED, KNOWN, HOPED, ...Object.values(FAITH), ...Object.values(SEASON), ...Object.values(OBSTACLE)];
