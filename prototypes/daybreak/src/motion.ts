import { Easing } from 'react-native-reanimated';

/** Every time and curve in the prototype. Seconds for the sky (a critically damped spring), milliseconds for the rest. */
export const OUT = Easing.bezier(0.23, 1, 0.32, 1);
export const IN_OUT = Easing.bezier(0.65, 0, 0.35, 1);
/** Light coming up: nearly even, so every line has its moment. */
export const RISING = Easing.bezier(0.32, 0.16, 0.68, 0.9);
/** Light going out: quick at first, and never quite stopping. */
export const SPREAD = Easing.out(Easing.quad);
export const GLIDE = Easing.inOut(Easing.cubic);

/** 0 before `a`, 1 after `b`, and eased between. */
export const ramp = (a: number, b: number, x: number) => { 'worklet'; const p = Math.max(0, Math.min(1, (x - a) / (b - a))); return p * p * (3 - 2 * p); };

/** Things that only appear or go. The larger the thing, the longer it takes. */
export const FADE = { quick: 200, short: 300, long: 500, slow: 700 };

export const SKY = {
  /** The spring's rate is this divided by the seconds asked for. */
  rate: 6.6,
  rest: 0.9,
  follow: 0.22,
  hinge: 0.16,
};

export const OPEN = {
  first: 60,
  wait: 120,
  rise: 2.1,
  bloom: 0.22,
  bloomIn: 1,
  dayAt: 700,
  bloomOut: 1.4,
  wordsAt: 900,
  between: 160,
  per: 2.6,
  extrasAfter: [80, 620],
  settles: 1500,
};

/** The first morning. The sun waits at `low` of the screen and breathes. The sun comes with the hand, point for point, until `free` of the screen, then gives less. A pull of `enough`, or a throw, brings the day. Until then it has `rise` of the light. Begin is out of its way after `clear` points, and the verse between the shares in `verse`, before the sun can touch it. */
export const FIRST_LIGHT = { low: 1.04, reach: 0.05, bloom: 0.2, breath: 2600, wordsAt: 500, moreAt: 2300, per: 2.4, leave: 420, free: 0.5, give: 0.2, rise: 0.42, clear: 44, verse: [0.22, 0.38], wordsAfter: 420, follow: 0.07, enough: 0.18, throw: 700, back: 1.6, gone: 1000 };

/** Light reaches the words: the nearest to the sun first. `per` is ms for each point of distance. */
export const WORDS = { ms: 900, per: 2.6, each: 14, lift: 5, glowUntil: 0.55, leaveMs: 520, leaveEach: 28, leaveLift: 26 };

/** Today steps out of the way before the page and the sun come through: gone after so many points, moving at this share of the scroll. */
export const LEAVE = { weekday: [90, 0.1], title: [250, 0.3], passage: [210, 0.22], button: [150, 0.12] } as const;

export const READ = { begin: 1150, skip: 1300, pray: 1100, word: { read: 75 } };
export const KEEP = { msPerPoint: 0.62, least: 120, off: 180, mark: 320, /** Once the light has run, it settles to this much of itself. */ rest: 0.7, settle: 700, /** Then a spark goes up from the verse into the sun, up the page's side first (the higher `curve`, the longer), and the sun answers: it warms from the middle of the spark's landing, and grows a little and settles. */ fly: 980, early: 190, curve: 2.4, trail: 0.0105, warm: 0.5, sun: 0.2, sunFor: 520 };
/** The reader's own words, arriving above the prayer, and the kept verse's place in the book. Past `lines` they trail off, so the prayer and Amen stay in view. */
export const OWN = { lines: 4, ms: 900, rise: 14, fromAt: 1100, fromMs: 500 };
/** The place to write comes once the question has been asked. */
export const ASK = { delay: 480, ms: 520, /** The page coming up from under the keyboard. */ clear: 360 };
export const PRESS = { in: 90, out: 420, scale: 0.955, spring: { mass: 1, stiffness: 420, damping: 26 }, hold: 0.16, after: 320, held: 0.5, gather: 1.3, ring: 620, breath: 900 };

/** The ring of light when a day is finished: how long it travels, how far (1 is a phone's width) and how bright it starts. */
export const WAVE = { /** It is spent before it reaches the top of the sky, where it would only be a flash. Shares of its way. */ spent: [0.1, 0.36] as const, ms: 3200, reach: 2.1, light: 1 };

export const AMEN = {
  bloom: 0.62,
  bloomIn: 0.5,
  button: 420,
  buttonScale: 1.5,
  sunAt: 180,
  sun: 1.5,
  dayAt: 480,
  /** The finish keeps a wide light of its own, but not so much that it washes out the sky and the lamps. */
  rest: 0.05,
  /** Points from the middle of the sun to the top of the verse, at least. */
  clear: 104,
  /** And to the lowest of the lamps. */
  lamps: 40,
  /** If the sky isn't at the reader's own hour yet, it goes there at once, and arrives before the day is called finished. */
  settle: 2,
  verse: { delay: 120, per: 2 },
  /** "Day 3 is finished" follows the lamp it speaks of. */
  day: { delay: 1650, per: 1 },
  /** Open, it has a page to itself, which shouldn't stand empty that long. */
  dayOpen: { delay: 1100, per: 1 },
  /** The way back waits until the day's lamp is lit. */
  backAt: 3150,
  /** The sun becomes the day's lamp. Milliseconds from the words, and seconds for the sun to go into it. */
  kindleAt: 1050,
  on: 0.75,
  /** It holds there a moment before its light goes out over everything. */
  sendAt: 1100,
  kindle: { /** The lamp shows inside the sun, as large as it is, and only then does the sun leave. */ meet: 560, leaves: 560, held: 480, down: 1300, /** Then its light goes on along the path to tomorrow. */ goes: 1250, going: 1000 },
};

export const HOME = { leave: 240, sky: 0.9, bloom: 0.06 };

/** Pulling Today down brings the sun with the hand: its share of the pull, and how far until the day has dimmed as much as it will. */
export const PULL = { share: 0.6, dim: 0.3, over: 260 };
export const REDUCED = 120;

/** A sheet: the page's lower edge rises. Seconds to come and go, the share of a throw that counts, how much it gives past its rest. */
export const LIFT = { come: 0.5, go: 0.3, throw: 0.18, stretch: 0.2, corner: 38, shift: 0.22, sun: 0.3, knob: { mass: 1, stiffness: 420, damping: 30 } };
/** Quiet with the prayer: the sun comes up for as long as it lasts, and rests in the clear above Amen. Milliseconds, and seconds for the sky. */
export const QUIET = { min: 1, max: 10, start: 3, tick: 250, down: 2.4, follow: 1.4, bloom: 0.16, hush: 900, show: 350, shown: 4500, amen: 1400, leave: 90, wrap: 160, settled: 400, out: 500, over: 200, /** The light follows the breath once this much of the way down is done. */ joins: 0.7 };
export const MUSIC = { volume: 0.55, bell: 0.35, in: 1800, out: 500, away: 5000, beat: 620, more: 130, each: 140, sure: 500 };
/**
 * Night falls as the psalm ends, over this much of the scroll. The sun comes up at the words marked `dawn`, once they are this far up the screen,
 * and goes back down only when they are well out of view. Milliseconds for the page, seconds for the sky.
 * `sunset` is how unhurried the sun is on the way back down, as a share of its rising. */
export const NIGHT = { /** The story's morning moves on to the reader's own hour as the question comes up the screen. In screens before it. */ ownHour: [0.7, 0.2] as const, /** How much of the morning stays until Amen. A dark theme's is dim already, so nearly all of it does, or night would seem to come straight back. */ keeps: { light: 0.35, dark: 0.9 }, /** Where the sun comes up on a phone, as a share of the width. */ rises: 0.46, /** How far from the side it passes the words. */ margin: 28, /** And where it rests, a little further in, as an arc does at its top. */ rest: 42, /** Its size beside the words, to keep clear of them. */ slim: 0.7, /** However far down the words go, it is out beside them by here, as a share of the screen. */ clear: 0.72, from: 0.5, to: 0.12, at: 0.66, back: 0.9, page: 3200, /** How tall the light's edge is as it comes up the page, as a share of the screen. */ edge: 0.64, down: 900, sun: 1.9, slow: 3000, sunset: 0.4, bloom: 0.3, bloomIn: 0.9, bloomOut: 1.6, bloomFor: 900, wordsAt: 2750, /** Once the promise is lit: its place in the book, then what follows it. */ toldAt: 3950, told: 900, /** The round tools turn with the day's paper. */ toolsAt: 700, dim: 0.18, /** Where the sun is as it brings the light: this far below the light's edge, as a share of the screen. On a phone it follows the edge, so the words beside it have turned by then. */ ride: { phone: 0.12, duo: -0.04 }, /** Open, the night's paper goes back into the stars first, so one sunrise crosses both pages. */ lifts: [0, 0.2] as const, /** On a phone the page's sun gives way to the sky's, once it is up at the strip at the top. */ seat: [0.8, 0.95] as const };
/** The answer grows with what is written, up to a point, then scrolls. The line under it starts at `idle` of the width and reaches out by `letter` for each one written. */
export const FIELD = { least: 55, most: 232, idle: 0.5, ready: 0.16, letter: 0.02, spring: { mass: 1, stiffness: 170, damping: 24 }, glow: 420 };
/** How long the sun takes, in seconds, when something else moved it: a fold, a finger on Amen, or the way home. */
export const SHIFT = { quick: 0.3, press: 0.5, ease: 0.7, turn: 0.8, settle: 0.9 };
/** A hold that only a tester would find. */
export const LONG = 900;

/** Only for the versions being compared: how wide the lens opens, how long a hold takes, and how long a verse takes to light. */
export const STUDIO = { lens: 260, horizon: 1100, verse: 1300 };
/** Tools step away while the reader reads on, and come back on a pause or a scroll up. */
export const TOOLS = { away: 240, back: 320, pause: 700, room: 44 };
