import { Homecoming } from '@/constants/light';
import type { Welcome } from '@/lib/welcome-back';

/**
 * What a hand does in each welcome, and what the light does about it. Every
 * function here is a worklet over one plain state, stepped at a fixed rate, so a
 * test can play a whole one. Lengths are in points, times in seconds.
 */

export interface Point { x: number; y: number }

/** The page the scene stands on, with Today under it. */
export interface WelcomePlace {
  width: number;
  height: number;
  /** The middle of Today's sky, and half its width. */
  middle: number;
  half: number;
  /** Today's horizon at its middle, and how far it falls to the sides. */
  horizon: number;
  drop: number;
  /** Where the stars of the days that were read stand on Today. */
  stars: readonly Point[];
  /** Where the lamp is, for the light on the road. */
  lamp: Point;
}

export type WelcomeAnswer =
  | { felt: 'tick' | 'soft' | 'bloom'; share: number }
  | { heard: 'touch' | 'step' | 'open'; at: number }
  /** How far the light has come, 0 to 1. `held` is whether a hand is holding on to it. */
  | { share: number; held: boolean }
  | { phase: 'met' | 'home' | 'over' };

export interface WelcomeState {
  welcome: Welcome;
  /** How long it was, 0 to 1. */
  gone: number;
  /** Nothing may move: the scene stands as it ends, and light only comes up and goes. */
  still: boolean;
  phase: 'come' | 'met' | 'home' | 'over';
  t: number;
  /** When this phase began. */
  since: number;
  skipped: boolean;
  /** How far the hand has brought it, and what is drawn of that. */
  k: number;
  shown: number;
  idle: number;
  hand: Point | null;
  /** A hold that has begun goes up and down in its own time. */
  gait: number;
  walks: boolean;
  /** The sky: turning still to come, how far it has yet to turn, and how long its lines are. */
  spin: number;
  turn: number;
  trail: number;
  /** The field: how grown it is from left to right, what is drawn of that, and how it is pushed. */
  grown: number[];
  risen: number[];
  push: number;
  /** Where the push is going, so the grass bends with a hand and never snaps to it. */
  leans: number;
  /** Where a hand last was. */
  at: number;
  sweep: number;
  marks: number;
  lit: number;
  lastShare: number;
  /** Whether a hand was holding on when that was told. */
  holds: boolean;
  answers: WelcomeAnswer[];
}

/** The field is known in this many places from left to right. */
export const COLUMNS = 12;
/** A sky brings home this many stars at most, the latest ones. */
export const STARS = 12;
/** On the road the light comes this near before it is met. */
const MEETS_AT = 0.2;
/** The pole the sky turns round, from the middle of the page and its horizon. */
const POLE = { x: 61, y: -178 } as const;
const TURN = Math.PI * 2;

export const clamp = (value: number, from: number, to: number) => {
  'worklet';
  return Math.min(to, Math.max(from, value));
};
export const mix = (from: number, to: number, share: number) => {
  'worklet';
  return from + (to - from) * share;
};
export const calm = (value: number) => {
  'worklet';
  const x = clamp(value, 0, 1);
  return x * x * x * (x * (x * 6 - 15) + 10);
};

/** Larger on a larger screen, but never by much. */
export const sizeOf = (place: WelcomePlace) => {
  'worklet';
  return clamp(Math.min(place.width / 402, place.height / 874), 0.8, 1.45);
};
export const poleOf = (place: WelcomePlace): Point => {
  'worklet';
  const size = sizeOf(place);
  return { x: place.middle + POLE.x * size, y: place.horizon + POLE.y * size };
};

/** The road, from the foot of the page (0) to the horizon (1). */
export const roadAt = (place: WelcomePlace, z: number): Point => {
  'worklet';
  const bend = mix(96, 3, Math.pow(clamp(z, 0, 1), 0.7)) * sizeOf(place);
  return { x: place.middle + Math.sin(z * z * 1.6 + z * 5.6 + 0.2) * bend, y: mix(place.height, place.horizon, z) };
};

export function beginWelcomeScene(welcome: Welcome, gone: number, still: boolean): WelcomeState {
  const far = still ? 1 : 0;
  return {
    welcome, gone, still, phase: 'come', t: 0, since: 0, skipped: false,
    k: far, shown: far, idle: 0, hand: null, gait: 0, walks: false,
    spin: 0, turn: still ? 0 : -mix(0.5, 2.5, gone), trail: still ? 0 : mix(0.34, 1.62, gone),
    grown: Array.from({ length: COLUMNS }, () => far), risen: Array.from({ length: COLUMNS }, () => far), push: 0, leans: 0, at: 0, sweep: 0,
    marks: 0, lit: 0, lastShare: -1, holds: false, answers: [],
  };
}

const enter = (s: WelcomeState, phase: 'met' | 'home' | 'over') => {
  'worklet';
  s.phase = phase;
  s.since = s.t;
  s.answers.push({ phase });
  if (phase !== 'met') return;
  s.k = 1;
  s.hand = null;
  s.answers.push({ heard: 'open', at: 0 }, { felt: 'bloom', share: 1 });
};

/** A hand passing over the field brings it up under itself. */
const stroke = (s: WelcomeState, place: WelcomePlace, x: number, far: number) => {
  'worklet';
  const at = (x / place.width) * (COLUMNS - 1);
  const by = Math.min(0.3, (Math.abs(far) / (44 * (place.width / 402))) * mix(0.95, 0.3, s.gone));
  for (let i = 0; i < COLUMNS; i += 1) s.grown[i] = Math.min(1, s.grown[i] + Math.exp(-((i - at) * (i - at)) / 1.1) * by);
};

export const pressWelcome = (s: WelcomeState, place: WelcomePlace, x: number, y: number) => {
  'worklet';
  if (s.phase === 'met') {
    // The verse can be read before a touch moves on.
    if (s.t - s.since > Homecoming.verse.after + 1) enter(s, 'home');
    return;
  }
  if (s.phase !== 'come' || s.still) return;
  s.hand = { x, y };
  s.at = x;
  s.idle = 0;
  s.answers.push({ felt: 'soft', share: 0 }, { heard: 'touch', at: 0 });
  if (s.welcome === 'road') s.walks = true;
  if (s.welcome === 'field') stroke(s, place, x, 10);
};

export const dragWelcome = (s: WelcomeState, place: WelcomePlace, x: number, y: number) => {
  'worklet';
  const hand = s.hand;
  if (!hand || s.phase !== 'come') return;
  const dx = x - hand.x;
  if (s.welcome === 'field') {
    stroke(s, place, x, dx);
    s.leans = clamp(s.leans + dx * 0.05, -1.4, 1.4);
  }
  if (s.welcome === 'sky') {
    const pole = poleOf(place);
    let d = Math.atan2(y - pole.y, x - pole.x) - Math.atan2(hand.y - pole.y, hand.x - pole.x);
    if (d > Math.PI) d -= TURN;
    if (d < -Math.PI) d += TURN;
    // Any way a finger moves brings the stars on. Nobody has to find out which way is right.
    const across = Math.hypot(dx, y - hand.y) / Math.max(70, Math.hypot(x - pole.x, y - pole.y));
    s.spin += Math.min(Math.max(Math.abs(d) * 0.9, across * 0.6), 0.12) / mix(1.3, 2.7, s.gone);
  }
  s.hand = { x, y };
  s.at = x;
};

export const liftWelcome = (s: WelcomeState) => {
  'worklet';
  s.hand = null;
  s.idle = 0;
};

/** Straight to Today, from wherever it is. */
export const skipWelcome = (s: WelcomeState) => {
  'worklet';
  if (s.phase === 'home' || s.phase === 'over') return;
  // Once it has all been brought home there is nothing left to leave out.
  s.skipped = s.phase === 'come';
  s.hand = null;
  enter(s, 'home');
};

/** How much of the way a second of holding is worth. */
const paceOf = (s: WelcomeState) => {
  'worklet';
  if (s.welcome === 'road') return 1 / mix(3.6, 6, s.gone);
  if (s.welcome === 'wick') return 1 / mix(2.6, 5, s.gone);
  return 0.2;
};

/** How far a hand brings it in this step. */
const given = (s: WelcomeState, dt: number) => {
  'worklet';
  if (s.welcome === 'sky') {
    const part = s.spin * (1 - Math.exp(-dt / 0.35));
    s.spin -= part;
    return part;
  }
  if (s.welcome === 'field') {
    let sum = 0;
    for (let i = 0; i < COLUMNS; i += 1) sum += s.grown[i];
    return Math.max(0, clamp(sum / COLUMNS / 0.9, 0, 1) - s.k) * (1 - Math.exp(-dt / 0.25));
  }
  // Whoever has set out keeps walking, more slowly, once they let go. The wick has to be held.
  const goes = s.hand ? 1 : s.walks ? 0.62 : 0;
  s.gait += (goes - s.gait) * (1 - Math.exp(-dt / 0.48));
  return s.gait * paceOf(s) * dt;
};

const come = (s: WelcomeState, place: WelcomePlace, dt: number) => {
  'worklet';
  const since = s.t - s.since;
  s.idle = s.hand ? 0 : s.idle + dt;
  let own = 0;
  if (since > Homecoming.leads.after && s.idle > Homecoming.leads.idle) {
    own = paceOf(s) * 0.55 * dt;
    if (s.welcome === 'field') {
      s.sweep = (s.sweep + dt * 0.24) % 1;
      stroke(s, place, s.sweep * place.width, 120 * (place.width / 402) * dt);
      own = 0;
    }
  }
  s.k = clamp(s.k + own + given(s, dt), 0, 1);
  // One small answer after another on the way.
  const steps = s.welcome === 'road' ? 9 : 7;
  const mark = Math.floor(s.k * steps);
  if (mark > s.marks) {
    s.marks = mark;
    s.answers.push({ felt: 'tick', share: s.k }, { heard: 'step', at: mark });
  }
  if (s.k >= 0.985 && since > 1.6) enter(s, 'met');
};

/** How far the scene has gone home, 0 to 1. */
export const homeOf = (s: WelcomeState) => {
  'worklet';
  if (s.phase === 'over') return 1;
  return s.phase === 'home' ? calm((s.t - s.since) / Homecoming.goes) : 0;
};
/** How far star `index` has come up in its place. */
export const litOf = (s: WelcomeState, index: number) => {
  'worklet';
  if (s.phase === 'over') return 1;
  const { after, apart, over } = Homecoming.star;
  // The sky brings its stars home by itself, so they answer as soon as they are met.
  const own = s.welcome === 'sky' ? s.phase !== 'come' : s.phase === 'home';
  if (!own) return 0;
  if (s.welcome === 'sky' && s.phase === 'home') return 1;
  // The lights of the field have a way to go first.
  const starts = after + (s.welcome === 'field' ? 0.9 : 0) + index * apart;
  return calm((s.t - s.since - starts) / over);
};
/** How much of the scene is over Today. */
export const coverOf = (s: WelcomeState) => {
  'worklet';
  const up = calm(s.t / Homecoming.covers);
  if (s.phase === 'over') return 0;
  if (s.phase !== 'home') return up;
  const since = s.t - s.since;
  if (s.skipped || s.still) return up * (1 - calm(since / Homecoming.skips));
  return up * (1 - calm((since - Homecoming.clears.after) / Homecoming.clears.over));
};
const homeLasts = (s: WelcomeState) => {
  'worklet';
  return s.skipped || s.still ? Homecoming.skips : Homecoming.clears.after + Homecoming.clears.over;
};
export const metOf = (s: WelcomeState) => {
  'worklet';
  if (s.phase === 'come' || s.skipped) return 0;
  return s.phase === 'met' ? calm((s.t - s.since) / Homecoming.meets) : 1;
};
/** The verse. */
export const verseOf = (s: WelcomeState) => {
  'worklet';
  if (s.phase === 'met') return calm((s.t - s.since - Homecoming.verse.after) / Homecoming.verse.over);
  return s.phase === 'home' && !s.skipped ? 1 - calm((s.t - s.since) / 1) : 0;
};
/** The greeting and what to do. */
export const greetingOf = (s: WelcomeState) => {
  'worklet';
  if (s.phase === 'come') return 1;
  return s.phase === 'met' || s.skipped ? 1 - calm((s.t - s.since) / 0.8) : 0;
};
export const toldOf = (s: WelcomeState) => {
  'worklet';
  return s.still ? 1 : calm(s.t / Homecoming.comes);
};

/** One small step in time. */
export const stepWelcome = (s: WelcomeState, place: WelcomePlace, dt: number) => {
  'worklet';
  if (s.phase === 'over') return;
  s.t += dt;
  const since = s.t - s.since;
  if (s.phase === 'come') {
    if (!s.still) come(s, place, dt);
    else if (since > 3.2) enter(s, 'met');
  } else if (s.phase === 'met') {
    if (since > Homecoming.stays) enter(s, 'home');
  } else if (since > homeLasts(s)) enter(s, 'over');

  s.shown += (s.k - s.shown) * (1 - Math.exp(-dt / 0.22));
  if (!s.still && s.welcome === 'sky') {
    const eased = 1 - Math.pow(1 - clamp(s.shown, 0, 1), 1.7);
    s.turn = -mix(0.5, 2.5, s.gone) * (1 - eased);
    s.trail = mix(0.34, 1.62, s.gone) * (1 - calm(s.shown * 1.02));
  }
  if (!s.still && s.welcome === 'field') {
    s.leans *= Math.exp(-dt / 0.7);
    s.push += (s.leans - s.push) * (1 - Math.exp(-dt / 0.12));
    for (let i = 0; i < COLUMNS; i += 1) {
      if (s.phase === 'met') s.grown[i] += (1 - s.grown[i]) * (1 - Math.exp(-dt / 0.9));
      s.risen[i] += (s.grown[i] - s.risen[i]) * (1 - Math.exp(-dt / 0.5));
    }
  }
  // A note for each star that comes up in its place, up to as many as there is time to hear.
  const count = Math.min(place.stars.length, 6);
  if (!s.skipped && !s.still && s.lit < count && litOf(s, s.lit) > 0.12) {
    s.lit += 1;
    s.answers.push({ heard: 'step', at: 1 + s.lit }, { felt: 'tick', share: s.lit / count });
  }
  const held = s.hand !== null && (s.welcome === 'road' || s.welcome === 'wick') && s.phase === 'come';
  if (s.phase === 'come' && (Math.abs(s.shown - s.lastShare) > 0.012 || held !== s.holds)) {
    s.lastShare = s.shown;
    s.holds = held;
    s.answers.push({ share: s.shown, held });
  }
};

/** Where star `index` is now, and how bright: x, y, 0 to 1. */
export const starNow = (s: WelcomeState, place: WelcomePlace, index: number): [number, number, number] => {
  'worklet';
  const home = place.stars[index];
  if (!home) return [0, 0, 0];
  const lit = litOf(s, index);
  if (s.welcome === 'sky') {
    // They are out from the first. Each one brightens once it is home.
    return [home.x, home.y, 0.82 + 0.18 * lit + 0.6 * lit * (1 - lit)];
  }
  if (s.welcome === 'field' && s.phase === 'home' && !s.skipped && !s.still) {
    // It rises out of the grass, on a slight bend.
    const { after, apart } = Homecoming.star;
    const go = calm((s.t - s.since - index * apart * 0.8) / (after + 1.6));
    const from = { x: place.width * (0.14 + 0.72 * ((index * 0.618 + 0.1) % 1)), y: place.horizon + 70 + ((index * 37) % 50) };
    return [
      mix(from.x, home.x, go) + Math.sin(go * Math.PI) * (index % 2 ? 26 : -22),
      mix(from.y, home.y, go),
      clamp(go * 4, 0, 1),
    ];
  }
  return [home.x, home.y, lit];
};

/** Where star `index` is while the sky is still turned, how far from the pole, and at which angle. */
export const turnedNow = (s: WelcomeState, place: WelcomePlace, index: number): [number, number, number, number] => {
  'worklet';
  const star = place.stars[index];
  if (!star) return [0, 0, 0, 0];
  const pole = poleOf(place);
  const far = Math.hypot(star.x - pole.x, star.y - pole.y);
  const angle = Math.atan2(star.y - pole.y, star.x - pole.x) + s.turn;
  return [pole.x + far * Math.cos(angle), pole.y + far * Math.sin(angle), far, angle];
};

/** The light on the road and the reader's own: x, y, size, brightness. */
export const lightsNow = (s: WelcomeState, place: WelcomePlace): { near: number; me: number; light: number[]; mine: number[] } => {
  'worklet';
  const size = sizeOf(place);
  const near = mix(1, MEETS_AT, Math.pow(calm(s.shown), 0.86));
  const me = mix(0.09, MEETS_AT, calm(s.shown * 1.1));
  const home = homeOf(s);
  const at = roadAt(place, near);
  const by = roadAt(place, me);
  const far = calm(s.shown * 9);
  return {
    near,
    me,
    light: [
      mix(at.x, place.lamp.x, home),
      mix(at.y - mix(16, 5, near) * size, place.lamp.y, home),
      mix(mix(6.4, 1.8, near) * (1 + metOf(s) * 0.35), 4.4, home) * size,
      s.skipped ? 0 : far,
    ],
    mine: [by.x, by.y - 14 * size, mix(4, 5.4, s.shown) * size, toldOf(s) * (1 - metOf(s)) * (1 - home) * 0.8],
  };
};
