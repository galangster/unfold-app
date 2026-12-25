import type { Welcome } from '@/lib/welcome-back';

/** The notes every welcome is made of, low to high: D, F sharp, A, B, then D, E, F sharp, A, B, D. */
const NOTES = [
  require('../../assets/audio/welcome/note-1.m4a'),
  require('../../assets/audio/welcome/note-2.m4a'),
  require('../../assets/audio/welcome/note-3.m4a'),
  require('../../assets/audio/welcome/note-4.m4a'),
  require('../../assets/audio/welcome/note-5.m4a'),
  require('../../assets/audio/welcome/note-6.m4a'),
  require('../../assets/audio/welcome/note-7.m4a'),
  require('../../assets/audio/welcome/note-8.m4a'),
  require('../../assets/audio/welcome/note-9.m4a'),
  require('../../assets/audio/welcome/note-10.m4a'),
] as const;

const climb = (...notes: number[]): readonly number[] => notes.map((note) => NOTES[note - 1]);

interface WelcomeScore {
  /** What is heard while nothing is touched, and once the light is there. Both loop. */
  quiet: number;
  full: number;
  /** The light has come all the way. */
  open: number;
  /** One note after another on the way, and then one for each star. */
  steps: readonly number[];
}

export const WELCOME_SCORES: Record<Welcome, WelcomeScore> = {
  sky: {
    quiet: require('../../assets/audio/welcome/sky-quiet.m4a'),
    full: require('../../assets/audio/welcome/sky-full.m4a'),
    open: require('../../assets/audio/welcome/sky-open.m4a'),
    steps: climb(3, 5, 6, 7, 8, 9, 10),
  },
  road: {
    quiet: require('../../assets/audio/welcome/road-quiet.m4a'),
    full: require('../../assets/audio/welcome/road-full.m4a'),
    open: require('../../assets/audio/welcome/road-open.m4a'),
    steps: climb(1, 3, 4, 5, 6, 7, 8, 9, 10),
  },
  wick: {
    quiet: require('../../assets/audio/welcome/wick-quiet.m4a'),
    full: require('../../assets/audio/welcome/wick-full.m4a'),
    open: require('../../assets/audio/welcome/wick-open.m4a'),
    steps: climb(1, 2, 3, 4, 5, 7, 8),
  },
  field: {
    quiet: require('../../assets/audio/welcome/field-quiet.m4a'),
    full: require('../../assets/audio/welcome/field-full.m4a'),
    open: require('../../assets/audio/welcome/field-open.m4a'),
    steps: climb(3, 4, 5, 6, 7, 8, 9, 10),
  },
};
