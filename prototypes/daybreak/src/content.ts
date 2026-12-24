/** One day of sample data. Nothing here is a reader's. Scripture: the Berean Standard Bible, as on the design page. */
export const PSALM: readonly string[] = [
  "The LORD is my light and my salvation\u2060—whom shall I fear? The LORD is the stronghold of my life\u2060—whom shall I dread?",
  "When the wicked came upon me to devour my flesh, my enemies and foes stumbled and fell.",
  "Though an army encamps around me, my heart will not fear; though a war breaks out against me, I will keep my trust.",
  "One thing I have asked of the LORD; this is what I desire: to dwell in the house of the LORD all the days of my life, to gaze on the beauty of the LORD and seek Him in His temple.",
  "For in the day of trouble He will hide me in His shelter; He will conceal me under the cover of His tent; He will set me high upon a rock.",
  "Then my head will be held high above my enemies around me. At His tabernacle I will offer sacrifices with shouts of joy; I will sing and make music to the LORD.",
  "Hear, O LORD, my voice when I call; be merciful and answer me.",
  "My heart said, “Seek His face.” Your face, O LORD, I will seek.",
  "Hide not Your face from me, nor turn away Your servant in anger. You have been my helper; do not leave me or forsake me, O God of my salvation.",
  "Though my father and mother forsake me, the LORD will receive me.",
  "Teach me Your way, O LORD, and lead me on a level path, because of my oppressors.",
  "Do not hand me over to the will of my foes, for false witnesses rise up against me, breathing out violence.",
  "Still I am certain to see the goodness of the LORD in the land of the living.",
  "Wait patiently for the LORD; be strong and courageous. Wait patiently for the LORD!"
];

/** The part of each verse to carry out of the reading: a whole thought, in the verse's own order and wording. */
export const SHORT: readonly string[] = [
  'The LORD is my light and my salvation.',
  'My enemies and foes stumbled and fell.',
  'Though an army encamps around me, my heart will not fear.',
  'To dwell in the house of the LORD all the days of my life.',
  'He will set me high upon a rock.',
  'I will sing and make music to the LORD.',
  'Hear, O LORD, my voice when I call; be merciful and answer me.',
  'Your face, O LORD, I will seek.',
  'You have been my helper; do not leave me or forsake me, O God of my salvation.',
  'Though my father and mother forsake me, the LORD will receive me.',
  'Teach me Your way, O LORD, and lead me on a level path.',
  'Do not hand me over to the will of my foes.',
  'Still I am certain to see the goodness of the LORD in the land of the living.',
  'Wait patiently for the LORD; be strong and courageous.',
];

/** `dawn` marks the words the sun comes up on. The reading is night until them, and morning after. */
export type Block = { text: string } | { verse: string; from: string; dawn?: true };
export const BODY: readonly Block[] = [
  {
    "text": "Picture a watchman on the city wall in the last hour before morning. He is cold, and he has counted the same rooftops all night. He can’t make the sun come up. He can only stay awake and face the right way."
  },
  {
    "verse": "“My soul waits for the Lord more than watchmen wait for the morning\u2060—more than watchmen wait for the morning.”",
    "from": "Psalm 130:6"
  },
  {
    "text": "The word David uses for waiting is closer to twisting a cord than to sitting still. Each strand makes the next one stronger."
  },
  {
    "verse": "“The LORD is good to those who wait for Him, to the soul who seeks Him.”",
    "from": "Lamentations 3:25",
    "dawn": true
  },
  {
    "text": "Today, notice one place where you have been asked to wait."
  }
];

export const DAY = {
  weekday: 'Wednesday', parts: { morning: 'morning', afternoon: 'afternoon', evening: 'evening', night: 'night' }, tomorrow: 'Tomorrow, Wings for the Weary', title: 'A Quiet Yes', passage: 'Psalm 27', again: 'Read again', begin: 'Read Day 3', skip: 'Skip',
  line: 'Waiting is rarely empty.', question: 'Where are you waiting right now?', placeholder: 'Write a line', on: 'Go on to the prayer', pray: 'Pray with this',
  prayer: 'Lord, teach me to wait with You.', amen: 'Amen', done: 'Day 3 is finished.', keep: 14, back: 'Back to Today',
  music: 'Music and quiet time', next: 'Next piece', play: 'Play', pause: 'Pause',
  number: 3, of: 7, book: 'Strength for the Waiting',
};
/** The first morning. Scripture: the Berean Standard Bible. */
export const FIRST = { verse: 'In the morning, O LORD, You hear my voice.', from: 'Psalm 5:3', begin: 'Begin' };
const minutes = (n: number) => `${n} minute${n === 1 ? '' : 's'}`;
export const QUIET_WORDS = {
  stay: (n: number) => `Stay ${minutes(n)}`,
  at: (n: number) => `Stay ${minutes(n)} at the prayer`,
  left: (n: number) => (n > 0 ? `${minutes(n)} left` : 'Less than a minute left'),
  began: (n: number) => `${minutes(n)} of quiet.`,
  passed: (n: number) => (n === 1 ? '1 minute has passed.' : `${n} minutes have passed.`),
};
/** What the open Duo's sky page shows while the reader is at a verse. */
export const BESIDE: readonly { at: number; text: string; from: string }[] = [
  { at: 0, text: SHORT[0]!, from: 'Psalm 27:1' },
  { at: 3, text: SHORT[3]!, from: 'Psalm 27:4' },
  { at: 7, text: SHORT[7]!, from: 'Psalm 27:8' },
  { at: 13, text: SHORT[13]!, from: 'Psalm 27:14' },
];
/** Once the morning has come it is the promise, beside the last lines, the question and the prayer. */
export const PROMISE = { text: 'The LORD is good to those who wait for Him.', from: 'Lamentations 3:25' };
