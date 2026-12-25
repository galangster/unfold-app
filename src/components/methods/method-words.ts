import type { Shaped, STORY } from '@/lib/method-shapes';

/**
 * Words that are the same whatever the day's passage is. The touch pages and
 * the plain page both read them from here, so neither says something the other
 * doesn't.
 */

/** Signs God gave people to remember a promise by. */
export const SIGNS = [
  { name: 'A rainbow', ref: 'Genesis 9:13' },
  { name: 'The stars', ref: 'Genesis 15:5' },
  { name: 'A day of rest', ref: 'Exodus 31:17' },
  { name: 'A throne', ref: '2 Samuel 7:16' },
  { name: 'A cup', ref: 'Luke 22:20' },
] as const;

export const SOAP_PARTS = [
  { letter: 'S', name: 'Scripture', ask: 'Pick the line that stands out.' },
  { letter: 'O', name: 'Observation', ask: 'What do you see in it?' },
  { letter: 'A', name: 'Application', ask: 'What does it change today?' },
  { letter: 'P', name: 'Prayer', ask: 'Tell God about it.' },
] as const;

export const STORY_PARTS: readonly { id: (typeof STORY)[number]; name: string; says: string }[] = [
  { id: 'creation', name: 'Creation', says: 'God makes it good.' },
  { id: 'fall', name: 'The fall', says: 'People hide from Him.' },
  { id: 'rescue', name: 'Rescue', says: 'Jesus comes to find them.' },
  { id: 'all things new', name: 'All things new', says: 'God comes to stay.' },
];
/** Where the story ends, in the translations on the phone. */
export const STORY_END = {
  ref: 'Revelation 21:3',
  BSB: 'Behold, the dwelling place of God is with man, and He will dwell with them.',
  KJV: 'Behold, the tabernacle of God is with men, and he will dwell with them,',
} as const;
export const storyEnd = (translation: string) => (translation === 'KJV' ? STORY_END.KJV : STORY_END.BSB);

/** Seven chairs at the table: four questions that are always the same around the three about the passage. */
export const discoverySeats = (page: Shaped<'discovery_bible_study'>) => [
  { asks: 'What are you thankful for?', says: 'Start here, before the story.' },
  { asks: 'What is hard right now?', says: 'Say one true thing.' },
  { asks: 'Tell the story in your own words.', says: page.retell },
  { asks: 'What does it show you about God?', says: page.god },
  { asks: 'What does it show you about people?', says: page.people },
  { asks: 'What will you do about it?', says: page.act },
  { asks: 'Who will you tell?', says: 'This chair is for them.' },
];

export const storyFrom = (told: 'quoted' | 'retold' | 'imagined', verse: number, cited: (verse: number) => string) =>
  (told === 'quoted' ? cited(verse) : told === 'retold' ? `Retold from ${cited(verse)}` : 'We are imagining this');

export const steadyLine = (steady: string) => `The level line is ${steady}.`;
export const languageOf = (strong: string) => (strong.startsWith('G') ? 'Greek' : 'Hebrew');
export const otherOf = (translation: string) => (translation === 'KJV' ? 'BSB' : 'KJV');
const COUNTS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];
/** A small number at the start of a line. */
export const counted = (count: number) => COUNTS[count] ?? String(count);
/** A short sentence, with a full stop if it came without one. */
export const ended = (text: string) => (/[.?!]$/.test(text) ? text : `${text}.`);
