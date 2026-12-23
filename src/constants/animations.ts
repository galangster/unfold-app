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
  streak: 1700,
  milestone: 2200,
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
} as const;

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
