/**
 * The path a new series is made on, as plain numbers: where everything stands,
 * what each answer does to the land, and how one moment follows another. The
 * screen, the shader (`path-shader.ts`) and the tests all read it from here.
 *
 * "Show me the way of life" (Psalm 16:11).
 */
import type { DevotionalType, ThemeCategory } from '@/constants/devotional-types';
import { Flow } from '@/constants/light';

// ─── The land ────────────────────────────────────────────────────────────────

/** What a land is made of, each 0 to 1. */
export interface Land {
  /** Still water in place of furrows, and lower hills. */
  calm: number;
  /** Mountains in place of hills. */
  peak: number;
  /** How near the morning is. */
  dawn: number;
  /** Stars. */
  sky: number;
  rain: number;
}

const land = (calm: number, peak: number, dawn: number, sky: number, rain: number): Land => ({ calm, peak, dawn, sky, rain });

/** Before anything is chosen, and for a reader who would rather be led. */
const OPEN_LAND = land(0, 0, 0.2, 0.4, 0);

const THEME_LANDS: Record<ThemeCategory, Land> = {
  trust: land(0, 0, 0.34, 0.1, 0),
  rest: land(1, 0, 0.4, 0.3, 0),
  courage: land(0, 1, 0.3, 0.2, 0),
  hope: land(0, 0, 0.78, 0, 0),
  lament: land(0.55, 0.1, 0.12, 0, 1),
  wonder: land(0, 0.35, 0.06, 1, 0),
  identity: land(0, 0.5, 0.5, 0.2, 0),
  presence: land(0.75, 0, 0.2, 0.7, 0),
  healing: land(0.4, 0, 0.55, 0, 0.35),
  joy: land(0, 0.15, 0.9, 0, 0),
  purpose: land(0, 0.7, 0.55, 0, 0),
  gratitude: land(0.2, 0, 0.7, 0, 0),
  surrender: land(0.85, 0.25, 0.45, 0, 0),
  conviction: land(0, 0.9, 0.16, 0.35, 0),
  discipline: land(0, 0.6, 0.36, 0.1, 0),
  justice: land(0.5, 0.6, 0.3, 0, 0.2),
};
const PSALMS_LAND = land(0.6, 0, 0.35, 0.5, 0);
const STUDY_LAND = land(0, 0.2, 0.4, 0.4, 0);

/** The land for what a series is about. A study has its own; a theme it was given on the way is kept out of it. */
export function landFor({ theme, type }: { theme?: ThemeCategory; type?: DevotionalType }): Land {
  if (type === 'psalm_journey') return PSALMS_LAND;
  if (type && type !== 'personal') return STUDY_LAND;
  return (theme && THEME_LANDS[theme]) || OPEN_LAND;
}

/** What a land is most of all, for its sound. */
export type Ground = 'grass' | 'water' | 'heights' | 'rain' | 'stars' | 'dawn';
export function groundOf(on: Land): Ground {
  if (on.rain > 0.3) return 'rain';
  if (on.sky > 0.6) return 'stars';
  if (on.calm > 0.5) return 'water';
  if (on.peak > 0.4) return 'heights';
  return on.dawn > 0.6 ? 'dawn' : 'grass';
}

// ─── The words on the way ────────────────────────────────────────────────────

export interface PathWord {
  id: ThemeCategory;
  word: string;
  /** What the button says once it is chosen. */
  walk: string;
}

/** Six words at a time stand beside the path. Every theme is in one of the sets. */
export const WORD_SETS: readonly (readonly PathWord[])[] = [
  [
    { id: 'trust', word: 'Trust', walk: 'Walk toward trust' },
    { id: 'rest', word: 'Rest', walk: 'Walk toward rest' },
    { id: 'courage', word: 'Courage', walk: 'Walk toward courage' },
    { id: 'hope', word: 'Hope', walk: 'Walk toward hope' },
    { id: 'lament', word: 'Grief', walk: 'Walk through grief' },
    { id: 'wonder', word: 'Wonder', walk: 'Walk in wonder' },
  ],
  [
    { id: 'identity', word: 'Identity', walk: 'Walk toward who I am' },
    { id: 'presence', word: 'Presence', walk: 'Walk in God’s presence' },
    { id: 'healing', word: 'Healing', walk: 'Walk toward healing' },
    { id: 'joy', word: 'Joy', walk: 'Walk toward joy' },
    { id: 'purpose', word: 'Purpose', walk: 'Walk toward purpose' },
    { id: 'gratitude', word: 'Gratitude', walk: 'Walk in gratitude' },
  ],
  [
    { id: 'surrender', word: 'Surrender', walk: 'Walk toward surrender' },
    { id: 'conviction', word: 'Conviction', walk: 'Walk with conviction' },
    { id: 'discipline', word: 'Discipline', walk: 'Walk with discipline' },
    { id: 'justice', word: 'Justice', walk: 'Walk toward justice' },
  ],
];

/** How far over a finger the light is held. */
export const LIFTED = 30;

export const pathWord = (id: ThemeCategory | undefined) => WORD_SETS.flat().find((word) => word.id === id);

// ─── Where everything stands ─────────────────────────────────────────────────

/** Everything about the page that the shader and the words both need. Lengths in points. */
export interface PathPage {
  width: number;
  height: number;
  /** Where the land meets the sky. */
  horizon: number;
  /** 1 on the phone it was drawn for. A larger page has a larger land. */
  scale: number;
  /** How far up the path the first day stands: over whatever is at the foot of the page. */
  near: number;
}

/** The horizon, as a share of the page's height. */
const HORIZON = 0.47;
/** The phone it was drawn for. */
const DRAWN = { width: 402, land: 463 };
/** The last day of the longest series, as a share of the way to the horizon. */
const FURTHEST = 0.9;
/** The longest series the path is laid out for. */
const MOST_DAYS = 30;
/** Days stand closer together the further off they are. */
const CLOSING = 0.6;

export const within = (value: number, low: number, high: number) => {
  'worklet';
  return Math.min(high, Math.max(low, value));
};
const mix = (from: number, to: number, share: number) => {
  'worklet';
  return from + (to - from) * share;
};

/** `foot` is how much of the page's end is taken by buttons. */
export function pathPage(width: number, height: number, foot: number): PathPage {
  const horizon = Math.round(height * HORIZON);
  const deep = height - horizon;
  return {
    width,
    height,
    horizon,
    scale: within(Math.min(width / DRAWN.width, deep / DRAWN.land), 0.72, 1.7),
    near: within(foot / deep, 0.2, 0.52),
  };
}

/** A place on the path: 0 at the foot of the page, 1 at the horizon. The shader has the same two lines. */
export const pathY = (page: PathPage, along: number) => {
  'worklet';
  return page.height - along * (page.height - page.horizon);
};
export const pathX = (page: PathPage, along: number) => {
  'worklet';
  const z = within(along, 0, 1);
  return page.width / 2 + Math.sin(z * z * 1.6 + z * 5.6 + 0.2) * mix(96, 3, z ** 0.7) * page.scale;
};
/** How wide the path is there. */
const pathWide = (page: PathPage, along: number) => {
  'worklet';
  return mix(2.6, 64, (1 - within(along, 0, 1)) ** 1.25) * page.scale;
};

const share = (day: number) => {
  'worklet';
  return (day / MOST_DAYS) ** CLOSING;
};
/** How far along a day stands. It need not be a whole one: the light walks between them, and before the first it comes on evenly. */
export const dayAlong = (page: PathPage, day: number) => {
  'worklet';
  const reach = FURTHEST - page.near;
  const first = share(1);
  return page.near + reach * (day < 1 ? first * (1 - (1 - day) * CLOSING) : share(Math.min(day, MOST_DAYS)));
};

/** The day a place this far down the page belongs to, from the first to the last there can be. */
export const dayAtY = (page: PathPage, y: number, most: number) => {
  'worklet';
  const along = (page.height - y) / (page.height - page.horizon);
  return within(MOST_DAYS * (Math.max(0, along - page.near) / (FURTHEST - page.near)) ** (1 / CLOSING), 1, most);
};

/** Where a word stands, and the light beside it. */
export interface Spot {
  /** The edge of the word that faces the path. */
  x: number;
  y: number;
  /** Which side of the path it is on. */
  side: -1 | 1;
  light: { x: number; y: number };
}

/** How far a word stands from the edge of the path. */
const BESIDE = 26;
const spotAt = (page: PathPage, along: number, side: -1 | 1): Spot => {
  const edge = pathX(page, along) + side * (pathWide(page, along) * 0.5);
  const y = pathY(page, along);
  return { x: edge + side * BESIDE, y, side, light: { x: edge + side * 9, y } };
};

/** Words beside the path, first the nearest, one on each side in turn. `foot` is what the buttons take. */
export function wordSpots(page: PathPage, count: number, foot: number): Spot[] {
  const deep = page.height - page.horizon;
  const first = (foot + 26) / deep;
  const last = 1 - 30 / deep;
  return Array.from({ length: count }, (_, index) => (
    spotAt(page, mix(first, last, count > 1 ? index / (count - 1) : 0), index % 2 ? 1 : -1)
  ));
}

/** The lengths a series can have, standing where their last day does. */
export const lengthSpots = (page: PathPage, lengths: readonly number[]): Spot[] => (
  lengths.map((days, index) => spotAt(page, dayAlong(page, days), index % 2 ? -1 : 1))
);

/** The length a light held here asks for. */
export const lengthAt = (page: PathPage, lengths: readonly number[], y: number): number => {
  'worklet';
  let best = lengths[0];
  for (const days of lengths) {
    if (Math.abs(pathY(page, dayAlong(page, days)) - y) < Math.abs(pathY(page, dayAlong(page, best)) - y)) best = days;
  }
  return best;
};

/** The word a light held here has come to, or -1. Going across counts for less than going up or down. */
export const wordAt = (spots: readonly Spot[], x: number, y: number): number => {
  'worklet';
  let best = -1;
  let nearest = 58;
  spots.forEach((spot, index) => {
    const away = Math.hypot((spot.x + spot.side * 30 - x) * 0.55, (spot.y - y) * 1.5);
    if (away < nearest) {
      nearest = away;
      best = index;
    }
  });
  return best;
};

// ─── One moment, and the next ────────────────────────────────────────────────

/** Everything that glides. Each leaves and arrives at rest, and can be sent somewhere else on the way. */
const GLIDES = ['told', 'calm', 'peak', 'dawn', 'sky', 'rain', 'sun', 'quiet', 'way', 'kept', 'lamp', 'foot', 'days', 'day', 'x', 'y', 'warm', 'pace'] as const;
export type Glide = (typeof GLIDES)[number];
export type Goals = Record<Glide, number>;

/** How long each takes to all but get there (s). */
const TAKES: Goals = {
  told: 4.2, calm: 3.2, peak: 3.2, dawn: 3.6, sky: 3.4, rain: 3, sun: 5.4, quiet: 2.2, way: 2.6, kept: 2.4, lamp: 2, foot: 2.4, days: 1.8, day: 2.4, x: 2, y: 2, warm: 2.2, pace: 2,
};
/** The same under a finger: the light comes along at once. */
const HELD = 0.26;
const UNDER_A_FINGER: readonly Glide[] = ['x', 'y', 'day', 'days'];

/** A glide of this many seconds is this many times its own speed. */
const REACH = 9;

/** Where the light is walking between the first day and the last, and how it goes. */
export interface Walk {
  /** How many days there are. */
  days: number;
  /** Walks there and back by itself, for as long as the series is being written. */
  goes: boolean;
}

export interface PathWants {
  goals: Goals;
  walk: Walk;
  /** A finger has the light. */
  held: boolean;
  /** The clock runs. */
  moves: boolean;
  /** Reduce Motion: nothing travels, and a changed land comes up in the light instead of changing before one's eyes. */
  still: boolean;
}

/** A ring of light going out over the land from where something was chosen. */
export interface Ring { x: number; y: number; gone: number }
const RING_LASTS = 4600;
const NO_RING: Ring = { x: 0, y: 0, gone: 1 };

export interface PathMoment {
  at: Goals;
  speed: Goals;
  /** Between where it is and where it is wanted, so that nothing starts with a jerk. */
  aim: Goals;
  /** The land's own slow clock (ms). */
  clock: number;
  /** How far the light is on its walk: 0 at the first day, 1 at the last, 2 back again. */
  walked: number;
  rings: Ring[];
  /** Nothing is left to do. */
  rests: boolean;
}

export function restingAt(goals: Goals, clock: number = Flow.still): PathMoment {
  const none = Object.fromEntries(GLIDES.map((name) => [name, 0])) as Goals;
  return { at: { ...goals }, speed: none, aim: { ...goals }, clock, walked: 0, rings: [NO_RING, NO_RING, NO_RING, NO_RING], rests: false };
}

/** One way along all the days, longer for a longer series (ms). */
const walkLasts = (days: number) => {
  'worklet';
  return 9000 + days * 420;
};
/** The day the light is at on its walk, slow at both ends. */
export const walkedTo = (walked: number, days: number) => {
  'worklet';
  return mix(1, days, 0.5 - 0.5 * Math.cos(walked * Math.PI));
};

/** What makes one land another. Under Reduce Motion none of it is seen changing. */
const SHAPES: readonly Glide[] = ['calm', 'peak', 'sky', 'rain', 'way', 'days', 'day', 'x', 'y'];
/** Under Reduce Motion, how long light takes to go or come (ms). */
const FADES = 260;
const HARDLY = 0.0004;

/** This many milliseconds on. */
export const stepPath = (was: PathMoment, passed: number, wants: PathWants): PathMoment => {
  'worklet';
  const { goals, walk, held, moves, still } = wants;
  const dt = passed / 1000;
  const at = { ...was.at };
  const speed = { ...was.speed };
  const aim = { ...was.aim };

  if (still) {
    // The finger still carries the light. Everything else changes in the dark.
    const other = SHAPES.some((name) => Math.abs(goals[name] - at[name]) > HARDLY);
    if (other && !held && at.told > 0) at.told = Math.max(0, at.told - passed / FADES);
    else {
      for (const name of GLIDES) if (name !== 'told') at[name] = goals[name];
      at.told = Math.min(goals.told, at.told + passed / FADES);
    }
    return { ...was, at, speed, aim: { ...at }, clock: Flow.still, rests: at.told === goals.told && !SHAPES.some((name) => Math.abs(goals[name] - at[name]) > HARDLY) };
  }

  const walked = walk.goes && moves ? (was.walked + passed / walkLasts(walk.days)) % 2 : was.walked;
  // A land whose own clock is to stand still can rest once everything has arrived.
  let rests = !moves || goals.pace === 0;
  for (const name of GLIDES) {
    const goal = name === 'day' && walk.goes ? walkedTo(walked, walk.days) : goals[name];
    const rate = REACH / (held && UNDER_A_FINGER.includes(name) ? HELD : TAKES[name]);
    const fade = Math.exp(-rate * dt);
    const near = goal + (aim[name] - goal) * fade;
    // A spring that never swings past, worked out exactly, so a slow frame can't upset it.
    const off = at[name] - near;
    const push = (speed[name] + rate * off) * dt;
    aim[name] = near;
    speed[name] = (speed[name] - rate * push) * fade;
    at[name] = near + (off + push) * fade;
    if (Math.abs(at[name] - goal) < HARDLY && Math.abs(speed[name]) < HARDLY) {
      at[name] = goal;
      aim[name] = goal;
      speed[name] = 0;
    } else if (moves || name !== 'pace') rests = false;
  }
  const rings = was.rings.map((ring) => (ring.gone < 1 ? { ...ring, gone: Math.min(1, ring.gone + passed / RING_LASTS) } : ring));
  if (rings.some((ring) => ring.gone < 1)) rests = false;
  return { at, speed, aim, clock: moves ? was.clock + passed * at.pace : was.clock, walked, rings, rests };
};

/** A ring of light from here. It takes the place of the oldest. */
export const ringFrom = (was: PathMoment, x: number, y: number): PathMoment => {
  'worklet';
  let oldest = 0;
  was.rings.forEach((ring, index) => { if (ring.gone > was.rings[oldest].gone) oldest = index; });
  return { ...was, rings: was.rings.map((ring, index) => (index === oldest ? { x, y, gone: 0 } : ring)) };
};

/** Where the light is: wherever it was carried, or on the path, or between the two. */
export const lampAt = (page: PathPage, at: Goals) => {
  'worklet';
  const along = Math.max(0.05, dayAlong(page, at.day));
  const onIt = within(at.way, 0, 1);
  return { x: mix(at.x, pathX(page, along), onIt), y: mix(at.y, pathY(page, along), onIt) };
};

// ─── What each page asks of the land ─────────────────────────────────────────

export type PathStage = 'word' | 'tell' | 'far' | 'wait' | 'open';

/** On the first page the light waits here: low, in the middle, where setup leaves it. */
export const lampStart = (page: PathPage, foot: number) => {
  const along = within((foot + 4) / (page.height - page.horizon), 0.1, 0.45);
  return { x: pathX(page, along), y: pathY(page, along) };
};

/** While someone writes, the light stands on the path before the first day. */
const LISTENS = -1;
/** What they have written brings the morning this much nearer, in this many words. */
const TOLD_LIGHT = { most: 0.16, words: 40 };

export function goalsFor({ stage, land: on, days, lamp, written = 0 }: {
  stage: PathStage;
  land: Land;
  days: number;
  /** Where the light was last put down by hand. */
  lamp: { x: number; y: number };
  /** How many words they have written. */
  written?: number;
}): Goals {
  const lit = Math.min(1, written / TOLD_LIGHT.words) * TOLD_LIGHT.most;
  const opened = stage === 'open';
  const onTheWay = stage !== 'word';
  return {
    told: 1,
    ...on,
    // "Every mountain and hill made low": they make way for the words, and then for the sun (Isaiah 40:4).
    peak: on.peak * (opened ? 0.35 : stage === 'wait' ? 0.6 : 1),
    dawn: opened ? 1 : Math.min(0.92, Math.max(on.dawn + lit, stage === 'wait' ? 0.42 : 0)),
    sky: opened ? 0 : on.sky,
    rain: opened ? 0 : on.rain,
    sun: opened ? 1 : 0,
    quiet: stage === 'tell' ? 0.72 : 0,
    way: onTheWay ? 1 : 0,
    kept: stage === 'far' ? 1 : stage === 'wait' ? 0.4 : 0,
    lamp: 1,
    foot: stage === 'wait' || opened ? 1 : stage === 'far' ? 0.7 : 0,
    days: stage === 'far' || stage === 'wait' || opened ? days : 0,
    day: stage === 'tell' ? LISTENS : opened ? 1 : stage === 'word' ? 0 : days,
    x: lamp.x,
    y: lamp.y,
    warm: lit / TOLD_LIGHT.most,
    // Nothing moves behind someone who is writing.
    pace: stage === 'tell' ? 0 : 1,
  };
}
