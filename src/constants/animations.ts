/**
 * Unfold Animation System
 * Shared timing, easing, and spring constants.
 * All product UI durations under 350ms per design rules.
 * All springs critically-damped (no bounce).
 */

import { Easing } from 'react-native-reanimated';

// Durations (ms)
export const Duration = {
  instant: 100,
  fast: 150,
  normal: 250,
  slow: 340,
} as const;

/**
 * Story pacing (ms) for onboarding, reveals and celebrations, where the motion
 * is the content. Product UI uses Duration. All of these are skipped or
 * snapped under reduced motion by the caller.
 */
export const Narrative = {
  settle: 420,
  reveal: 600,
  linger: 800,
  sweep: 1200,
  hold: 1800,
  epilogue: 2500,
  trace: 6000,
} as const;

/**
 * How one screen gives way to the next. iOS draws these, so only the kind and
 * the length are ours; its own swipe back stays.
 */
export const ScreenChange = {
  /** Deeper into a tab. */
  push: { animation: 'ios_from_right', animationDuration: 280 },
  /** A tab's first screen, or a page that takes the whole screen. */
  fade: { animation: 'fade' },
  /** Into a chapter: quick, so the words are there at once. */
  page: { animation: 'fade', animationDuration: Duration.fast },
} as const;

/** One half-cycle of a repeating ambient or progress loop (ms). */
export const Loop = {
  pulse: 600,
  breath: 1200,
  drift: 1800,
  float: 2800,
  tide: 4000,
  /** One turn of the dots while a series is being written. */
  orbit: 3000,
} as const;

/** How long something stays before it leaves by itself (ms). */
export const Hold = {
  milestone: 2200,
  /** A break in writing, long enough to be one. */
  pause: 2600,
  /** A word that something is done, such as "Copied". */
  notice: 2500,
  /** Time to undo a delete. */
  undo: 5000,
} as const;

/** One step of entrance choreography (ms). */
export const BEAT_MS = 200;

/** Entrance delay on the shared 200ms rhythm: `beat(3)` starts on the third beat. */
export const beat = (count: number) => count * BEAT_MS;

/** Short entrance delays (ms), for cascades tighter than one beat and for the gap between list items. */
export const Delay = {
  xs: 40,
  sm: 80,
  md: 120,
} as const;

/**
 * Easing. There is no ease-in: it starts slowly, which is the moment the
 * reader is watching.
 */
export const Ease = {
  /** Anything that enters, leaves or answers a touch. Most of the move is done early. */
  out: Easing.bezier(0.23, 1, 0.32, 1),
  /** Bottom sheets. Matches the iOS sheet curve. */
  sheet: Easing.bezier(0.32, 0.72, 0, 1),
  /** Repeating motion that breathes: pulses, shimmers, waveforms. */
  loop: Easing.inOut(Easing.ease),
  /** Particles, sparks and rings that coast to a stop. */
  drift: Easing.out(Easing.quad),
  /** A long, unbroken move across a page: slow to leave, slow to arrive. */
  glide: Easing.bezier(0.65, 0, 0.35, 1),
  /** A clock, never something the reader sees move. */
  steady: Easing.linear,
} as const;

/**
 * A sheet going back down. `start` is how fast it sets off against its average
 * speed: about half after a tap, so that the first frame is not a jump, and as
 * fast as the finger was after a flick.
 */
export const easeAway = (start: number) => Easing.bezier(0.35, 0.35 * start, 0.75, 0.95);

/** Timed moves by job, for `withTiming`. Entrances and exits are in lib/arrive. */
export const Move = {
  /** A control answering a finger. */
  answer: { duration: Duration.instant, easing: Ease.out },
  /** Something going away, or a small part changing. */
  leave: { duration: Duration.fast, easing: Ease.out },
  /** Something coming to its place. */
  arrive: { duration: Duration.normal, easing: Ease.out },
  /** A large part, or the last thing to come to rest. */
  settle: { duration: Duration.slow, easing: Ease.out },
} as const;

/** `Ease.out` for text drawn by a web page. */
export const EASE_OUT_CSS = 'cubic-bezier(0.23, 1, 0.32, 1)';

/** Lists enter one item after another up to here; the rest come with the last. */
export const STAGGER_LIMIT = 6;

/** Entrance delay for item `index` of a list. */
export const stagger = (index: number, step: number = Delay.xs) => Math.min(index, STAGGER_LIMIT) * step;

/** How far a pressed control gives under the finger. */
export const PRESS_SCALE = 0.97;

// Spring configs — critically-damped only (no bounce)
export const Spring = {
  press: { damping: 35, stiffness: 300, mass: 0.8 },
  gentle: { damping: 20, stiffness: 100, mass: 1 },
  snappy: { damping: 22, stiffness: 200, mass: 0.6 },
  /** A dragged surface returning to rest when the finger lets go. */
  release: { damping: 30, stiffness: 300, mass: 1, overshootClamping: true },
} as const;

// Duration-based spring configs — critically-damped only (no bounce)
export const SpringConfig = {
  /** Card transitions, standard UI */
  standard: { duration: 280, dampingRatio: 1 },
  /** Sheets, modals, large elements */
  smooth: { duration: 340, dampingRatio: 1 },
} as const;

/**
 * The three speeds of the divine beauty standard, for the shared pieces in
 * components/motion. Not used by any screen until a direction is chosen.
 */
export const Passage = {
  /** The short fade every movement becomes under Reduce Motion. */
  still: { duration: 120, easing: Ease.out },
  /** A choice taking hold, a label changing in place. */
  touch: { duration: 150, easing: Ease.out },
  /** Something leaving for good. A little quicker than it came. */
  leave: { duration: 300, easing: Ease.out },
  /** Something coming, or one place giving way to the next. */
  arrive: { duration: 500, easing: Ease.out },
  /** One thing growing into a whole page. */
  open: { duration: 560, easing: Ease.sheet },
} as const;

/** How the parts of a page come into view, one after another (ms). */
export const Dawn = {
  /** Every ordinary arrival. */
  usual: { start: 0, each: 45, lasts: 500 },
  /** The first time the app is opened that day, once the light has begun to rise. */
  first: { start: 700, each: 80, lasts: 900 },
} as const;

/** One unbroken scroll from Today down into the reading (ms), slow at both ends. */
export const Glide = { duration: 1150, easing: Ease.glide } as const;

/**
 * The rare long moments: the day's first opening, and finishing a day. A tap
 * completes one at once, and buttons work from its first frame.
 */
export const Ceremony = {
  /** The longest any may run. */
  length: 2400,
  /** When the second, louder beat falls: the new day lighting. */
  peak: 1300,
  light: 1100,
} as const;

/** Springs that carry on from a finger. They never overshoot. */
export const Follow = {
  /** Coming to rest after a drag or a throw. */
  rest: { duration: 420, dampingRatio: 1 },
  /** A small part, such as a mark or a thumb. */
  light: { duration: 260, dampingRatio: 1 },
} as const;

/** How far things travel, in pt. Small on purpose: a hint of where from. */
export const Travel = {
  /** A line or card rising to its place. */
  rise: 14,
  /** A place coming in from the way it lies in the menu. */
  place: 24,
} as const;
