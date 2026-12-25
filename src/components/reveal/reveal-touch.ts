import { Dayspring } from '@/constants/light';
import type { Reveal } from '@/lib/reveal-variant';

/**
 * What a thumb does to each way of opening a day, and what the light does about
 * it. Every function here is a worklet over one plain state, stepped at a fixed
 * rate, so a touch is answered in the frame it comes in and a test can play a
 * whole gesture. Lengths are in points, times in seconds.
 */

/** Left, top, right, foot. */
export type Box = readonly [number, number, number, number];

/** One piece of the title, lying beside the path until the lamp comes by. */
export interface LyingPiece {
  box: Box;
  /** How far up the path it lies: 0 to 1. */
  along: number;
  /** How far that is from where it is set. */
  off: readonly [number, number];
}

/** The page the scene stands on. */
export interface RevealPlace {
  width: number;
  height: number;
  /** The middle of the scene, which is not the middle of the window on a closed iPhone Duo. */
  middle: number;
  /** What the title may be read between. */
  left: number;
  right: number;
  pieces: readonly LyingPiece[];
}

/** What the hand feels. */
export type Felt = 'tick' | 'soft' | 'knock' | 'firm' | 'bloom';
/** What the ear hears. `share` goes with the light: 0 to 1. `held` is whether a hand is holding something with weight, which it feels. */
export type Heard = 'touch' | 'drop' | 'back' | 'knock' | 'step' | 'open';
export type RevealAnswer =
  | { felt: Felt }
  | { heard: Heard; at: number }
  | { share: number; held: boolean }
  | { arrived: true };

interface Hand {
  id: number;
  x: number;
  y: number;
  startX: number;
  startY: number;
  /** -1 or 1 once it has chosen one. */
  side: number;
  way: number;
  /** Since the last ring on the water. */
  since: number;
  /** When it last moved. */
  at: number;
  /** How far each side was open when it came down. */
  from: [number, number];
  /** From the thumb to the lamp, so the lamp doesn't jump to it. */
  offX: number;
  offY: number;
}

export interface RevealState {
  name: Reveal;
  /** Nothing may move: light only comes up and goes. */
  still: boolean;
  phase: 'wait' | 'open' | 'read';
  t: number;
  told: number;
  /** How far the touch has brought it, its speed, and where it is going. */
  g: number;
  speed: number;
  want: number;
  /** The same for each side, where there are two. */
  pair: [number, number];
  pairSpeed: [number, number];
  aim: [number, number];
  lean: number;
  leanTo: number;
  hands: Hand[];
  held: number;
  /** How fast the thumb is lifting. */
  throwing: number;
  startG: number;
  finger: [number, number];
  from: [number, number];
  /** Where the water was touched, and how long ago: 0 to 1. */
  drops: [number, number, number][];
  beat: number;
  sinceKnock: number;
  knocks: number[];
  /** How often it has yet to knock again. */
  calls: number;
  taps: number;
  /** How far each piece of the title is found. */
  found: number[];
  seen: boolean[];
  idle: number;
  mark: number;
  /** It is being opened without a gesture. */
  byItself: boolean;
  /** When it began to open, on its own clock. */
  openedAt: number;
  opened: number;
  /** The reading fades up in place instead, over a scene that goes on as it was: where nothing may move, or when a tap skips. */
  fades: boolean;
  fade: number;
  bloomed: boolean;
  open: number;
  ask: number;
  lastShare: number;
  /** The hand was told that it holds something. */
  weighs: boolean;
  /** What to feel and hear, until someone takes it. */
  answers: RevealAnswer[];
}

const clamp = (value: number, from: number, to: number) => {
  'worklet';
  return Math.min(to, Math.max(from, value));
};
const calm = (value: number) => {
  'worklet';
  const x = clamp(value, 0, 1);
  return x * x * x * (x * (x * 6 - 15) + 10);
};
const smooth = (value: number) => {
  'worklet';
  const x = clamp(value, 0, 1);
  return x * x * (3 - 2 * x);
};

/** Wider than this the page is folded in six, and set larger. The scenes draw by the same number. */
const WIDE = 560;
const DROPS = 6;
/** From here on a touch while it opens brings up its end (seconds). */
const SKIPS_AFTER = 0.6;
/** How far a leaf of the door is pulled to stand open. */
const DOOR_WAY = 128;
/** The path of the lamp, in shares of the page: where it starts, and the far edge. */
const PATH = { near: 0.8, far: 0.4 } as const;
/** Two sides, one for each hand. */
const isPair = (name: Reveal) => {
  'worklet';
  return name === 'door' || name === 'unfold';
};

/** The line the path follows, as `lamp-for-your-feet` draws it. */
export const wayX = (place: RevealPlace, y: number) => {
  'worklet';
  const z = clamp((place.height * PATH.near - y) / (place.height * (PATH.near - PATH.far)), -0.3, 1);
  const bend = 112 + (10 - 112) * Math.pow(Math.max(z, 0), 0.9);
  return place.middle + Math.sin(z * z * 1.2 + z * 5.3 + 0.5) * bend - Math.sin(0.5) * 112 * Math.pow(1 - z, 3);
};
/** The height of the lamp when it is this far up. */
export const lampY = (place: RevealPlace, g: number) => {
  'worklet';
  const near = place.height * PATH.near - 14;
  return near + (place.height * PATH.far + 3 - near) * g;
};

/** Where each piece of the title lies: beside the path, on the open side of its bend. */
export function layPieces(place: Omit<RevealPlace, 'pieces'>, boxes: readonly Box[]): LyingPiece[] {
  const whole = { ...place, pieces: [] };
  return boxes.map((box, index) => {
    const along = boxes.length < 2 ? 0.5 : 0.2 + (0.62 * index) / (boxes.length - 1);
    const y = lampY(whole, along);
    const x = wayX(whole, y);
    const z = clamp((place.height * PATH.near - y) / (place.height * (PATH.near - PATH.far)), 0, 1);
    const clear = 40 + (2.2 - 40) * Math.pow(z, 0.72) + 30;
    const width = box[2] - box[0];
    const to = clamp(x > place.middle ? x - clear - width : x + clear, place.left, Math.max(place.left, place.right - width));
    return { box, along, off: [to - box[0], y - (box[1] + box[3]) / 2 - 4] };
  });
}

export function beginReveal(name: Reveal, place: Pick<RevealPlace, 'middle' | 'height'>, still: boolean): RevealState {
  const from = { first: 0.445, still: 0.575, door: 0.575, lamp: 0.4, unfold: 0.6, word: 0.6 }[name];
  return {
    name, still, phase: 'wait', t: 0, told: still ? 1 : 0,
    g: 0, speed: 0, want: 0, pair: [0, 0], pairSpeed: [0, 0], aim: [0, 0], lean: 0, leanTo: 0,
    hands: [], held: 0, throwing: 0, startG: 0,
    finger: [place.middle, place.height * 0.6], from: [place.middle, place.height * from],
    drops: [], beat: 0, sinceKnock: 9, knocks: name === 'door' ? [2.3, 2.72, 3.14] : [], calls: 1, taps: 0,
    found: [0, 0, 0, 0], seen: [false, false, false, false],
    idle: 0, mark: 0, byItself: false, openedAt: 0, opened: 0, fades: still, fade: 0, bloomed: false, open: 0, ask: 0, lastShare: -1, weighs: false, answers: [],
  };
}

const drop = (s: RevealState, x: number, y: number) => {
  'worklet';
  if (s.still) return;
  s.drops.push([x, y, 0]);
  if (s.drops.length > DROPS) s.drops.shift();
};

/** From here it opens by itself. */
const commit = (s: RevealState) => {
  'worklet';
  if (s.phase !== 'wait') return;
  s.phase = 'open';
  s.openedAt = s.t;
  s.want = 1;
  s.aim = [1, 1];
  s.opened = 0;
  s.answers.push({ heard: 'open', at: 0 }, { felt: 'firm' });
};

/** The way through without a gesture: the same light, brought by itself. */
export const openReveal = (s: RevealState) => {
  'worklet';
  if (s.phase !== 'wait' || s.byItself) return;
  s.byItself = true;
  // A hand that still lies on it no longer steers.
  s.hands = [];
  s.throwing = 0;
  s.answers.push({ heard: 'touch', at: 0 });
  if (s.name === 'word' || s.still) commit(s);
};

/** How far a side of the page reaches when it is this far open, as `unfolding` folds it. */
const span = (place: RevealPlace, g: number) => {
  'worklet';
  const folds = place.width > WIDE ? 6 : 4;
  const whole = (Math.max(place.middle, place.width - place.middle) + 2) / folds;
  let sum = 0;
  for (let i = 0; i < folds; i += 1) {
    const pair = Math.floor(i / 2);
    sum += whole * (0.055 + 0.945 * smooth(g * 1.7 - 0.7 * (1 - (pair * 2 + 1) / folds)));
  }
  return sum;
};
/** And the other way round: how far open it is when it reaches this far. */
const spanned = (place: RevealPlace, reach: number) => {
  'worklet';
  let low = 0;
  let high = 1;
  for (let i = 0; i < 18; i += 1) {
    const middle = (low + high) / 2;
    if (span(place, middle) < reach) low = middle;
    else high = middle;
  }
  return high;
};

export const pressReveal = (s: RevealState, place: RevealPlace, id: number, x: number, y: number) => {
  'worklet';
  // The rest of the touch that opened it is no wish to skip.
  if (s.phase === 'open' && s.t - s.openedAt > SKIPS_AFTER) s.fades = true;
  // Once it was asked to open, a stray touch doesn't take that back.
  if (s.phase !== 'wait' || s.byItself) return;
  // Where nothing may move, nothing follows a finger either: any touch is enough.
  if (s.still) {
    s.answers.push({ felt: 'soft' });
    openReveal(s);
    return;
  }
  s.idle = 0;
  s.throwing = 0;
  s.startG = s.g;
  const lamp = lampY(place, s.g);
  s.hands.push({ id, x, y, startX: x, startY: y, side: 0, way: 0, since: 0, at: s.t, from: [s.pair[0], s.pair[1]], offX: wayX(place, lamp) - x, offY: lamp - y });
  if (s.name === 'still') {
    drop(s, x, y);
    // A second touch draws the clear place toward it; it doesn't jump there.
    const near = s.g < 0.02 ? 1 : 0.5;
    s.finger = [s.finger[0] + (x - s.finger[0]) * near, s.finger[1] + (y - s.finger[1]) * near];
  } else {
    s.finger = [x, y];
  }
  s.answers.push({ felt: 'soft' }, { heard: 'touch', at: 0 });
  if (s.name === 'word') {
    s.from = [x, y];
    commit(s);
  }
};

const lift = (s: RevealState, place: RevealPlace, hand: Hand, x: number, y: number) => {
  'worklet';
  const way = place.height * 0.28;
  const took = Math.max(s.t - hand.at, 1 / 240);
  s.want = clamp(s.startG + (hand.startY - y) / way, 0, 1);
  s.leanTo = clamp((x - hand.startX) * 0.8, -place.width * 0.3, place.width * 0.3);
  s.throwing = 0.7 * s.throwing + 0.3 * ((hand.y - y) / way / took);
  if (s.want > 0.985) commit(s);
};

const stir = (s: RevealState, hand: Hand, x: number, y: number, far: number) => {
  'worklet';
  hand.since += far;
  s.want = clamp(s.want - far / 240, 0, 1);
  if (hand.since > 34) {
    hand.since = 0;
    drop(s, x, y);
    s.answers.push({ felt: 'soft' }, { heard: 'drop', at: 0 });
  }
  s.finger = [s.finger[0] + (x - s.finger[0]) * 0.2, s.finger[1] + (y - s.finger[1]) * 0.2];
};

/** The lamp goes to the nearest place on its path, looking only close to where it is. */
const carry = (s: RevealState, place: RevealPlace, hand: Hand, x: number, y: number) => {
  'worklet';
  const keeps = 1 - Math.min(1, hand.way / 60) * 0.5;
  const toX = x + hand.offX * keeps;
  const toY = y + hand.offY * keeps;
  let best = Infinity;
  let to = s.want;
  for (let k = -30; k <= 30; k += 1) {
    const g = clamp(s.want + k * 0.006, 0, 1);
    const at = lampY(place, g);
    const far = Math.hypot((wayX(place, at) - toX) * 0.75, at - toY);
    if (far < best) {
      best = far;
      to = g;
    }
  }
  s.want = to;
  if (to > 0.985) commit(s);
};

const pull = (s: RevealState, place: RevealPlace, hand: Hand, x: number) => {
  'worklet';
  if (!hand.side && Math.abs(x - hand.startX) > 6) {
    if (s.hands.length > 1) hand.side = hand.startX < place.middle ? -1 : 1;
    else hand.side = x < hand.startX ? -1 : 1;
  }
  if (!hand.side) return;
  const side = hand.side < 0 ? 0 : 1;
  const other = side ? 0 : 1;
  const far = Math.max(0, (x - hand.startX) * hand.side);
  if (s.name === 'door') {
    s.aim[side] = clamp(hand.from[side] + far / DOOR_WAY, 0, 1);
  } else {
    const reach = span(place, hand.from[side]) + far * (place.width > WIDE ? 1.35 : 1.25);
    const to = spanned(place, Math.min(reach, span(place, 1)));
    s.aim[side] = to;
    // One hand opens both sides, the far one a little behind.
    if (s.hands.length < 2) s.aim[other] = Math.max(s.aim[other], to * 0.82);
  }
  if (s.aim[side] > 0.97) commit(s);
};

export const moveReveal = (s: RevealState, place: RevealPlace, id: number, x: number, y: number) => {
  'worklet';
  const hand = s.hands.find((one) => one.id === id);
  if (!hand || s.phase !== 'wait') return;
  const far = Math.hypot(x - hand.x, y - hand.y);
  hand.way += far;
  if (s.name === 'first') lift(s, place, hand, x, y);
  else if (s.name === 'still') stir(s, hand, x, y, far);
  else if (s.name === 'lamp') carry(s, place, hand, x, y);
  else if (isPair(s.name)) pull(s, place, hand, x);
  hand.x = x;
  hand.y = y;
  hand.at = s.t;
};

export const liftReveal = (s: RevealState, id: number, cancelled: boolean) => {
  'worklet';
  const hand = s.hands.find((one) => one.id === id);
  if (!hand) return;
  s.hands = s.hands.filter((one) => one.id !== id);
  if (s.hands.length || s.phase !== 'wait') return;
  if (!cancelled) {
    // The door answers a knock, and three of them.
    if (s.name === 'door' && hand.way < 8) {
      s.sinceKnock = 0;
      s.taps += 1;
      s.answers.push({ felt: 'knock' }, { heard: 'knock', at: 0 });
      if (s.taps >= 3) openReveal(s);
      return;
    }
    // A flick carries the sun on.
    if (s.name === 'first' && s.want + s.throwing * 0.22 > 0.55) {
      s.speed = Math.max(s.speed, Math.min(s.throwing, 2.2));
      commit(s);
      return;
    }
    if (isPair(s.name) && Math.max(s.aim[0], s.aim[1]) > (s.name === 'door' ? 0.5 : 0.32)) {
      commit(s);
      return;
    }
  }
  s.leanTo = 0;
  // The lamp stays where it was set down.
  if (s.name === 'lamp') return;
  s.want = 0;
  s.aim = [0, 0];
  if (s.g > 0.04) s.answers.push({ heard: 'back', at: 0 });
};

/** How many small steps a hand feels on the way, on each page. */
const notches = (s: RevealState, place: RevealPlace) => {
  'worklet';
  if (s.name === 'first') return 6;
  if (s.name === 'still') return 7;
  if (s.name === 'door') return 4;
  if (s.name === 'unfold') return place.width > WIDE ? 6 : 4;
  return 0;
};

const knockAgain = (s: RevealState) => {
  'worklet';
  if (s.phase !== 'wait' || !s.knocks.length || s.t <= s.knocks[0]) return;
  s.knocks.shift();
  if (s.g < 0.03) {
    s.sinceKnock = 0;
    s.answers.push({ felt: 'knock' }, { heard: 'knock', at: 0 });
  }
  if (s.knocks.length || s.calls <= 0) return;
  s.calls -= 1;
  s.knocks = [s.t + 6, s.t + 6.42, s.t + 6.84];
};

/** While nobody touches it, it shows a little of what it can do. */
const showing = (s: RevealState, flows: boolean) => {
  'worklet';
  if (!flows || s.still || s.phase !== 'wait' || s.idle <= 1.5) return 0;
  if (s.name !== 'first' && s.name !== 'lamp' && s.name !== 'unfold') return 0;
  const once = Math.sin(Math.PI * clamp(((s.t + 1.2) % 5.2) / 3.2, 0, 1));
  return once * once * 0.065 * calm((s.idle - 1.5) / 1.2);
};

/** Everything follows with weight and comes to rest without passing where it was going. */
const follow = (s: RevealState, dt: number, flows: boolean) => {
  'worklet';
  // Where nothing may move, the scene stays as it was left while the reading fades up.
  if (s.still && s.phase !== 'wait') return;
  const down = s.hands.length > 0;
  const opening = s.phase === 'open';
  const show = showing(s, flows);
  s.lean += (s.leanTo - s.lean) * (1 - Math.exp(-dt / (down ? 0.07 : 0.5)));
  if (isPair(s.name)) {
    let pace = s.name === 'door' ? 4 : 5;
    if (opening) pace = s.name === 'door' ? 3.6 : 5;
    else if (down) pace = s.name === 'door' ? 11 : 20;
    for (let i = 0; i < 2; i += 1) {
      const to = Math.max(s.aim[i], show);
      s.pairSpeed[i] += (pace * pace * (to - s.pair[i]) - 2 * pace * s.pairSpeed[i]) * dt;
      s.pair[i] = clamp(s.pair[i] + s.pairSpeed[i] * dt, 0, 1);
    }
    const more = Math.max(s.pair[0], s.pair[1]);
    const less = Math.min(s.pair[0], s.pair[1]);
    s.g = s.name === 'door' ? more * 0.7 + less * 0.3 : (more + less) / 2;
  } else {
    let pace = 4.2;
    if (opening) pace = s.name === 'word' ? 2.6 : s.name === 'first' ? 3.4 : 5.2;
    else if (down) pace = 22;
    else if (s.byItself) pace = 12;
    s.speed += (pace * pace * (Math.max(s.want, show) - s.g) - 2 * pace * s.speed) * dt;
    s.g = clamp(s.g + s.speed * dt, 0, 1);
  }
};

/** The lamp comes by a piece of the title, and it stays lit. */
const find = (s: RevealState, place: RevealPlace, dt: number) => {
  'worklet';
  place.pieces.forEach((piece, index) => {
    if (!s.seen[index] && s.g > piece.along - 0.03) {
      s.seen[index] = true;
      s.answers.push({ felt: 'soft' }, { heard: 'step', at: index + 1 });
    }
    s.found[index] += ((s.seen[index] ? 1 : 0) - s.found[index]) * (1 - Math.exp(-dt / 0.4));
  });
};

const feelSteps = (s: RevealState, place: RevealPlace) => {
  'worklet';
  const steps = notches(s, place);
  if (!steps || s.phase === 'read') return;
  const mark = Math.floor(s.g * steps + 0.02);
  if (mark > s.mark && mark <= steps && (s.hands.length || s.byItself || s.phase === 'open')) {
    s.answers.push({ felt: s.name === 'still' ? 'soft' : 'tick' }, { heard: 'step', at: mark });
  }
  s.mark = Math.max(mark, 0);
};

const unveil = (s: RevealState, dt: number, ready: boolean) => {
  'worklet';
  const waits = Dayspring.waits[s.name];
  s.opened += dt;
  // The reading is not here yet: hold the light where it is.
  if (!ready) s.opened = Math.min(s.opened, waits);
  else if (s.fades) s.fade = Math.min(1, s.fade + dt / Dayspring.fades);
  const o = s.still ? 0 : clamp((s.opened - waits) / Dayspring.opens[s.name], 0, 1);
  if (!s.bloomed && Math.max(o, s.fade) > 0.3) {
    s.bloomed = true;
    s.answers.push({ felt: 'bloom' });
  }
  s.open = s.name === 'lamp' ? o * 0.7 + smooth(o) * 0.3 : calm(o) * 0.4 + smooth(o) * 0.6;
  if (o < 1 && s.fade < 1) return;
  s.phase = 'read';
  s.answers.push({ arrived: true });
};

/** One small step in time. `ready` is whether the reading can be shown, `flows` whether it may move by itself. */
export const stepReveal = (s: RevealState, place: RevealPlace, dt: number, ready: boolean, flows: boolean) => {
  'worklet';
  if (s.phase === 'read') return;
  s.t += dt;
  s.told = s.still ? 1 : calm(s.t / Dayspring.comes);
  s.held += ((s.hands.length ? 1 : 0) - s.held) * (1 - Math.exp(-dt / 0.14));
  s.sinceKnock += dt;
  s.beat = s.still ? 0 : calm(s.sinceKnock / 0.11) * Math.max(0, 1 - s.sinceKnock / 0.95);
  knockAgain(s);
  if (s.drops.length) {
    s.drops.forEach((one) => { one[2] += dt / 3.4; });
    s.drops = s.drops.filter((one) => one[2] < 1);
  }
  if (s.phase === 'wait') {
    if (s.name === 'still' && s.hands.length) s.want = clamp(s.want + dt / Dayspring.rests, 0, 1);
    if (s.byItself) {
      s.want = clamp(s.want + dt / (s.name === 'lamp' ? 2.6 : 1.6), 0, 1);
      s.aim = [s.want, clamp(s.want * 1.15 - 0.15, 0, 1)];
    }
    if (s.want >= 1) commit(s);
    s.idle = s.hands.length || s.byItself || s.g > 0.09 ? 0 : s.idle + dt;
  }
  follow(s, dt, flows);
  if (s.name === 'lamp') find(s, place, dt);
  feelSteps(s, place);
  s.ask = s.phase === 'wait' ? calm((s.t - Dayspring.asks.after) / Dayspring.asks.over) * (1 - calm(s.g * 5)) : 0;
  if (s.still && s.phase === 'wait') s.ask = 1 - calm(s.g * 5);
  // The sun and the doors have weight. Water, paper and a lamp are felt in small steps only.
  const held = s.phase === 'wait' && s.hands.length > 0 && (s.name === 'first' || s.name === 'door');
  if (Math.abs(s.g - s.lastShare) > 0.02 || held !== s.weighs) {
    s.lastShare = s.g;
    s.weighs = held;
    s.answers.push({ share: s.g, held });
  }
  if (s.phase === 'open') unveil(s, dt, ready);
};

/** Nothing would look different in the next frame, apart from lines that flow by themselves. */
export const isResting = (s: RevealState) => {
  'worklet';
  return s.phase === 'read' || (s.phase === 'wait' && s.told >= 1 && !s.hands.length && !s.byItself && s.held < 0.002
    && s.t > Dayspring.asks.after + Dayspring.asks.over && Math.abs(s.leanTo - s.lean) < 0.05
    && s.found.every((lit, index) => Math.abs((s.seen[index] ? 1 : 0) - lit) < 0.002) && Math.abs(s.speed) + Math.abs(s.pairSpeed[0]) + Math.abs(s.pairSpeed[1]) < 0.001 && s.beat === 0 && !s.drops.length);
};

/** How much of the finished reading has faded up over the scene. */
export const faded = (s: RevealState) => {
  'worklet';
  return smooth(s.fade);
};

/** The title goes from where it waits to where it is read. */
export const risen = (s: RevealState) => {
  'worklet';
  return calm(s.open * (s.name === 'door' ? 1 : 1.15));
};
