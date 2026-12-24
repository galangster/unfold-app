/**
 * What makes the companion seem alive: one small simulation that runs on the
 * UI thread, once a frame, for the whole character.
 *
 * It breathes, looks about, blinks when it looks somewhere new, and now and
 * then does something of its own. It never repeats a loop. Everything it is
 * asked for (a mood, a shape, a reaction) is something it moves toward from
 * where it is, so nothing it does ever snaps.
 *
 * No drawing here. `companion-paint.ts` draws the state this leaves behind.
 */
import { COMPANION_FORM_SHAPES, COMPANION_FORMS, OUTLINE_POINTS, type CompanionForm } from './companion-forms';

export const COMPANION_MOODS = [
  'gentle',
  'thoughtful',
  'encouraging',
  'welcome',
  'joyful',
  'tender',
  'wonder',
  'sleepy',
  'praying',
  'playful',
  'listening',
] as const;

export type CompanionMood = (typeof COMPANION_MOODS)[number];

export const COMPANION_REACTIONS = ['greet', 'poke', 'nod', 'cheer', 'bow', 'letGo', 'hug', 'spin', 'dizzy'] as const;

export type CompanionReaction = (typeof COMPANION_REACTIONS)[number];

/** What a face is made of. One row per mood, in this order. */
export const DIALS = [
  'w', 'h', 'lid', 'tilt', 'squint', 'gap', 'asym', 'gazeY', 'shutLeft', 'shutRight', 'arc', 'glint', 'pupil', 'blush', 'smile', 'open',
] as const;

/** Where each of them sits in a row. */
export const DIAL = Object.fromEntries(DIALS.map((name, index) => [name, index])) as Record<(typeof DIALS)[number], number>;

/**
 * `arc` bends a closed eye: up for delight, down for rest or prayer.
 * `tilt` lifts the inner corners of the lids.
 */
const MOOD_DIALS: Record<CompanionMood, readonly number[]> = {
  //            w    h     lid   tilt   sqnt  gap  asym  gazeY  shL shR arc glint pupil blush smile open
  gentle:      [8.2, 10.6, 0.06, 0,     0.02, 7.4, 0,    -0.06, 0, 0, -1, 0.7,  0.5,  0.12, 0.16, 0],
  thoughtful:  [8,   10.2, 0.24, 0.35,  0.08, 7.6, 0.1,  0.02,  0, 0, -1, 0.55, 0.35, 0.1,  0.06, 0],
  encouraging: [8.6, 10.2, 0.02, 0.1,   0.2,  7.4, 0,    0.02,  0, 0, 1,  0.85, 0.6,  0.4,  0.42, 0],
  welcome:     [8.9, 11.4, 0,    0.1,   0.08, 7.8, 0,    -0.08, 0, 0, 1,  0.95, 0.7,  0.4,  0.55, 0],
  joyful:      [8.8, 10.8, 0,    0,     0.1,  7.8, 0,    -0.04, 1, 1, 1,  0.95, 0.7,  0.85, 0.9,  0],
  tender:      [8.7, 10.8, 0.1,  0.6,   0.1,  7.4, 0,    0.05,  0, 0, 1,  1,    0.95, 0.6,  0.26, 0],
  wonder:      [9.6, 12.6, 0,    0,     0,    8,   0,    -0.12, 0, 0, -1, 1,    1,    0.3,  0,    0.75],
  sleepy:      [8.2, 10.4, 0.56, 0.2,   0.03, 7.6, 0,    0.08,  0, 0, -1, 0.35, 0.4,  0.3,  0.12, 0],
  praying:     [8.2, 10.4, 0.1,  0.2,   0,    7.8, 0,    0.1,   1, 1, -1, 0.4,  0.5,  0.3,  0.2,  0],
  playful:     [8.8, 11,   0,    -0.25, 0.08, 7.6, 0,    -0.04, 0, 1, 1,  0.95, 0.6,  0.5,  0.75, 0],
  listening:   [8.8, 11.6, 0,    0.3,   0,    7.6, 0.04, -0.08, 0, 0, -1, 0.95, 0.8,  0.2,  0.18, 0],
};
const FACES = COMPANION_MOODS.map((mood) => MOOD_DIALS[mood]);
const SHAPES = COMPANION_FORMS.map((form) => COMPANION_FORM_SHAPES[form]);

export const FORM = Object.fromEntries(COMPANION_FORMS.map((form, i) => [form, i])) as Record<CompanionForm, number>;
export const MOOD = Object.fromEntries(COMPANION_MOODS.map((mood, i) => [mood, i])) as Record<CompanionMood, number>;

/** Small things it does. Zero is nothing. */
const DOES = {
  none: 0, peek: 1, hop: 2, spin: 3, haloTip: 4, sway: 5, stretch: 6, marvel: 7, nod: 8, giggle: 9, dizzy: 10, greet: 11, cheer: 12, bow: 13, letGo: 14, hug: 15, yawn: 16, wink: 17, muse: 18,
} as const;
/** Seconds each takes. */
const TAKES = [0, 2.6, 1.7, 1.25, 1.5, 3.2, 1.8, 1.9, 0.9, 0.95, 1.9, 1.5, 1.9, 2, 1.1, 2.1, 2.4, 1.1, 2.8];
const REACTION_DOES: Record<CompanionReaction, number> = {
  greet: DOES.greet, poke: DOES.giggle, nod: DOES.nod, cheer: DOES.cheer, bow: DOES.bow, letGo: DOES.letGo, hug: DOES.hug, spin: DOES.spin, dizzy: DOES.dizzy,
};
export const REACTION = Object.fromEntries(COMPANION_REACTIONS.map((name) => [name, REACTION_DOES[name]])) as Record<CompanionReaction, number>;

const LIVELY: readonly number[] = [DOES.peek, DOES.hop, DOES.spin, DOES.haloTip, DOES.sway, DOES.marvel, DOES.wink, DOES.peek, DOES.stretch];
const CALM: readonly number[] = [DOES.peek, DOES.muse, DOES.sway, DOES.haloTip, DOES.peek, DOES.wink, DOES.hop, DOES.stretch, DOES.marvel, DOES.spin];
const DROWSY: readonly number[] = [DOES.yawn, DOES.sway, DOES.sway];
const CLOSE: readonly number[] = [DOES.sway, DOES.nod, DOES.haloTip];

/** What the companion is asked to be. Written from React, read each frame. */
export type CompanionWish = {
  form: number;
  mood: number;
  thinking: boolean;
  talking: boolean;
  /** 0 rests between the things it does, 1 hardly rests, -1 does nothing of its own. */
  energy: number;
  /** Where to look, from -1 to 1 each way, or null to look about. */
  gazeX: number | null;
  gazeY: number | null;
  /** How loud the reader is speaking, 0 to 1. */
  voice: number;
};

export type CompanionLife = {
  time: number;
  seed: number;
  // Shape
  form: number;
  before: number;
  /** 0 to 1 while the halo passes over it, 1 once it is done. */
  change: number;
  hoopY: number;
  /** 1 where the halo was already there to pass over it, 0 where it has to appear. */
  hoop: number;
  from: number[];
  points: number[];
  faceX: number;
  faceY: number;
  faceScale: number;
  faceSpread: number;
  // Body
  x: number;
  y: number;
  rotate: number;
  scaleX: number;
  scaleY: number;
  /** Breath, voice and wobble, on top of what it is doing. */
  breathX: number;
  breathY: number;
  float: number;
  squash: number;
  squashSpeed: number;
  push: number;
  pushSpeed: number;
  // Halo
  halo: number;
  haloY: number;
  haloSpeed: number;
  haloRotate: number;
  // Face
  yaw: number;
  spin: number;
  pitch: number;
  gazeX: number;
  gazeY: number;
  lookX: number;
  lookY: number;
  nextLook: number;
  /** The small, quick shifts eyes make even while they rest on something. */
  dartX: number;
  dartY: number;
  nextDart: number;
  /** Where the head has turned to. The eyes go first and it comes after. */
  headX: number;
  headY: number;
  dials: number[];
  /** How closed the lids are, 0 to 1. The right one runs a breath behind. */
  blink: number;
  blinkRight: number;
  /** How closed they are for the halo to pass. */
  cover: number;
  /** How wide its pupils are. */
  pupil: number;
  blinkAt: number;
  blinkAgain: boolean;
  /** Now and then the lids only come partway. */
  blinkDepth: number;
  // Doing
  does: number;
  since: number;
  nextDoes: number;
  last: number;
  pokes: number;
  pokedAt: number;
  // Thinking: the pearl as three
  split: number;
  splitLeft: number;
  splitRight: number;
  voice: number;
  /** When light last left it, and how much. */
  burstAt: number;
  burstSeed: number;
  burstSize: number;
};

/** Where the halo rests, from the middle of the head. */
const TOP = -30.8;

/** Seconds the halo takes to pass over it. */
export const CHANGE_SECONDS = 0.78;

export function createCompanionLife(form: number, mood: number, thinking: boolean, seed: number): CompanionLife {
  'worklet';
  const shape = SHAPES[form];
  return {
    time: 0, seed,
    form, before: form, change: 1, hoopY: TOP, hoop: 0, from: shape.outline.slice(), points: shape.outline.slice(),
    faceX: shape.face.x, faceY: shape.face.y, faceScale: shape.face.scale, faceSpread: shape.face.spread,
    x: 0, y: 0, rotate: 0, scaleX: 1, scaleY: 1, breathX: 1, breathY: 1, float: 0, squash: 0, squashSpeed: 0, push: 0, pushSpeed: 0,
    halo: shape.halo && !thinking ? 1 : 0, haloY: 0, haloSpeed: 0, haloRotate: 0,
    yaw: 0, spin: 0, pitch: 0, gazeX: 0, gazeY: 0, lookX: 0, lookY: 0, nextLook: 1.4, dartX: 0, dartY: 0, nextDart: 0.6, headX: 0, headY: 0,
    dials: FACES[mood].slice(), blink: 0, blinkRight: 0, cover: 0, pupil: FACES[mood][DIAL.pupil], blinkAt: 1.6, blinkAgain: false, blinkDepth: 1,
    does: 0, since: 0, nextDoes: 1.2, last: 0, pokes: 0, pokedAt: -10,
    split: thinking ? 1 : 0, splitLeft: thinking ? 1 : 0, splitRight: thinking ? 1 : 0, voice: 0,
    burstAt: -10, burstSeed: 0, burstSize: 0,
  };
}

function random(life: CompanionLife): number {
  'worklet';
  life.seed = (life.seed * 16807) % 2147483647;
  return life.seed / 2147483647;
}

/** Part of the way there, whatever the frame rate. */
function toward(from: number, to: number, rate: number, dt: number): number {
  'worklet';
  return from + (to - from) * (1 - Math.exp(-rate * dt));
}

function smooth(t: number): number {
  'worklet';
  const p = t < 0 ? 0 : t > 1 ? 1 : t;
  return p * p * (3 - 2 * p);
}

/** Rises and falls again between two moments of a gesture. */
function swell(q: number, from: number, to: number): number {
  'worklet';
  if (q <= from || q >= to) return 0;
  const s = Math.sin((Math.PI * (q - from)) / (to - from));
  return s * s;
}

/** Goes up, holds, and comes back. */
function hold(q: number, up: number, down: number): number {
  'worklet';
  return smooth(q / up) * (1 - smooth((q - down) / (1 - down)));
}

/** The right eye is a hair behind the left. */
const BLINK_LAG = 0.014;

/** Lids drop fast, touch, and lift more slowly. */
function blinked(p: number): number {
  'worklet';
  if (p <= 0 || p >= 1) return 0;
  return p < 0.3 ? smooth(p / 0.3) : p < 0.4 ? 1 : 1 - smooth((p - 0.4) / 0.6);
}

export function react(life: CompanionLife, reaction: number, from: number): void {
  'worklet';
  // A press from a keyboard or a switch has no place on the screen.
  const fromX = Number.isFinite(from) ? from : 0;
  let next = reaction;
  if (reaction === DOES.giggle) {
    // Poked over and over, it gets dizzy.
    life.pokes = life.time - life.pokedAt < 1.1 ? life.pokes + 1 : 1;
    life.pokedAt = life.time;
    life.squashSpeed -= 3.4;
    life.pushSpeed -= fromX * 60;
    if (life.pokes >= 4) {
      next = DOES.dizzy;
      life.pokes = 0;
    } else if (life.does === DOES.dizzy) {
      return;
    }
  }
  life.does = next;
  life.since = 0;
}

function burst(life: CompanionLife, size: number): void {
  'worklet';
  life.burstAt = life.time;
  life.burstSeed = Math.floor(random(life) * 1000);
  life.burstSize = size;
}

export function stepCompanionLife(life: CompanionLife, wish: CompanionWish, dt: number): void {
  'worklet';
  life.time += dt;
  const t = life.time;

  // ── Shape ────────────────────────────────────────────────────────────────
  const wanted = wish.thinking ? 0 : wish.form;
  if (wanted !== life.form) {
    life.before = life.form;
    life.form = wanted;
    life.from = life.points.slice();
    // The halo it wore is the one that passes over it.
    life.hoop = life.halo;
    if (!wish.thinking) life.halo = 0;
    // Into three pearls it goes the quick way, with no ceremony.
    life.change = wish.thinking ? 0.55 : 0;
  }
  const shape = SHAPES[life.form];
  const changing = life.change < 1;
  if (changing) {
    life.change = Math.min(1, life.change + dt / CHANGE_SECONDS);
    const done = life.change === 1;
    life.hoopY = TOP + smooth(life.change) * (30 - TOP);
    for (let i = 0; i < OUTLINE_POINTS; i += 1) {
      const xi = i * 2;
      const [fx, fy, tx, ty] = [life.from[xi], life.from[xi + 1], shape.outline[xi], shape.outline[xi + 1]];
      // Whatever the halo has passed has already changed.
      const k = done ? 1 : smooth((life.hoopY - (fy + ty) / 2) / 15 + 0.5);
      const off = ((fy + ty) / 2 - life.hoopY) / 8;
      life.points[xi] = (fx + (tx - fx) * k) * (done ? 1 : 1 - 0.1 * Math.exp(-off * off));
      life.points[xi + 1] = fy + (ty - fy) * k;
    }
    if (done) {
      life.before = life.form;
      if (!wish.thinking) {
        burst(life, 1);
        life.squashSpeed += 1.6;
      }
    }
  }
  const faceRate = changing ? 9 : 16;
  life.faceX = toward(life.faceX, shape.face.x, faceRate, dt);
  life.faceY = toward(life.faceY, shape.face.y, faceRate, dt);
  life.faceScale = toward(life.faceScale, shape.face.scale, faceRate, dt);
  life.faceSpread = toward(life.faceSpread, shape.face.spread, faceRate, dt);

  // ── Three pearls ─────────────────────────────────────────────────────────
  const split = wish.thinking ? 1 : 0;
  life.split = toward(life.split, split, 9, dt);
  life.splitLeft = toward(life.splitLeft, split, wish.thinking ? 7.5 : 11, dt);
  life.splitRight = toward(life.splitRight, split, wish.thinking ? 6.2 : 10, dt);

  // ── What it is doing ─────────────────────────────────────────────────────
  life.since += dt;
  if (life.does !== 0 && life.since > TAKES[life.does]) {
    life.last = life.does;
    life.does = 0;
    life.nextDoes = t + (wish.energy > 0 ? 1 + random(life) * 1.8 : 2.4 + random(life) * 3.4);
  }
  if (life.does === 0 && t > life.nextDoes && wish.energy >= 0 && !wish.thinking && !wish.talking && !changing) {
    const list = wish.mood === 7 ? DROWSY : wish.mood === 5 || wish.mood === 8 || wish.mood === 10 ? CLOSE : wish.energy > 0 ? LIVELY : CALM;
    let pick = list[Math.floor(random(life) * list.length)];
    if (pick === life.last) pick = list[(list.indexOf(pick) + 1) % list.length];
    life.does = pick;
    life.since = 0;
  }

  const q = life.does === 0 ? 0 : life.since / TAKES[life.does];
  let [bx, by, sx, sy, tilt, spin, pitch, haloY, haloTurn, mood] = [0, 0, 0, 0, 0, 0, 0, 0, 0, wish.mood];
  let [lookX, lookY] = [0, 0];
  if (life.does === DOES.peek) {
    lookX = -1.1 * swell(q, 0, 0.5) + 1.1 * swell(q, 0.42, 1);
    bx = lookX * 1.3;
    tilt = lookX * 2.4;
  } else if (life.does === DOES.hop) {
    by = -6.4 * swell(q, 0.12, 0.5) - 2.6 * swell(q, 0.56, 0.82);
    sy = -0.07 * swell(q, 0, 0.2) + 0.04 * swell(q, 0.16, 0.44) - 0.06 * swell(q, 0.46, 0.62);
    sx = -sy;
  } else if (life.does === DOES.spin) {
    spin = Math.PI * 2 * smooth((q - 0.08) / 0.84);
    by = -7 * swell(q, 0.08, 0.92);
    sy = -0.06 * swell(q, 0, 0.2) - 0.05 * swell(q, 0.86, 1);
    haloTurn = 7 * Math.sin(spin);
  } else if (life.does === DOES.haloTip) {
    pitch = -0.34 * hold(q, 0.2, 0.7);
    haloTurn = 9 * swell(q, 0.2, 0.62) - 6 * swell(q, 0.5, 0.92);
    haloY = -1.6 * swell(q, 0.2, 0.62);
  } else if (life.does === DOES.sway) {
    const on = hold(q, 0.16, 0.84);
    tilt = 5 * on * Math.sin(q * Math.PI * 4);
    bx = 1.5 * on * Math.sin(q * Math.PI * 4);
    if (q > 0.14 && q < 0.86 && wish.mood < 4) mood = 2;
  } else if (life.does === DOES.stretch) {
    sy = 0.1 * hold(q, 0.3, 0.6) - 0.05 * swell(q, 0.66, 0.92);
    sx = -sy * 0.7;
    by = -1.6 * hold(q, 0.3, 0.6);
    if (q > 0.14 && q < 0.66) mood = 4;
  } else if (life.does === DOES.marvel) {
    pitch = -0.4 * hold(q, 0.16, 0.76);
    lookX = 0.4 * hold(q, 0.16, 0.76);
    if (q < 0.8) mood = 6;
  } else if (life.does === DOES.nod) {
    pitch = 0.36 * swell(q, 0, 0.46) + 0.24 * swell(q, 0.44, 0.88);
    by = 1.2 * swell(q, 0, 0.46) + 0.8 * swell(q, 0.44, 0.88);
  } else if (life.does === DOES.giggle) {
    tilt = 3.2 * Math.sin(q * Math.PI * 9) * (1 - q);
    if (q < 0.85) mood = 4;
  } else if (life.does === DOES.dizzy) {
    const on = hold(q, 0.12, 0.7);
    tilt = 9 * on * Math.sin(q * Math.PI * 6);
    bx = 2.6 * on * Math.cos(q * Math.PI * 6);
    haloTurn = 14 * on * Math.sin(q * Math.PI * 6 - 1);
    lookX = 0.9 * on * Math.cos(q * Math.PI * 10);
    pitch = 0.3 * on * Math.sin(q * Math.PI * 10);
    if (q < 0.8) mood = 6;
  } else if (life.does === DOES.greet) {
    by = -7.4 * swell(q, 0.08, 0.42) - 3 * swell(q, 0.46, 0.7);
    sy = -0.07 * swell(q, 0, 0.16) + 0.05 * swell(q, 0.1, 0.36) - 0.06 * swell(q, 0.38, 0.54);
    sx = -sy;
    tilt = 5 * swell(q, 0.1, 0.5) - 4 * swell(q, 0.45, 0.8);
    mood = q < 0.55 ? 3 : 4;
  } else if (life.does === DOES.cheer) {
    spin = Math.PI * 2 * smooth((q - 0.1) / 0.42);
    by = -12 * swell(q, 0.08, 0.54) - 4.4 * swell(q, 0.56, 0.84);
    sy = -0.1 * swell(q, 0, 0.16) + 0.06 * swell(q, 0.1, 0.4) - 0.09 * swell(q, 0.5, 0.64);
    sx = -sy;
    mood = 4;
    if (life.since - dt < TAKES[DOES.cheer] * 0.3 && life.since >= TAKES[DOES.cheer] * 0.3) burst(life, 1.5);
  } else if (life.does === DOES.bow) {
    const on = hold(q, 0.26, 0.7);
    pitch = 0.42 * on;
    by = 2 * on;
    sy = -0.03 * on;
    tilt = 0;
    haloY = 1.2 * on;
    if (q < 0.86) mood = 8;
  } else if (life.does === DOES.letGo) {
    lookX = 0.7 * Math.sin(q * Math.PI * 4) * (1 - q);
    by = 0.8 * swell(q, 0.4, 1);
    if (q > 0.5) mood = 5;
  } else if (life.does === DOES.hug) {
    const on = hold(q, 0.22, 0.72);
    sx = 0.09 * on;
    sy = -0.05 * on;
    tilt = 3 * on * Math.sin(q * Math.PI * 3);
    if (q < 0.86) mood = 4;
    if (life.since - dt < 0.4 && life.since >= 0.4) burst(life, 0.7);
  } else if (life.does === DOES.yawn) {
    sy = 0.07 * hold(q, 0.3, 0.6) - 0.05 * swell(q, 0.62, 0.95);
    sx = -sy * 0.6;
    if (q > 0.12 && q < 0.6) mood = 8;
    pitch = -0.2 * hold(q, 0.3, 0.6);
  } else if (life.does === DOES.wink) {
    tilt = 3.6 * hold(q, 0.25, 0.6);
    if (q > 0.08 && q < 0.72) mood = 9;
  } else if (life.does === DOES.muse) {
    // Its eyes go up and away, wander across, and come back to the reader.
    const on = hold(q, 0.16, 0.78);
    lookX = on * (0.75 - 1.3 * smooth((q - 0.38) / 0.24));
    lookY = -0.8 * on;
    tilt = lookX * 2;
    if (q < 0.76) mood = 1;
  }

  // ── Eyes ─────────────────────────────────────────────────────────────────
  const drowsy = wish.mood === 7;
  if (wish.gazeX !== null && wish.gazeY !== null) {
    life.lookX = wish.gazeX;
    life.lookY = wish.gazeY;
  } else if (t > life.nextLook) {
    // Mostly at the reader, with a glance away now and then.
    const away = random(life) < 0.42;
    const [oldX, oldY] = [life.lookX, life.lookY];
    life.lookX = away ? (random(life) - 0.5) * 1.5 : (random(life) - 0.5) * 0.18;
    life.lookY = away ? (random(life) - 0.6) * 0.9 : (random(life) - 0.5) * 0.14;
    life.nextLook = t + (away ? 0.5 + random(life) * 1.1 : 1.3 + random(life) * 2.6);
    if (Math.abs(life.lookX - oldX) + Math.abs(life.lookY - oldY) > 0.55 && life.blink === 0) life.blinkAt = t;
  }
  if (t > life.nextDart) {
    life.dartX = (random(life) - 0.5) * 0.16;
    life.dartY = (random(life) - 0.5) * 0.1;
    life.nextDart = t + 0.35 + random(life) * 1.1;
  }
  // Eyes jump to what they look at. The head follows, a moment behind.
  life.gazeX = toward(life.gazeX, Math.max(-1.2, Math.min(1.2, life.lookX + life.dartX + lookX)), 30, dt);
  life.gazeY = toward(life.gazeY, Math.max(-1.2, Math.min(1.2, life.lookY + life.dartY + lookY)), 30, dt);
  life.headX = toward(life.headX, life.lookX + lookX, 6.5, dt);
  life.headY = toward(life.headY, life.lookY + lookY, 6.5, dt);

  const face = FACES[mood];
  for (let i = 0; i < face.length; i += 1) life.dials[i] = toward(life.dials[i], face[i], 14, dt);
  // Its eyes close as the halo comes over them, and open on what it became.
  const passing = changing ? swell(life.hoopY, -20, 22) : 0;

  const blinkFor = drowsy ? 0.52 : 0.24;
  const into = t - life.blinkAt;
  if (into >= blinkFor + BLINK_LAG) {
    life.blinkAgain = !life.blinkAgain && random(life) < 0.18;
    life.blinkAt = t + (life.blinkAgain ? 0.09 : 2 + random(life) * (drowsy ? 2 : 3.8));
    life.blinkDepth = life.blinkAgain || random(life) > 0.16 ? 1 : 0.55;
  }
  // They open at their own pace, also when the halo turns back halfway.
  life.cover = Math.max(Math.min(1, passing * 1.4), toward(life.cover, 0, 18, dt));
  // Open means open: a glance only brings a blink when the lids are fully up.
  if (life.cover < 0.001) life.cover = 0;
  life.blink = Math.max(life.cover, blinked(into / blinkFor) * life.blinkDepth);
  life.blinkRight = Math.max(life.cover, blinked((into - BLINK_LAG) / blinkFor) * life.blinkDepth);
  // Pupils open for what it loves, and are never quite still.
  life.pupil = toward(life.pupil, life.dials[DIAL.pupil] + 0.06 * Math.sin(t * 1.7) + 0.04 * Math.sin(t * 4.3) + life.voice * 0.25, 5, dt);

  life.spin = spin;
  life.yaw = life.headX * 0.24 + spin;
  life.pitch = toward(life.pitch, life.headY * 0.2 + pitch, 18, dt);

  // ── Body ─────────────────────────────────────────────────────────────────
  // A touch leaves it wobbling for a moment.
  life.squashSpeed += (-250 * life.squash - 13 * life.squashSpeed) * dt;
  life.squash += life.squashSpeed * dt;
  life.pushSpeed += (-210 * life.push - 15 * life.pushSpeed) * dt;
  life.push += life.pushSpeed * dt;

  life.voice = toward(life.voice, wish.voice, 16, dt);
  const talk = wish.talking ? Math.sin(t * 7.1) * Math.sin(t * 2.3) : 0;
  const breath = Math.sin((t * Math.PI * 2) / (drowsy ? 6 : 4.4));
  const depth = drowsy ? 0.022 : 0.011;
  life.x = toward(life.x, bx, 24, dt);
  life.y = toward(life.y, by, 30, dt);
  life.rotate = toward(life.rotate, tilt + life.push * 0.7, 22, dt);
  life.scaleX = toward(life.scaleX, 1 + sx, 26, dt);
  life.scaleY = toward(life.scaleY, 1 + sy, 26, dt);
  const float = Math.sin(t * 1.13) * 0.55;

  // ── Halo ─────────────────────────────────────────────────────────────────
  // It follows the body a moment late, as something that floats would.
  const above = life.y + float;
  life.haloSpeed += (170 * (above + haloY - life.haloY) - 15 * life.haloSpeed) * dt;
  life.haloY += life.haloSpeed * dt;
  life.haloRotate = toward(life.haloRotate, haloTurn - life.rotate * 0.4 + life.voice * 2, 12, dt);
  life.halo = toward(life.halo, !changing && shape.halo && !wish.thinking ? 1 : 0, changing ? 30 : 7, dt);

  life.breathX = 1 - breath * depth * 0.5 + life.voice * 0.03 - life.squash * 0.7;
  life.breathY = 1 + breath * depth + life.voice * 0.03 + life.squash + talk * 0.012;
  life.float = float + talk * 0.4;
}

/** A pose to hold when nothing may move. */
export function stillCompanionLife(wish: CompanionWish): CompanionLife {
  'worklet';
  return createCompanionLife(wish.thinking ? 0 : wish.form, wish.mood, wish.thinking, 1);
}
