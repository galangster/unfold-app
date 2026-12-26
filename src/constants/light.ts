/**
 * Unfold Light
 * One light runs through the app: it sits behind a page, gathers where a finger
 * lands and rises when something is finished. How bright it is and how it moves
 * are set here, by job, so the whole app warms or dims from one file.
 *
 * Light is never the only sign of a state, and never sits behind small words at
 * more than `Glowing.behindWords`.
 */

import { Easing } from 'react-native-reanimated';
import { Ease } from './animations';

/**
 * How a pool of light falls off, from its center to its edge: `[offset, share
 * of its strength]`. A bell curve, so a pool has no rim.
 */
export const FALLOFF: readonly (readonly [number, number])[] = [
  [0, 1],
  [0.12, 0.92],
  [0.25, 0.71],
  [0.38, 0.47],
  [0.52, 0.26],
  [0.66, 0.12],
  [0.82, 0.035],
  [1, 0],
];

/** How strong a pool is at its center. On paper, light needs more of itself to be seen. */
export const Glowing = {
  /** Behind a page or a passage. */
  behindWords: { dark: 0.16, light: 0.34 },
  /** Behind one passage of larger words, such as a closing prayer. Quiet words on it still hold 4.5 to 1. */
  passage: { dark: 0.3, light: 0.55 },
  /** Around a mark: a streak's sun, a finished check. */
  mark: { dark: 0.42, light: 0.6 },
  /** The sun of a finished day. */
  sun: { dark: 0.5, light: 0.85 },
  /** Beneath the first line of the journal's open page. */
  action: { dark: 0.34, light: 0.42 },
  /** Under the lit tab. */
  tab: { dark: 0.26, light: 0.4 },
} as const;

/**
 * White light laid on a filled control. In the light theme the label is the pale
 * part, so what falls across it stays under 0.1, one at a time, and the label keeps
 * 4.5 to 1.
 */
export const Sheen = {
  top: { dark: 0.26, light: 0.14 },
  rim: { dark: 0.5, light: 0.26 },
  /** Where a finger lands. */
  touch: { dark: 0.38, light: 0.08 },
  /** Where a finger lands on a surface that is not filled, in the light's own color. */
  touchQuiet: { dark: 0.2, light: 0.34 },
  /** A band of light passing over. */
  pass: { dark: 0.3, light: 0.08 },
} as const;

/**
 * The main button's sunrise (`FirstLight`), as shares of the strength it is drawn
 * at. On paper its words are the pale part, so there the light is held back
 * behind them until they keep 4.5 to 1, and shines below them; first-light.test.ts
 * measures it for every accent.
 */
export const Sunlit = {
  /** The sun behind the words. */
  soft: { dark: 1, light: 0.2 },
  /** The rings. */
  thin: { dark: 1, light: 0.45 },
  /** What it gives the page around it. */
  halo: { rest: 1, lit: 1.5 },
  /** White light on gold. On paper it is the accent's own light color. */
  warm: '#FFF6E0',
} as const;

/** The colors inside a flame, from the coals to its middle. Fire has them on any page, so they don't follow the theme. */
export const Firelight = {
  coals: '#F08C38',
  body: '#F29942',
  tongue: '#FAB85C',
  tip: '#FFEDC2',
  heart: '#FFF0CC',
  /** A fire far off, seen whole. */
  far: '#FFE0A8',
} as const;

/** How light moves (ms and curve), by what happened. */
export const LightMove = {
  /** Gathers under a finger. */
  gather: { duration: 420, easing: Ease.out },
  /** Lets go after the finger lifts. */
  release: { duration: 520, easing: Ease.out },
  /** One mark being lit. */
  kindle: { duration: 640, easing: Ease.out },
  /** The ring a newly lit mark sends out. */
  ring: { duration: 1100, easing: Ease.drift },
  /** Runs along a line, such as progress. */
  travel: { duration: 900, easing: Ease.glide },
  /** A band passing over a surface. */
  pass: { duration: 1400, easing: Ease.glide },
  /** Light coming up behind words that lie on the page, and going again. */
  over: { duration: 3200, easing: Ease.steady },
  /** The tour's light from one thing to the next. The drawing slows it at both ends (`TOUR_LANDS`). */
  guide: { duration: 1800, easing: Ease.steady },
  /** One drawing turning into another, such as a song's strings into the next one's. */
  turn: { duration: 2400, easing: Ease.glide },
  /** The sun coming up on a finished day. */
  rise: { duration: 1900, easing: Easing.bezier(0.16, 1, 0.3, 1) },
  /** The sun going down at the end of the evening. */
  set: { duration: 4200, easing: Ease.loop },
  /** One line of ink being drawn. */
  ink: { duration: 300, easing: Ease.glide },
  /** Half of one slow breath. */
  breath: { duration: 3200, easing: Ease.loop },
} as const;

/** The gap between marks that light one after another (ms). */
export const LightStep = {
  /** Words of a title. */
  word: 55,
  /** Rays of the sun. */
  ray: 45,
  /** Days in a row. */
  day: 90,
  /** Lines of ink: the pen lifts, comes back and starts the next one. */
  ink: 200,
} as const;

/** One second, for what is told once a second and moves on in between (ms). */
export const SECOND = 1000;

/** The bars beside a song that is playing: how low and high each goes and how long that takes (ms). No two agree, so they never march. */
export const SoundBeat = [
  { low: 0.28, high: 0.78, duration: 1240 },
  { low: 0.4, high: 1, duration: 1660 },
  { low: 0.24, high: 0.66, duration: 1420 },
  { low: 0.32, high: 0.88, duration: 1880 },
] as const;

/** When each part of a finished day falls (ms from its start). */
export const Beats = {
  /** The sun is nearly up and sends out its rings. */
  rings: 700,
  /** The days in the row light, one after another. */
  days: 1100,
} as const;

/**
 * The end of a day's reading, over the sky on Today (ms from its start). It is
 * as slow as a breath: everything stands in its place and light comes into it.
 */
export const Daybreak = {
  /** The sun leaves the horizon. */
  rises: 300,
  /** It is whole, and the page is brightest. */
  crowns: 2400,
  /** The day's words come up under it. */
  words: 2600,
  /** It leaves for its place among the stars. */
  climbs: 4600,
  /** It is a star, and the line to it is drawn. */
  lands: 7400,
  /** How long the other stars take to brighten in answer. */
  answers: 1000,
  /** The other stars have answered. */
  over: 9000,
  /** The last star of a series: the whole picture is lit by now. */
  pictured: 10800,
} as const;

/** Strands of light that open like the pages of a book (`Unfolding`). */
export const Unfolds = {
  /** The light runs up the folded strands (from and to, ms). */
  lights: [0, 3600],
  /** They begin to open once it is on its way. */
  opens: [700, 5900],
  lasts: 5900,
} as const;

/** Words that come up into the light where they stand (`LightWords`, ms). */
export const WordLight = {
  /** One after another. */
  apart: 75,
  comes: 950,
  /** From here on a word can be read, so what follows it may come. */
  readable: 430,
  /** They arrive in the light's color and settle into their own. */
  cools: { after: 350, over: 1300 },
  /** A long line comes in no longer than one of this many words. */
  most: 16,
} as const;

/** Every verse of the Bible as one light (`VerseLights`, ms). */
export const Verses = {
  /** From one page's view of the field to the next. */
  moves: 4000,
  /** One of the reader's own lights comes up, and goes. */
  kindles: 1500,
  fades: 900,
  /** The field goes quiet where words are about to stand, and wakes where they stood. */
  hushes: 2200,
  wakes: 1800,
  /** A page that rests still has this long for what is on its way. */
  settles: 200,
  /** How far the field spreads on a small phone and on a tablet, against one 402 points wide. */
  narrowest: 0.8,
  widest: 1.9,
} as const;

/** A verse handed to someone as a light (`app/pass-light`). Times in ms, places as a share of the page's height. */
export const PassLight = {
  /** Where the words begin on a tall window. */
  words: 0.14,
  /** Where it waits for a finger, and where it has all the words. */
  rests: 0.7,
  lifted: 0.36,
  /** How far above the page it goes once it is sent. */
  beyond: 0.1,
  /** It waits a little dimmer than it is in the hand. */
  waits: 0.62,
  /** Nothing that is read stands closer to it than this (points). */
  clear: 52,
  /** A finger this close holds it (points). */
  reach: 96,
  /** Moved less than this, a finger only touched it (points). */
  touch: 8,
  /** The first points of the way take no words. */
  slack: 40,
  /** From this share of the words on, letting go sends it. */
  enough: 0.55,
  /** By this share, everything but the words is out of the way. */
  hushed: 0.25,
  comes: 2000,
  wakes: 700,
  goes: 1100,
  returns: 1200,
  leaves: 1700,
  /** The words after it wait until it has passed them. */
  follows: 700,
} as const;

/** The road through a series (`DayRoad`). */
export const Road = {
  /** The light runs both ways from the day being read, until the whole road is lit. */
  comes: { duration: 1600, easing: Ease.glide },
  /** A day under a finger, and once it is let go. */
  press: { duration: 260, easing: Ease.out },
  release: { duration: 700, easing: Ease.out },
} as const;

/** Lines that never stop moving: `useFlow`, `LightField`, the land of a finished day. */
export const Flow = {
  /** They run this long and then hold still, so a page left open can rest (ms). */
  lasts: 240000,
  /** Where they stand when nothing may move (ms). */
  still: 10700,
  /** They go at this much of the pace they are drawn for. */
  pace: 0.7,
  /** Sixty times a second is as smooth as they get, and a screen can ask for twice that (ms). */
  frame: 1000 / 60,
} as const;

/**
 * The skies and doors of the meditations (`components/meditation`), in ms. Slow on
 * purpose: words and buttons are there long before, so nobody waits for them.
 */
export const SceneMove = {
  /** Every tile on the page, one after another. */
  tiles: { duration: 3600, easing: Ease.steady },
  /** A sky spreading out from the touch that chose it. */
  sky: { duration: 3800, easing: Ease.glide },
  door: { duration: 2200, easing: Ease.glide },
  /** A door stands for a moment, and opens. */
  opens: { duration: 5200, easing: Ease.glide },
  stands: 800,
  /** Walking in, and coming back out. */
  through: { duration: 3400, easing: Ease.glide },
  /** The sky clearing, a little at a time. */
  clears: { duration: 3200, easing: Ease.loop },
} as const;

/** How the tower of suggested series and its doors move (`lib/doors/scene`), in ms. */
export const TowerMove = {
  /** It comes out of the dark. */
  waits: 100,
  comes: 2600,
  /** The reader walks up to it. */
  nears: 3200,
  /** Its words come, and the doors stand a crack open. */
  says: 2200,
  ajar: 1800,
  opens: 3400,
  shuts: 1600,
  /** Through the door, until only the land is left. */
  walks: 4200,
  /** Meanwhile the land behind it becomes that of the path. */
  lands: { peak: { lasts: 3000, waits: 2000 }, dawn: { lasts: 3000, waits: 2000 }, sun: { lasts: 3400, waits: 1600 } },
  /** Under Reduce Motion the light goes down and comes up this fast. */
  unseen: 260,
} as const;

/** A series as an open book with its days going up from it: `SeriesPlate`. */
export const Plate = {
  /** From the first light on the fold to the finished picture (ms). The parts below are shares of it. */
  comes: { duration: 5200, easing: Ease.steady },
  /** The light goes out over the pages. */
  opens: [0, 0.3],
  /** One leaf is turned meanwhile. */
  turns: [0.1, 0.46],
  /** The first days leave the fold, and the last ones start this much later. */
  leaves: [0.26, 0.28],
  /** A day is on its way to its star for this long. */
  climbs: 0.34,
  /** The stars are joined, one line after another. */
  joins: [0.74, 1],
  /** Afterwards one small light goes from the book to its star in this long (seconds, as its clock counts them). */
  carries: 7,
} as const;

/** The sky of a reader's library: `LibrarySky`. */
export const River = {
  /** The light runs along the river, and each picture comes out as it passes (ms). */
  comes: { duration: 2100, easing: Ease.steady },
  /** Pictures on the far bank go a little slower than the finger, and those on the near one a little faster. */
  far: -0.06,
  near: 0.05,
} as const;

/** How a new day opens: `RevealScene` (seconds, as its clock counts them). */
export const Dayspring = {
  /** The light comes into the scene over this long. */
  comes: 3.4,
  /** What to do is said once the scene can be seen. */
  asks: { after: 1.8, over: 1.4 },
  /** A thumb rests this long on the water before all of it is clear. */
  rests: 3.1,
  /** From the touch that opens the day until the reading begins to come in. */
  waits: { first: 0.2, still: 0.05, door: 0.55, lamp: 0.15, unfold: 0.5, word: 1.05 },
  /** And from there until it stands. */
  opens: { first: 3.3, still: 2.4, door: 3.2, lamp: 4.4, unfold: 2, word: 3.4 },
  /** Where nothing may move, and after a tap that skips, the reading fades up in place over this long. */
  fades: 0.5,
} as const;

/** Coming back after days away: `WelcomeScene` (seconds, as its clock counts them). */
export const Homecoming = {
  /** The page gives way to the scene. */
  covers: 0.9,
  /** The light comes into it. */
  comes: 3,
  /** Someone who only watches is taken along from here on, once their hand has been still this long. */
  leads: { after: 5.5, idle: 2.2 },
  /** The light has come all the way, and the verse follows it. */
  meets: 2.4,
  verse: { after: 0.7, over: 2.8 },
  /** How long the verse can be read before the page comes by itself. A touch brings it sooner. */
  stays: 8,
  /** The scene goes home: each star takes its place, and then Today is there. */
  goes: 2.6,
  star: { after: 0.4, apart: 0.24, over: 1.1 },
  clears: { after: 1.7, over: 1.5 },
  /** The same after Skip. */
  skips: 0.7,
} as const;

/** The lamp (`components/navigation/Lamp`). Springs that take up a finger's speed and never swing past. */
export const LampMove = {
  /** The roads opening, and going once a place is chosen or let be. */
  open: { stiffness: 225, damping: 30, mass: 1 },
  close: { stiffness: 169, damping: 26, mass: 1 },
  /** The light following the finger. */
  follow: { stiffness: 676, damping: 52, mass: 1 },
  /** A road and its name being lit. */
  near: { stiffness: 400, damping: 40, mass: 1 },
  /** Both of them once the light has gone on to another. */
  leave: { stiffness: 81, damping: 18, mass: 1 },
  /** The lamp under a finger. */
  press: { stiffness: 1156, damping: 68, mass: 1 },
  /** Down to the foot of the page while someone reads, and back. */
  sink: { stiffness: 49, damping: 14, mass: 1 },
  /** A sign in the side rail doing its one small thing (ms). It is over before the next page of the book would turn. */
  sign: { duration: 4400, easing: Ease.steady },
  /** The light a place opens in. */
  bloom: { duration: 900, easing: Ease.steady },
  /** At rest its slow breath is redrawn this often (ms). It moves too little for more to be seen. */
  rest: 1000 / 12,
} as const;

/** What a finger sends through moving lines: `useRipples`. */
export const Ripple = {
  /** From the touch until the lines are as they were (ms). */
  lasts: 5200,
  /** A moving finger sends the next one after at least this long, and this far (ms, points). */
  apart: { time: 700, way: 44 },
} as const;

/** A star that is asked for its day: `StarTouch`. */
export const StarPreview = {
  /** A finger that stays this long can go from star to star (ms). */
  hold: 180,
  /** How far the rest of the sky steps back. */
  veil: 0.62,
} as const;

/** A night sky. */
export const Night = {
  /** The day's light goes down (from and to, ms). */
  sets: [0, 6000],
  /** The stars come out, from the top of the page. */
  comes: [900, 5600],
  /** And begin to draw their threads. */
  draws: [1800, 11000],
  lasts: 11000,
} as const;

/** The evening's five lights and the sky that keeps them: `EveningSky` (seconds, as its clock counts them). */
export const Kept = {
  /** The sky comes, and then the lights, one after another. */
  comes: 4,
  lights: { after: 1.6, apart: 0.28, over: 2.2 },
  /** Let go, a light climbs this long to its place. Where nothing may move, it goes out here and comes up there. */
  climbs: 4.2,
  fades: 0.9,
  /** And is a star this long after it was let go. */
  lands: 3.1,
  /** The sky darkens this slowly with each one. */
  darkens: 4,
  /** After the last one all stars draw their way. */
  trails: 16,
  /** The page goes to black: after this, over this. */
  sleeps: { after: 3.4, over: 11 },
  /** How fast the sky turns (radians a second), before and after the last light. */
  turns: { from: 0.01, to: 0.085 },
  /** It comes to rest this slowly on a page left open. */
  rests: 6,
  /** Points a light has to be lifted, or how fast it has to rise (points a second), to be let go. */
  lift: 70,
  flick: 60,
  /** How far a finger may be from a light to take it. */
  reach: 46,
} as const;

/** The words of an evening (ms). They come late and leave slowly (`Leave.hush`), so nothing on the page hurries. */
export const KeptWords = {
  opens: 1000,
  /** After a light was let go. */
  follows: 900,
  /** What to do is said, and said again after a quiet while. */
  asks: 3200,
  asksAgain: 5500,
  /** Words that take a while to come are asked after this long. */
  gathers: 2600,
  /** The verse comes once the last words had this long, or longer if there are more of them (ms a word). */
  verse: { least: 9000, word: 450 },
  /** The way to end it comes under the verse. */
  goodnight: 4400,
  /** Those last words stand this long. */
  night: 7000,
} as const;

/** The color a kept light's night is drawn in, beside the page's own gold. */
export const Moonlit = { sky: '#6B8CAB', line: '#A8B5CC' } as const;

/** The year as a circle (`components/year`). */
export const YearMove = {
  /** The light comes round from the top until the ring is whole (ms). */
  comes: 3600,
  /** From the whole year to one day, and back. */
  near: { duration: 2600, easing: Ease.glide },
  /** The ring makes room for the choice under it. */
  aside: { duration: 1100, easing: Ease.glide },
  /** One way of keeping the year turning into another. */
  changes: { duration: 1200, easing: Ease.glide },
  /** Coming to rest on a day after the finger has let go. */
  settles: { duration: 900, easing: Ease.out },
  /** Going to a day far off, such as today. */
  returns: { duration: 1800, easing: Ease.glide },
  /** A day has to stay at the top this long before its verse comes (ms). */
  rests: 260,
} as const;

/** The wall of prayers (`components/prayers`). */
export const Lamps = {
  /** The lamps come up, one after another. */
  wakes: { duration: 2600, easing: Ease.steady },
  /** Up to one lamp, and back to the wall. */
  nears: { duration: 1600, easing: Ease.glide },
  /** The words under it come once the other lamps have gone (ms). */
  words: 600,
  /** And later under a lamp that comes up from below, once it has gone by where they stand (ms). */
  passes: 1250,
  /** Along the wall to the next one. */
  turns: { duration: 1400, easing: Ease.glide },
  /** The lamp goes up to make room for the keyboard. */
  raises: { duration: 900, easing: Ease.glide },
  /** A new prayer takes its light. */
  kindles: { duration: 2200, easing: Ease.glide },
  /** A lamp becomes a window. The drawing has its own pace inside this. */
  answers: { duration: 4600, easing: Ease.steady },
  unanswers: { duration: 1600, easing: Ease.steady },
  /** The wall has opened onto the morning, and its light is widest. */
  opens: 1900,
  /** The window is there, and the page asks how it was answered. */
  asks: 3500,
  /** The light grows while someone prays, and settles once they let go. */
  holds: { duration: 1800, easing: Ease.out },
  letsGo: { duration: 1400, easing: Ease.loop },
  /** A finger this long on the lamp is a hold (ms), and one this long was a prayer. */
  takes: 160,
  prays: 1200,
  /** How long the Amen stays. */
  amen: 3200,
} as const;

/** What a finger does in a way to study (components/methods). */
export const Study = {
  /** A thumb held until the light opens, and what happens if it lifts early. */
  hold: { duration: 3200, easing: Ease.steady },
  slip: { duration: 900, easing: Ease.out },
  /** A string let go comes back to rest. */
  settles: { duration: 1900, easing: Ease.loop },
  /** How far a page leans toward its next step to show the way, as a share of the step. */
  lean: 0.16,
  /** The clock its slow swell is drawn from. */
  swell: { duration: 6000, easing: Ease.steady },
} as const;

/** The ring of light around the field being written in (points). */
export const FOCUS_RING = 4;
