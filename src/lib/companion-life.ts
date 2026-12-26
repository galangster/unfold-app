/**
 * What makes the companion seem alive: one small simulation that runs on the
 * UI thread for the whole character.
 *
 * It breathes, looks about, blinks when it looks somewhere new, and now and
 * then does something of its own. It never repeats a loop. Everything it is
 * asked for (a feeling, a shape, a reaction) is something it moves toward from
 * where it is, so nothing it does ever snaps.
 *
 * No drawing here. `companion-shader.ts` draws the state this leaves behind.
 * Units are the pearl's radius, with y going up.
 */
import { COMPANION_FEELINGS, COMPANION_MOODS, HANDS, MOVES, SIGN, type CompanionMood, type Feeling } from './companion-feelings';
import { COMPANION_FORM_SHAPES, COMPANION_FORMS, type CompanionForm } from './companion-forms';
import { COMPANION_TONE_NAMES } from './companion-look';

export { COMPANION_MOODS, type CompanionMood };

export const COMPANION_REACTIONS = ['greet', 'poke', 'nod', 'cheer', 'bow', 'letGo', 'hug', 'spin', 'dizzy', 'peekaboo'] as const;
export type CompanionReaction = (typeof COMPANION_REACTIONS)[number];

const FEELINGS: readonly Feeling[] = COMPANION_MOODS.map((mood) => COMPANION_FEELINGS[mood]);
/** The hour each feeling's light turns toward, by its place among the tones. */
const TINTS = FEELINGS.map(({ tint }) => (tint ? COMPANION_TONE_NAMES.indexOf(tint) : -1));
const FACES = COMPANION_FORMS.map((form) => COMPANION_FORM_SHAPES[form].face);
const HALOED = COMPANION_FORMS.map((form) => (COMPANION_FORM_SHAPES[form].halo ? 1 : 0));

export const FORM = Object.fromEntries(COMPANION_FORMS.map((form, i) => [form, i])) as Record<CompanionForm, number>;
export const MOOD = Object.fromEntries(COMPANION_MOODS.map((mood, i) => [mood, i])) as Record<CompanionMood, number>;

/** Small things it does. Zero is nothing. */
export const DOES = {
  none: 0, glance: 1, hop: 2, spin: 3, tip: 4, sway: 5, stretch: 6, marvel: 7, nod: 8, giggle: 9, dizzy: 10, greet: 11, cheer: 12, bow: 13, letGo: 14, hug: 15, yawn: 16, wink: 17, muse: 18, peekaboo: 19,
} as const;
/** Seconds each takes. */
const TAKES = [0, 2.6, 1.3, 1.6, 1.8, 3.4, 2, 2.1, 1.1, 1, 2.3, 2.3, 2, 2.2, 1.8, 2.6, 2.6, 1.3, 2.8, 2.6];
export const REACTION: Record<CompanionReaction, number> = {
  greet: DOES.greet, poke: DOES.giggle, nod: DOES.nod, cheer: DOES.cheer, bow: DOES.bow, letGo: DOES.letGo, hug: DOES.hug, spin: DOES.spin, dizzy: DOES.dizzy, peekaboo: DOES.peekaboo,
};

const LIVELY: readonly number[] = [DOES.glance, DOES.hop, DOES.wink, DOES.tip, DOES.sway, DOES.marvel, DOES.spin, DOES.glance, DOES.stretch, DOES.peekaboo];
const CALM: readonly number[] = [DOES.glance, DOES.muse, DOES.sway, DOES.tip, DOES.glance, DOES.wink, DOES.hop, DOES.stretch, DOES.marvel];
const DROWSY: readonly number[] = [DOES.yawn, DOES.sway, DOES.sway];
const CLOSE: readonly number[] = [DOES.sway, DOES.nod, DOES.tip];
/** The feelings it may play in. In any other it stays with what it feels. */
const LIGHT_HEARTED = (['gentle', 'thoughtful', 'encouraging', 'welcome', 'joyful', 'playful', 'delighted', 'cheeky', 'curious', 'proud'] as const).map((mood) => MOOD[mood] as number);

/** What the companion is asked to be. Written from React, read each frame. */
export type CompanionWish = {
  form: number;
  mood: number;
  thinking: boolean;
  talking: boolean;
  /** 0 rests between the things it does, 1 hardly rests, -1 does nothing of its own. */
  energy: number;
  /** Where to look, -1 to 1 from left to right and from top to bottom, or null to look about. */
  gazeX: number | null;
  gazeY: number | null;
  /** How loud the reader is speaking, 0 to 1. */
  voice: number;
};

/** Two shapes with a finger between them, and how far it has gone. */
export type CompanionBetween = { from: number; to: number; k: number };

/** The eyes as they are drawn, for the two unlike each other. */
const EYE = { height: 0.212, shut: 0.022 } as const;
/** Three small pearls, while it finds its words: how large, how far apart. */
const PEARLS = { size: 0.27, apart: 0.79 } as const;
/** Where its hands wait when there is nothing to do with them. */
const HAND = { x: 0.76, y: -0.44 } as const;
/** x, y and size of each hand, by what a feeling does with them. */
const AWAY = [[-HAND.x, HAND.y, 0], [HAND.x, HAND.y, 0]] as const;
const HAND_PLACES: Record<number, readonly (readonly [x: number, y: number, size: number])[]> = {
  [HANDS.none]: AWAY,
  [HANDS.pray]: [[-0.12, -0.62, 0.18], [0.12, -0.62, 0.18]],
  [HANDS.chin]: [AWAY[0], [0.34, -0.72, 0.18]],
  [HANDS.peek]: [[-0.5, -0.58, 0.17], [0.5, -0.58, 0.17]],
};
const HALO_Y = 1.42;
/** From this height above the middle of its canvas it rises ever slower, by this much at most. */
const HALO_HIGH = 1.85;
const HALO_SLOWS = 0.3;
const HALO_WIDTH = 0.66;
/** Seconds one shape takes to become another. */
export const CHANGE_SECONDS = 1.15;

export type CompanionLife = {
  time: number;
  seed: number;
  // Shape. `change` goes from 0 to 1 between `from` and `form`.
  form: number;
  from: number;
  change: number;
  changeSpeed: number;
  /** It was asked to go back, or on to another, before it got there. */
  turnsBack: boolean;
  /** A pearl it only is because it thinks has no halo. How much of the pearl's halo there is. */
  isThought: boolean;
  pearlHalo: number;
  next: number;
  /** How much of the flame's flicker it has. */
  flicker: number;
  sway: number;
  face: number[];
  // Body
  x: number;
  y: number;
  goesX: number;
  goesY: number;
  turn: number;
  scaleX: number;
  scaleY: number;
  stretchX: number;
  stretchY: number;
  squash: number;
  squashSpeed: number;
  push: number;
  pushSpeed: number;
  yaw: number;
  pitch: number;
  bowed: number;
  // Halo
  halo: number;
  haloY: number;
  haloLift: number;
  haloSpeed: number;
  haloTurn: number;
  haloWidth: number;
  // Eyes: height, bend, lid, tilt
  left: number[];
  right: number[];
  drawnLeft: number[];
  drawnRight: number[];
  eyeWidth: number;
  lowerLid: number;
  /** What stands in the eyes, and how much of it is there. */
  sign: number;
  signed: number;
  tears: number;
  glint: number;
  blush: number;
  lookX: number;
  lookY: number;
  nextLook: number;
  /** The eyes jump to what they look at. The head comes after. */
  gazeX: number;
  gazeY: number;
  headX: number;
  headY: number;
  blink: number;
  blinkAt: number;
  // The feeling it is in
  mood: number;
  moodAt: number;
  feltPitch: number;
  feltTurn: number;
  feltX: number;
  feltY: number;
  feltStretchX: number;
  feltStretchY: number;
  haloFelt: number[];
  feltFlare: number;
  tint: number;
  tintBy: number;
  // Light
  glow: number;
  rings: number;
  flare: number;
  /** x, y and size of each hand. */
  handLeft: number[];
  handRight: number[];
  /** 1 while its hands are before its body, 0 while they are pearls that come and go behind it. */
  inFront: number;
  /** 1 while it is three small pearls, and how large it is then. */
  split: number;
  size: number;
  voice: number;
  burstAt: number;
  burst: number;
  burstSeed: number;
  burstSize: number;
  // Doing
  does: number;
  since: number;
  nextDoes: number;
  last: number;
  pokes: number;
  pokedAt: number;
};

/** Slow at both ends, with no corner in its speed. */
function ease(t: number): number {
  'worklet';
  const p = t < 0 ? 0 : t > 1 ? 1 : t;
  return p * p * p * (p * (p * 6 - 15) + 10);
}

/** Part of the way there, whatever the frame rate. */
function toward(from: number, to: number, rate: number, dt: number): number {
  'worklet';
  return from + (to - from) * (1 - Math.exp(-rate * dt));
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
  return ease(q / up) * (1 - ease((q - down) / (1 - down)));
}

function random(life: CompanionLife): number {
  'worklet';
  life.seed = (life.seed * 16807) % 2147483647;
  return life.seed / 2147483647;
}

function burst(life: CompanionLife, size: number): void {
  'worklet';
  life.burstAt = life.time;
  life.burstSeed = 1 + Math.floor(random(life) * 50);
  life.burstSize = size;
}

export function createCompanionLife(form: number, mood: number, thinking: boolean, seed: number): CompanionLife {
  'worklet';
  const shape = thinking ? 0 : form;
  const feels = FEELINGS[mood];
  const lookX = feels.look ? feels.look[0] : 0;
  const lookY = feels.look ? feels.look[1] : 0;
  return {
    time: 0, seed,
    form: shape, from: shape, change: 1, changeSpeed: 0, turnsBack: false, isThought: thinking, pearlHalo: thinking && form !== FORM.pearl ? 0 : 1, next: -1, flicker: shape === 1 ? 1 : 0, sway: 0, face: FACES[shape].slice(),
    x: 0, y: 0, goesX: feels.lift[0], goesY: feels.lift[1], turn: feels.turn, scaleX: 1, scaleY: 1, stretchX: feels.stretch[0], stretchY: feels.stretch[1],
    squash: 0, squashSpeed: 0, push: 0, pushSpeed: 0, yaw: 0, pitch: 0, bowed: 0,
    halo: 0, haloY: HALO_Y, haloLift: feels.lift[1] + feels.halo[0], haloSpeed: 0, haloTurn: feels.halo[1] - feels.turn * 0.6, haloWidth: HALO_WIDTH,
    left: feels.left.slice(), right: feels.right.slice(), drawnLeft: [0, 0, 0, 0], drawnRight: [0, 0, 0, 0],
    eyeWidth: feels.eyeWidth, lowerLid: feels.lowerLid, sign: feels.sign, signed: feels.sign ? 1 : 0, tears: feels.tears, glint: feels.glint, blush: feels.blush,
    lookX, lookY, nextLook: 1, gazeX: lookX, gazeY: lookY, headX: lookX, headY: lookY, blink: 0, blinkAt: 1.6,
    mood, moodAt: 0, feltPitch: feels.pitch, feltTurn: feels.turn, feltX: feels.lift[0], feltY: feels.lift[1], feltStretchX: feels.stretch[0], feltStretchY: feels.stretch[1],
    haloFelt: feels.halo.slice(), feltFlare: feels.flare, tint: Math.max(0, TINTS[mood]), tintBy: feels.tintBy,
    glow: 1, rings: 1, flare: 0, handLeft: thinking ? [-PEARLS.apart, 0, PEARLS.size] : HAND_PLACES[feels.hands][0].slice(), handRight: thinking ? [PEARLS.apart, 0, PEARLS.size] : HAND_PLACES[feels.hands][1].slice(), inFront: thinking ? 0 : 1, split: thinking ? 1 : 0, size: 1, voice: 0,
    burstAt: -9, burst: -1, burstSeed: 1, burstSize: 1,
    does: 0, since: 0, nextDoes: 2, last: 0, pokes: 0, pokedAt: -9,
  };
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
    life.squashSpeed -= 3;
    life.pushSpeed -= fromX * 2.6;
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

/** Another shape. It can be asked at any moment: on its way it turns back, or finishes softly and goes on. */
function changeShape(life: CompanionLife, wanted: number, hurry: number, dt: number): void {
  'worklet';
  if (life.change >= 1) {
    if (wanted === life.form) return;
    life.from = life.form;
    life.form = wanted;
    life.change = 0;
    life.changeSpeed = 0;
    life.turnsBack = false;
    life.next = -1;
    life.squashSpeed -= 0.45;
  } else if (wanted === life.form || wanted === life.from) {
    life.turnsBack = wanted === life.from;
    life.next = -1;
  } else {
    life.next = wanted;
    // A pearl it only is because it thinks is no place to go through, if where it came from is nearer.
    if (life.isThought && life.form === FORM.pearl && life.change < 0.5) life.turnsBack = true;
  }
  const pace = (life.next >= 0 ? 1.7 : 1) * hurry * (life.turnsBack ? -1 : 1);
  life.changeSpeed = toward(life.changeSpeed, pace, 16, dt);
  life.change += (life.changeSpeed * dt) / CHANGE_SECONDS;
  // It may still have speed the other way when it turns, but it doesn't arrive there.
  life.change = life.turnsBack ? Math.min(life.change, 0.9999) : Math.max(life.change, 0);
  if (life.turnsBack ? life.change > 0 : life.change < 1) return;
  const became = life.turnsBack ? life.from : life.form;
  life.form = became;
  life.from = became;
  life.change = 1;
  if (life.next >= 0 && life.next !== became) {
    life.form = life.next;
    life.change = 0;
    life.changeSpeed = 0;
    life.turnsBack = false;
  }
  life.next = -1;
}

/** Held between two shapes, it follows the finger. Let go, it goes on from there at the speed it had. */
function holdBetween(life: CompanionLife, held: CompanionBetween, dt: number): void {
  'worklet';
  const k = Math.max(0, Math.min(1, held.k));
  if (life.from === held.to && life.form === held.from) {
    // The same two, the other way round.
    life.change = 1 - life.change;
    life.changeSpeed = -life.changeSpeed;
  } else if (life.from !== held.from || life.form !== held.to) {
    life.change = k;
    life.changeSpeed = 0;
  }
  life.from = held.from;
  life.form = held.to;
  life.next = -1;
  life.turnsBack = false;
  const was = life.change;
  // Just short of there, so letting go still finishes it.
  life.change = Math.min(0.9999, toward(was, k, 28, dt));
  life.changeSpeed = toward(life.changeSpeed, ((life.change - was) / dt) * CHANGE_SECONDS, 20, dt);
}

/** Moves the four numbers of an eye toward what a feeling asks. */
function openEye(eye: number[], to: readonly number[], dt: number): void {
  'worklet';
  for (let i = 0; i < 4; i += 1) eye[i] = toward(eye[i], to[i], 13, dt);
}

/** An eye as it is drawn: shut it is one line, and lids close over it as it blinks. */
function drawEye(out: number[], eye: readonly number[], shut: number): void {
  'worklet';
  const open = eye[0] > 0.35 ? 1 : 0;
  const height = open ? eye[0] * EYE.height : (eye[0] / 0.1) * EYE.shut + Math.max(0, eye[0] - 0.1) * EYE.height;
  out[0] = height * (1 - shut) + (open ? EYE.shut : height) * shut;
  out[1] = eye[1] * (1 - shut * open) - 0.05 * shut * open;
  out[2] = Math.min(0.8, eye[2]) * (1 - shut);
  out[3] = eye[3] * (1 - shut);
}

function moveHand(hand: number[], x: number, y: number, size: number, side: number, dt: number): void {
  'worklet';
  // It comes out where it waits, not where it was last needed.
  if (size > 0 && hand[2] < 0.02) {
    hand[0] = side * HAND.x;
    hand[1] = HAND.y;
  }
  hand[0] = toward(hand[0], size > 0 ? x : side * HAND.x, 13, dt);
  hand[1] = toward(hand[1], size > 0 ? y : HAND.y, 13, dt);
  hand[2] = toward(hand[2], size, size > 0 ? 13 : 10, dt);
}

/** A hand that was out is drawn in and turns into the pearl. The farther apart they are, the closer it keeps to its place. */
function becomePearl(hand: number[], x: number, y: number, size: number, split: number, dt: number): void {
  'worklet';
  const rate = hand[2] < 0.02 ? 1000 : 8 + 120 * split * split;
  hand[0] = toward(hand[0], x, rate, dt);
  hand[1] = toward(hand[1], y, rate, dt);
  hand[2] = toward(hand[2], size, rate, dt);
}

/** True while it only breathes, so it can be drawn less often. */
export function isCompanionResting(life: CompanionLife, wish: CompanionWish): boolean {
  'worklet';
  return life.does === 0 && life.change >= 1 && life.time - life.moodAt > 1.2 && FEELINGS[life.mood].move === MOVES.none
    && !wish.thinking && !wish.talking && life.split < 0.01 && wish.voice < 0.02 && life.voice < 0.02 && life.blink === 0
    && Math.abs(life.lookX - life.headX) + Math.abs(life.lookY - life.headY) < 0.05 && Math.abs(life.squashSpeed) + Math.abs(life.pushSpeed) < 0.05;
}

export function stepCompanionLife(life: CompanionLife, wish: CompanionWish, dt: number, held: CompanionBetween | null): void {
  'worklet';
  life.time += dt;
  const t = life.time;
  if (wish.mood !== life.mood) {
    life.mood = wish.mood;
    life.moodAt = t;
    // It blinks into a new feeling.
    life.blinkAt = t;
    life.squashSpeed -= 0.5;
  }

  if (held !== null && !wish.thinking && held.from !== held.to) holdBetween(life, held, dt);
  // Out of its thoughts it changes faster while the pearls still close, and ends at its usual pace.
  else changeShape(life, wish.thinking ? 0 : wish.form, wish.thinking ? 1 : 1 + 4 * life.split, dt);
  if (wish.thinking) life.isThought = true;
  else if (life.change >= 1 && life.form === wish.form) life.isThought = false;
  life.pearlHalo = toward(life.pearlHalo, life.isThought && wish.form !== FORM.pearl ? 0 : 1, life.split > 0 ? 40 : 14, dt);
  const isChanging = life.change < 1;
  const passed = ease(life.change);
  for (let i = 0; i < 4; i += 1) life.face[i] = FACES[life.from][i] + (FACES[life.form][i] - FACES[life.from][i]) * passed;

  // ── What it is doing ─────────────────────────────────────────────────────
  life.since += dt;
  if (life.does !== 0 && life.since > TAKES[life.does]) {
    life.last = life.does;
    life.does = 0;
    life.nextDoes = t + (wish.energy > 0 ? 1.4 + random(life) * 2.2 : 3.4 + random(life) * 4.6);
  }
  if (life.does === 0 && t > life.nextDoes && wish.energy >= 0 && !wish.thinking && !wish.talking && !isChanging) {
    const list = wish.mood === MOOD.sleepy ? DROWSY : LIGHT_HEARTED.indexOf(wish.mood) < 0 ? CLOSE : wish.energy > 0 ? LIVELY : CALM;
    let pick = list[Math.floor(random(life) * list.length)];
    if (pick === life.last) pick = list[(list.indexOf(pick) + 1) % list.length];
    life.does = pick;
    life.since = 0;
  }

  const does = life.does;
  const a = life.since;
  const q = does === 0 ? 0 : a / TAKES[does];
  let mood = wish.mood;
  let bx = 0;
  let by = 0;
  let sx = 0;
  let sy = 0;
  let tilt = 0;
  let spin = 0;
  let pitch = 0;
  let flare = 0;
  let lookX = 0;
  let lookY = 0;
  let haloLift = 0;
  let haloTip = 0;
  // Where each hand goes, and how large it is there.
  let leftX = 0;
  let leftY = 0;
  let leftSize = 0;
  let rightX = 0;
  let rightY = 0;
  let rightSize = 0;

  if (does === DOES.glance) {
    lookX = -0.8 * swell(q, 0, 0.5) + 0.8 * swell(q, 0.42, 1);
    tilt = -lookX * 0.05;
  } else if (does === DOES.hop) {
    by = 0.28 * swell(q, 0.12, 0.64);
    sy = -0.08 * swell(q, 0, 0.22) + 0.045 * swell(q, 0.15, 0.5) - 0.07 * swell(q, 0.6, 0.86);
    sx = -sy;
  } else if (does === DOES.spin) {
    spin = Math.PI * 2 * ease((q - 0.05) / 0.85);
    by = 0.2 * swell(q, 0.05, 0.95);
  } else if (does === DOES.tip) {
    lookY = 0.7 * hold(q, 0.2, 0.7);
    haloTip = 0.2 * swell(q, 0.15, 0.6) - 0.14 * swell(q, 0.5, 0.95);
    haloLift = 0.08 * swell(q, 0.15, 0.7);
  } else if (does === DOES.sway) {
    const on = hold(q, 0.16, 0.84);
    tilt = 0.09 * on * Math.sin(q * Math.PI * 4);
    bx = 0.06 * on * Math.sin(q * Math.PI * 4);
  } else if (does === DOES.stretch) {
    sy = 0.09 * hold(q, 0.3, 0.6) - 0.04 * swell(q, 0.66, 0.95);
    sx = -sy * 0.7;
    if (q > 0.14 && q < 0.66) mood = MOOD.peaceful;
  } else if (does === DOES.marvel) {
    if (q < 0.8) mood = MOOD.wonder;
  } else if (does === DOES.nod) {
    pitch = -0.24 * swell(q, 0, 0.46) - 0.16 * swell(q, 0.44, 0.9);
  } else if (does === DOES.giggle) {
    tilt = 0.05 * Math.sin(a * 24) * (1 - q);
    if (q < 0.88) mood = MOOD.laughing;
  } else if (does === DOES.dizzy) {
    bx = 0.08 * hold(q, 0.1, 0.7) * Math.cos(a * 8);
    if (q < 0.9) mood = MOOD.dizzy;
  } else if (does === DOES.greet) {
    rightX = 1.13 + 0.1 * Math.sin(a * 11);
    rightY = 0.42 + 0.05 * Math.cos(a * 11);
    rightSize = 0.2 * hold(q, 0.16, 0.82);
    tilt = -0.07 * hold(q, 0.2, 0.8);
    by = 0.16 * swell(q, 0, 0.36);
    sy = -0.06 * swell(q, 0, 0.16);
    sx = -sy;
    if (q > 0.15 && q < 0.9) mood = MOOD.joyful;
  } else if (does === DOES.cheer) {
    by = 0.42 * swell(q, 0.08, 0.5) + 0.15 * swell(q, 0.52, 0.8);
    spin = Math.PI * 2 * ease((q - 0.08) / 0.42);
    sy = -0.1 * swell(q, 0, 0.16) + 0.05 * swell(q, 0.1, 0.4) - 0.09 * swell(q, 0.46, 0.62);
    sx = -sy;
    leftX = -1.08;
    rightX = 1.08;
    leftY = 0.62 + 0.08 * Math.sin(a * 9);
    rightY = 0.62 + 0.08 * Math.sin(a * 9 + 1);
    leftSize = 0.19 * hold(q, 0.2, 0.8);
    rightSize = leftSize;
    flare = swell(q, 0.2, 0.8);
    if (q < 0.94) mood = MOOD.joyful;
    const opens = TAKES[DOES.cheer] * 0.28;
    if (a - dt < opens && a >= opens) burst(life, 1.4);
  } else if (does === DOES.bow) {
    const on = hold(q, 0.28, 0.7);
    pitch = -0.3 * on;
    by = -0.06 * on;
    if (q < 0.86) mood = MOOD.praying;
  } else if (does === DOES.letGo) {
    // Its eyes follow something light on its way up.
    lookX = 0.35 * Math.sin(q * Math.PI * 2) * (1 - q);
    lookY = 0.9 * hold(q, 0.35, 0.72);
    if (q < 0.9) mood = MOOD.tender;
  } else if (does === DOES.hug) {
    const on = hold(q, 0.25, 0.75);
    leftX = -0.5;
    rightX = 0.5;
    leftY = -0.62;
    rightY = -0.62;
    leftSize = 0.23 * on;
    rightSize = leftSize;
    sx = 0.05 * on;
    sy = -0.04 * on;
    tilt = 0.05 * on * Math.sin(a * 3.2);
    flare = 0.5 * on;
    if (q < 0.88) mood = MOOD.joyful;
  } else if (does === DOES.yawn) {
    sy = 0.07 * hold(q, 0.3, 0.6) - 0.05 * swell(q, 0.62, 0.95);
    sx = -sy * 0.6;
    pitch = 0.14 * hold(q, 0.3, 0.6);
  } else if (does === DOES.wink) {
    if (q > 0.08 && q < 0.72) mood = MOOD.playful;
  } else if (does === DOES.muse) {
    // Its eyes go up and away, wander across, and come back to the reader.
    const on = hold(q, 0.16, 0.78);
    lookX = on * (0.6 - 1.1 * ease((q - 0.38) / 0.24));
    lookY = 0.6 * on;
    tilt = -lookX * 0.05;
  } else if (does === DOES.peekaboo) {
    const on = ease(q / 0.18) * (1 - ease((q - 0.55) / 0.16));
    const apart = 0.345 * (1 + 0.9 * (1 - on));
    leftX = -apart;
    rightX = apart;
    leftY = -0.14 - 0.5 * (1 - on);
    rightY = leftY;
    leftSize = 0.24 * Math.min(1, on * 1.6);
    rightSize = leftSize;
    by = 0.18 * swell(q, 0.56, 0.9);
    if (q > 0.55) mood = MOOD.delighted;
  }

  // ── What it feels ────────────────────────────────────────────────────────
  const feels = FEELINGS[mood];
  if (feels.move === MOVES.bounce) {
    by += 0.07 * Math.abs(Math.sin(t * 4.6));
    sy += 0.02 * Math.cos(t * 9.2);
  } else if (feels.move === MOVES.laugh) {
    by += 0.035 * Math.abs(Math.sin(t * 10));
    tilt += 0.05 * Math.sin(t * 2.1);
    sy += 0.025 * Math.sin(t * 20);
  } else if (feels.move === MOVES.tremble) {
    bx += 0.007 * Math.sin(t * 37);
  } else if (feels.move === MOVES.float) {
    by += 0.05 * Math.sin(t * 1.1);
  } else if (feels.move === MOVES.doze) {
    const z = (t % 4.2) / 4.2;
    pitch -= 0.16 * ease(z / 0.72) * (1 - ease((z - 0.76) / 0.1));
  } else if (feels.move === MOVES.fidget) {
    lookX += 0.35 * Math.sin(t * 1.9) * Math.sin(t * 0.7);
    bx += 0.012 * Math.sin(t * 6);
  } else if (feels.move === MOVES.sob) {
    const sob = Math.max(0, Math.sin(t * 5.2));
    sy -= 0.03 * sob * sob * sob;
    by -= 0.02 * sob * sob * sob;
  } else if (feels.move === MOVES.wobble) {
    tilt += 0.16 * Math.sin(t * 4.4);
    bx += 0.06 * Math.cos(t * 4.4);
  }
  if (leftSize === 0 && rightSize === 0) {
    const places = HAND_PLACES[feels.hands];
    // Folded hands bow with it.
    const down = feels.hands === HANDS.pray ? pitch * 0.55 : 0;
    leftX = places[0][0];
    leftY = places[0][1] + down;
    leftSize = places[0][2];
    rightX = places[1][0];
    rightY = places[1][1] + down;
    rightSize = places[1][2];
  }
  if (isChanging) {
    const on = Math.sin(Math.PI * Math.max(0, Math.min(1, life.change)));
    flare = Math.max(flare, on * 0.6);
    by += 0.05 * on;
    sy += 0.035 * on;
    sx -= 0.02 * on;
  }

  openEye(life.left, feels.left, dt);
  openEye(life.right, feels.right, dt);
  for (let i = 0; i < 4; i += 1) life.haloFelt[i] = toward(life.haloFelt[i], feels.halo[i], 5, dt);
  life.eyeWidth = toward(life.eyeWidth, feels.eyeWidth, 12, dt);
  life.lowerLid = toward(life.lowerLid, feels.lowerLid, 11, dt);
  life.blush = toward(life.blush, feels.blush, 6, dt);
  life.glint = toward(life.glint, feels.glint, 8, dt);
  life.tears = toward(life.tears, feels.tears, 2.6, dt);
  life.feltPitch = toward(life.feltPitch, feels.pitch, 6, dt);
  life.feltTurn = toward(life.feltTurn, feels.turn, 6, dt);
  life.feltStretchX = toward(life.feltStretchX, feels.stretch[0], 8, dt);
  life.feltStretchY = toward(life.feltStretchY, feels.stretch[1], 8, dt);
  life.feltX = toward(life.feltX, feels.lift[0], 7, dt);
  life.feltY = toward(life.feltY, feels.lift[1], 7, dt);
  life.feltFlare = toward(life.feltFlare, feels.flare, 4, dt);
  // A sign, or a color, fades away before another takes its place.
  if (feels.sign !== SIGN.none && (life.sign === feels.sign || life.signed < 0.04)) {
    life.sign = feels.sign;
    life.signed = toward(life.signed, 1, 15, dt);
  } else {
    life.signed = toward(life.signed, 0, 15, dt);
    if (life.signed < 0.004) life.signed = 0;
  }
  const tint = TINTS[mood];
  if (tint >= 0 && (life.tint === tint || life.tintBy < 0.03)) {
    life.tint = tint;
    life.tintBy = toward(life.tintBy, feels.tintBy, 3.4, dt);
  } else {
    life.tintBy = toward(life.tintBy, 0, 5, dt);
  }

  // ── Eyes ─────────────────────────────────────────────────────────────────
  if (wish.gazeX !== null && wish.gazeY !== null) {
    life.lookX = wish.gazeX;
    life.lookY = -wish.gazeY;
  } else if (feels.look) {
    life.lookX = feels.look[0];
    life.lookY = feels.look[1];
  } else if (t > life.nextLook) {
    // Mostly at the reader, with a glance away now and then.
    const isAway = wish.energy >= 0 && random(life) < 0.4;
    const wasX = life.lookX;
    const wasY = life.lookY;
    life.lookX = (random(life) - 0.5) * (isAway ? 1.3 : 0.14);
    life.lookY = isAway ? (random(life) - 0.4) * 0.8 : (random(life) - 0.5) * 0.1;
    life.nextLook = t + (isAway ? 0.6 + random(life) * 1.1 : 1.4 + random(life) * 2.4);
    if (Math.abs(wasX - life.lookX) + Math.abs(wasY - life.lookY) > 0.55) life.blinkAt = t;
  }
  life.gazeX = toward(life.gazeX, life.lookX + lookX, 16, dt);
  life.gazeY = toward(life.gazeY, life.lookY + lookY, 16, dt);
  life.headX = toward(life.headX, life.lookX + lookX, 6.5, dt);
  life.headY = toward(life.headY, life.lookY + lookY, 6.5, dt);

  const isDrowsy = mood === MOOD.sleepy;
  const into = (t - life.blinkAt) / (isDrowsy ? 0.5 : 0.3);
  if (into > 1) life.blinkAt = t + (random(life) < 0.18 ? 0.1 : 1.9 + random(life) * 3.4);
  life.blink = into <= 0 || into >= 1 ? 0 : into < 0.35 ? ease(into / 0.35) : into < 0.45 ? 1 : 1 - ease((into - 0.45) / 0.55);
  const shut = life.blink * (1 - life.signed);
  drawEye(life.drawnLeft, life.left, shut);
  drawEye(life.drawnRight, life.right, shut);

  // ── Body ─────────────────────────────────────────────────────────────────
  // A touch leaves it wobbling for a moment.
  life.squashSpeed += (-150 * life.squash - 9.5 * life.squashSpeed) * dt;
  life.squash += life.squashSpeed * dt;
  life.pushSpeed += (-120 * life.push - 11 * life.pushSpeed) * dt;
  life.push += life.pushSpeed * dt;

  life.voice = toward(life.voice, wish.voice, 14, dt);
  const talk = wish.talking ? Math.sin(t * 7.1) * Math.sin(t * 2.3) : 0;
  const breath = Math.sin(t * (isDrowsy || mood === MOOD.peaceful ? 0.95 : 1.42));
  const depth = isDrowsy ? 0.022 : 0.011;
  life.goesX = toward(life.goesX, bx + life.feltX, 18, dt);
  life.goesY = toward(life.goesY, by + life.feltY, 24, dt);
  life.x = life.goesX + life.push * 0.4;
  life.y = life.goesY + 0.028 * Math.sin(t * 1.07) + talk * 0.014;
  life.turn = toward(life.turn, tilt + life.feltTurn + life.push * 0.12, 16, dt);
  life.stretchX = toward(life.stretchX, sx + life.feltStretchX, 18, dt);
  life.stretchY = toward(life.stretchY, sy + life.feltStretchY, 18, dt);
  life.bowed = toward(life.bowed, pitch, 14, dt);
  life.yaw = life.headX * 0.34 + spin;
  life.pitch = life.headY * 0.26 + life.feltPitch + life.bowed;
  life.flicker = toward(life.flicker, life.form === FORM.flame && !isChanging ? 1 : 0, 3, dt);
  life.sway = life.flicker < 0.002 ? 0 : life.flicker * (0.55 * Math.sin(t * 2.6) + 0.25 * Math.sin(t * 5.3));

  // ── Three pearls ─────────────────────────────────────────────────────────
  // It draws in until it is one of three, and the other two come out of it.
  life.split = toward(life.split, wish.thinking ? 1 : 0, wish.thinking ? 6 : 8, dt);
  if (life.split < 0.001) life.split = 0;
  const apart = ease(life.split);
  const size = 1 - (1 - PEARLS.size) * apart;
  life.size = size;
  life.scaleX = (1 + life.stretchX - breath * depth * 0.5 - life.squash * 0.6 + life.voice * 0.03) * size;
  life.scaleY = (1 + life.stretchY + breath * depth + life.squash + life.voice * 0.03 + talk * 0.012) * size;
  if (apart > 0.02) {
    const bob = 0.13 * apart;
    life.y += bob * Math.sin(t * 4.2);
    const out = PEARLS.apart * ease((life.split - 0.25) / 0.75);
    // Hands that are out go behind it softly.
    life.inFront = Math.max(life.handLeft[2], life.handRight[2]) < 0.02 ? 0 : toward(life.inFront, 0, 14, dt);
    const comes = PEARLS.size * ease(life.split * 1.6);
    becomePearl(life.handLeft, -out, bob * Math.sin(t * 4.2 + 0.95), comes, life.split, dt);
    becomePearl(life.handRight, out, bob * Math.sin(t * 4.2 - 0.95), comes, life.split, dt);
  } else {
    if (life.inFront < 0.02) {
      // The pearls stay behind it. Hands come out anew, from where they wait.
      life.handLeft[2] = 0;
      life.handRight[2] = 0;
      life.inFront = 1;
    }
    life.inFront = toward(life.inFront, 1, 14, dt);
    moveHand(life.handLeft, leftX, leftY, leftSize, -1, dt);
    moveHand(life.handRight, rightX, rightY, rightSize, 1, dt);
  }

  // ── Halo ─────────────────────────────────────────────────────────────────
  // It says it too: it lifts, droops, or tips over one side, a moment late, as something that floats would.
  life.haloSpeed += (90 * (life.y + life.haloFelt[0] + haloLift - life.haloLift) - 11 * life.haloSpeed) * dt;
  life.haloLift += life.haloSpeed * dt;
  life.haloY = HALO_Y + life.haloLift + (life.scaleY / size - 1) * 1.1 + 0.012 * Math.sin(t * 1.6);
  life.haloTurn = toward(life.haloTurn, life.haloFelt[1] + haloTip - life.turn * 0.6 + 0.03 * Math.sin(t * 0.9) - life.headX * 0.05, 8, dt);
  life.haloWidth = HALO_WIDTH * life.haloFelt[2];
  // On a hop it nears the edge of the canvas, which would cut it, so it slows down before that.
  const high = life.y + life.haloY - HALO_HIGH;
  if (high > 0) life.haloY = HALO_HIGH + HALO_SLOWS * (1 - Math.exp(-high / HALO_SLOWS)) - life.y;
  // Between two shapes that both have one, it stays on.
  const fromHas = HALOED[life.from] * (life.from === FORM.pearl ? life.pearlHalo : 1);
  const formHas = HALOED[life.form] * (life.form === FORM.pearl ? life.pearlHalo : 1);
  const leaves = fromHas * (1 - ease(life.change / 0.42));
  const comes = formHas * ease((life.change - 0.58) / 0.42);
  life.halo = life.haloFelt[3] * (1 - ease(life.split * 1.8)) * (HALOED[life.from] && HALOED[life.form] ? fromHas + (formHas - fromHas) * passed : isChanging ? Math.max(leaves, comes) : formHas);

  // ── Light ────────────────────────────────────────────────────────────────
  life.flare = toward(life.flare, Math.max(flare, life.voice * 0.7), 9, dt);
  const since = (t - life.burstAt) / 1.25;
  life.burst = since < 1 ? since : -1;
  life.glow = (1 + 0.35 * life.flare + 0.3 * life.feltFlare) * (0.7 + 0.3 * life.haloFelt[3]) * (1 - 0.45 * apart);
  life.rings = (0.6 + 0.4 * life.haloFelt[3]) * (1 - apart);
}

/** A pose to hold when nothing may move. */
export function stillCompanionLife(wish: CompanionWish): CompanionLife {
  'worklet';
  const life = createCompanionLife(wish.form, wish.mood, wish.thinking, 1);
  if (wish.gazeX !== null && wish.gazeY !== null) {
    life.lookX = wish.gazeX;
    life.lookY = -wish.gazeY;
    life.gazeX = life.lookX;
    life.gazeY = life.lookY;
    life.headX = life.lookX;
    life.headY = life.lookY;
  }
  stepCompanionLife(life, wish, 0.001, null);
  return life;
}
