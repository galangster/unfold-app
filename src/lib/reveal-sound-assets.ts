import type { Reveal } from '@/lib/reveal-variant';

interface RevealScore {
  /** What is heard while nobody touches it, and with all the light in. Both loop. */
  quiet: number | null;
  full: number | null;
  open: number;
  /** One note after another on the way. */
  steps: readonly number[];
}

/** Sounds every way of opening the day shares. */
export const REVEAL_SOUNDS = {
  arrive: require('../../assets/audio/reveal/arrive.m4a'),
  touch: require('../../assets/audio/reveal/touch.m4a'),
  back: require('../../assets/audio/reveal/back.m4a'),
  knock: require('../../assets/audio/reveal/knock.m4a'),
  drops: [
    require('../../assets/audio/reveal/drop-1.m4a'),
    require('../../assets/audio/reveal/drop-2.m4a'),
    require('../../assets/audio/reveal/drop-3.m4a'),
    require('../../assets/audio/reveal/drop-4.m4a'),
  ],
} as const;

export const REVEAL_SCORES: Record<Reveal, RevealScore> = {
  first: {
    quiet: require('../../assets/audio/reveal/first-quiet.m4a'),
    full: require('../../assets/audio/reveal/first-full.m4a'),
    open: require('../../assets/audio/reveal/first-open.m4a'),
    steps: [
      require('../../assets/audio/reveal/first-step-1.m4a'),
      require('../../assets/audio/reveal/first-step-2.m4a'),
      require('../../assets/audio/reveal/first-step-3.m4a'),
      require('../../assets/audio/reveal/first-step-4.m4a'),
      require('../../assets/audio/reveal/first-step-5.m4a'),
      require('../../assets/audio/reveal/first-step-6.m4a'),
    ],
  },
  still: {
    quiet: require('../../assets/audio/reveal/still-quiet.m4a'),
    full: require('../../assets/audio/reveal/still-full.m4a'),
    open: require('../../assets/audio/reveal/still-open.m4a'),
    steps: [
      require('../../assets/audio/reveal/still-step-1.m4a'),
      require('../../assets/audio/reveal/still-step-2.m4a'),
      require('../../assets/audio/reveal/still-step-3.m4a'),
      require('../../assets/audio/reveal/still-step-4.m4a'),
      require('../../assets/audio/reveal/still-step-5.m4a'),
      require('../../assets/audio/reveal/still-step-6.m4a'),
      require('../../assets/audio/reveal/still-step-7.m4a'),
    ],
  },
  door: {
    quiet: require('../../assets/audio/reveal/door-quiet.m4a'),
    full: require('../../assets/audio/reveal/door-full.m4a'),
    open: require('../../assets/audio/reveal/door-open.m4a'),
    steps: [
      require('../../assets/audio/reveal/door-step-1.m4a'),
      require('../../assets/audio/reveal/door-step-2.m4a'),
      require('../../assets/audio/reveal/door-step-3.m4a'),
      require('../../assets/audio/reveal/door-step-4.m4a'),
    ],
  },
  lamp: {
    quiet: require('../../assets/audio/reveal/lamp-quiet.m4a'),
    full: require('../../assets/audio/reveal/lamp-full.m4a'),
    open: require('../../assets/audio/reveal/lamp-open.m4a'),
    steps: [
      require('../../assets/audio/reveal/lamp-step-1.m4a'),
      require('../../assets/audio/reveal/lamp-step-2.m4a'),
      require('../../assets/audio/reveal/lamp-step-3.m4a'),
      require('../../assets/audio/reveal/lamp-step-4.m4a'),
    ],
  },
  unfold: {
    quiet: require('../../assets/audio/reveal/unfold-quiet.m4a'),
    full: require('../../assets/audio/reveal/unfold-full.m4a'),
    open: require('../../assets/audio/reveal/unfold-open.m4a'),
    steps: [
      require('../../assets/audio/reveal/unfold-step-1.m4a'),
      require('../../assets/audio/reveal/unfold-step-2.m4a'),
      require('../../assets/audio/reveal/unfold-step-3.m4a'),
      require('../../assets/audio/reveal/unfold-step-4.m4a'),
      require('../../assets/audio/reveal/unfold-step-5.m4a'),
      require('../../assets/audio/reveal/unfold-step-6.m4a'),
    ],
  },
  word: {
    quiet: null,
    full: null,
    open: require('../../assets/audio/reveal/word-open.m4a'),
    steps: [],
  },
};
