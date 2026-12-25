/**
 * The end of the day as plain numbers: five small lights at the foot of a night
 * sky, and what a finger does with them. Lifted and let go, each climbs to its
 * own place and turns with the stars. The screen, the shader (`kept-shader.ts`)
 * and the tests all read it from here.
 *
 * "Cast all your anxiety on Him, because He cares for you" (1 Peter 5:7).
 */
import { Kept } from '@/constants/light';
import { Page, Size, Spacing } from '@/constants/spacing';

export const LIGHTS = 5;

/** Where each light is kept: how far from the star that stands still, and which way (radians). */
const SEATS = [[118, 3.62], [92, 5.25], [150, 0.28], [64, 2.02], [176, 4.35]] as const;
/** The furthest of them, with its glow. */
const FURTHEST = 190;
/** The sky is drawn for a phone this wide. */
const PHONE = 402;
const WIDEST = 1.5;

export interface Spot { x: number; y: number }
export interface Box { x: number; y: number; width: number; height: number }

// ─── The page ──────────────────────────────────────────────

/** Where everything stands on one window. */
export interface EveningPage {
  width: number;
  height: number;
  /** The star that stands still. */
  pole: Spot;
  scale: number;
  /** Where the dark land begins. */
  land: number;
  /** Where the lights lie before they are lifted. */
  rests: Spot[];
  seats: { far: number; turn: number }[];
  /** Under each light: its own words, two lines at most. */
  label: { width: number; top: number };
  words: Box;
  /** The line that says what to do. */
  hint: Box;
  /** The sky and the words stand side by side. */
  aside: boolean;
}

/** The land's edge runs between the lights and their names, which stand on the dark. */
const GROUND = 14;
/** Two lines under a light, and one that says what to do. */
const LABEL = { below: 20, height: 40 } as const;
const HINT = 24;
/** The words have at least this much of the height, and start no higher than this share of it on a roomy phone. */
const WORDS = { least: 184, from: 0.54 } as const;
/** A window this wide, and wider than tall, has room for both. */
const ASIDE = 700;
/** On a narrower sky the lights lie closer to its edges, so their names have room. */
const NARROW = 360;
/** On one narrower than this the names would break. */
const NARROWEST = 350;
/** The outermost lights lie a little lower than the one in the middle. */
const DIP = 13;

/** The five have room side by side in a window this wide, inside its safe area. */
export const eveningFits = (free: number) => free >= NARROWEST;

/** `foot` is what already stands at the bottom of the page, such as the player. */
export function eveningPage({ width, height, insets, foot = 0 }: {
  width: number;
  height: number;
  insets: { top: number; right: number; bottom: number; left: number };
  foot?: number;
}): EveningPage {
  const left = insets.left;
  const free = width - insets.left - insets.right;
  const top = insets.top + Spacing['2'];
  const base = height - Math.max(insets.bottom, Spacing['4']) - Spacing['3'] - foot;
  const aside = free >= ASIDE && width > height;
  const sky = aside ? free / 2 : free;
  const middle = left + sky / 2;
  const hint: Box = { x: left + Page.gutter, y: base - HINT, width: sky - Page.gutter * 2, height: HINT };
  const rest = Math.min(height * 0.8, hint.y - Spacing['3'] - LABEL.height - LABEL.below - DIP);
  const spread = Math.min(sky * (sky < NARROW ? 0.4 : 0.385), 250);
  const rests = Array.from({ length: LIGHTS }, (_, index) => {
    const from = (index - 2) / 2;
    return { x: middle + from * spread, y: rest + from * from * DIP };
  });
  // The words end where the light around a resting flame begins.
  const wordsFoot = rest - Spacing['9'];
  const wordsTop = Math.max(top + Size.action, Math.min(height * WORDS.from, wordsFoot - WORDS.least));
  const skyFoot = aside ? wordsFoot : wordsTop;
  const scale = Math.min(WIDEST, sky / PHONE, (skyFoot - top) / 2 / FURTHEST);
  const column = Math.min(sky - Page.gutter * 2, 440);
  return {
    width,
    height,
    pole: { x: middle, y: Math.max(top + FURTHEST * scale, Math.min(height * 0.262, skyFoot - FURTHEST * scale)) },
    scale,
    land: rest + GROUND,
    rests,
    seats: SEATS.map(([far, turn]) => ({ far: far * scale, turn })),
    label: { width: spread / 2 - Spacing['1'], top: LABEL.below },
    words: aside
      ? { x: left + sky + (sky - column) / 2, y: top + Size.action, width: column, height: base - top - Size.action * 2 }
      : { x: middle - column / 2, y: wordsTop, width: column, height: wordsFoot - wordsTop },
    hint,
    aside,
  };
}

// ─── What moves ────────────────────────────────────────────

/** A value on its way: it leaves and arrives at rest. */
export interface Glide { from: number; to: number; at: number; over: number }

export interface KeptLight extends Spot {
  /** Points a second. */
  vx: number;
  vy: number;
  /** It lies there, is held, or was let go. */
  is: 'here' | 'held' | 'gone';
  /** Where the finger wants it. */
  want: Spot;
  /** When and where it was let go. */
  left: { at: number; x: number; y: number; vx: number; vy: number };
  /** It has reached its place, and said so. */
  kept: boolean;
  /** From flame to star, 0 to 1. */
  up: number;
  /** Its words at the foot of the page leave. */
  away: number;
  /** The thread of the way it came. */
  thread: number;
  comes: Glide;
}

export type EveningAnswer = { kind: 'take' | 'back' | 'go' | 'kept'; light: number };

export interface EveningState {
  /** Seconds since it opened. */
  t: number;
  /** The clock its lines flow on. It rests on a page left open. */
  flow: number;
  /** How far the sky has turned. */
  turned: number;
  /** 1 while the sky turns, 0 at rest. */
  wakes: number;
  /** Since anything was last asked of it. */
  idle: number;
  still: boolean;
  lights: KeptLight[];
  held: number;
  finger: number | null;
  /** Where and when the finger came down. */
  down: { x: number; y: number; t: number };
  told: Glide;
  dark: Glide;
  trail: Glide;
  late: Glide;
  sleep: Glide;
  /** The scene steps back behind words: where they are going, and where they are. */
  quiet: number;
  quieted: number;
  /** What happened since it was last asked. */
  answers: EveningAnswer[];
}

const within = (value: number, low: number, high: number) => {
  'worklet';
  return Math.min(high, Math.max(low, value));
};
const calm = (value: number) => {
  'worklet';
  const x = within(value, 0, 1);
  return x * x * x * (x * (x * 6 - 15) + 10);
};
const mix = (from: number, to: number, share: number) => {
  'worklet';
  return from + (to - from) * share;
};
/** The value of a glide at this time. */
export const glideAt = (glide: Glide, t: number) => {
  'worklet';
  return mix(glide.from, glide.to, calm((t - glide.at) / glide.over));
};
const glideTo = (glide: Glide, t: number, to: number, over: number, after: number): Glide => {
  'worklet';
  return { from: glideAt(glide, t), to, at: t + after, over };
};
const arrived = (glide: Glide, t: number) => {
  'worklet';
  return t >= glide.at + glide.over;
};
const standing = (value: number): Glide => ({ from: value, to: value, at: 0, over: 1 });

/** Where nothing may move, the lines stand where they look their best (seconds). */
const STILL = 9;

export function beginEvening(page: EveningPage, still: boolean): EveningState {
  return {
    t: 0,
    flow: still ? STILL : 0,
    turned: 0,
    wakes: 1,
    idle: 0,
    still,
    lights: page.rests.map(({ x, y }) => ({
      x, y, vx: 0, vy: 0, is: 'here' as const, want: { x, y }, left: { at: 0, x, y, vx: 0, vy: 0 }, kept: false, up: 0, away: 0, thread: 0, comes: standing(0),
    })),
    held: -1,
    finger: null,
    down: { x: 0, y: 0, t: 0 },
    told: { from: 0, to: 1, at: 0.1, over: still ? 0.6 : Kept.comes },
    dark: standing(0),
    trail: standing(0),
    late: standing(0),
    sleep: standing(0),
    quiet: 0,
    quieted: 0,
    answers: [],
  };
}

/** The day's five lights come up, once it is known what they are. */
export function showLights(s: EveningState) {
  'worklet';
  s.idle = 0;
  const after = Math.max(0, Kept.lights.after - s.t);
  for (let index = 0; index < s.lights.length; index++) {
    s.lights[index].comes = glideTo(s.lights[index].comes, s.t, 1, s.still ? 0.6 : Kept.lights.over, s.still ? 0 : after + index * Kept.lights.apart);
  }
}

/** The light nearest to a finger, or -1. */
export function lightUnder(s: EveningState, x: number, y: number) {
  'worklet';
  let found = -1;
  let nearest: number = Kept.reach;
  for (let index = 0; index < s.lights.length; index++) {
    const light = s.lights[index];
    // A little below it too, where its words are.
    const away = Math.hypot(light.x - x, (light.y + 12 - y) * 0.8);
    if (light.is === 'here' && glideAt(light.comes, s.t) > 0.5 && away < nearest) {
      nearest = away;
      found = index;
    }
  }
  return found;
}

/** Above the finger, so it can be seen. */
const OVER_FINGER = 34;

export function pressEvening(s: EveningState, finger: number, x: number, y: number) {
  'worklet';
  if (s.finger !== null) return false;
  const index = lightUnder(s, x, y);
  if (index < 0) return false;
  const light = s.lights[index];
  s.idle = 0;
  s.finger = finger;
  s.down = { x, y, t: s.t };
  s.held = index;
  light.is = 'held';
  light.want = { x: light.x, y: light.y };
  s.answers.push({ kind: 'take', light: index });
  return true;
}

export function moveEvening(s: EveningState, finger: number, x: number, y: number) {
  'worklet';
  if (s.finger !== finger || s.held < 0) return;
  // It leaves its place under the finger, not with a jump to above it.
  const off = within(Math.hypot(x - s.down.x, y - s.down.y) / OVER_FINGER, 0, 1);
  s.idle = 0;
  s.lights[s.held].want = { x, y: y - OVER_FINGER * off };
}

const letGo = (s: EveningState, index: number) => {
  'worklet';
  const light = s.lights[index];
  let gone = 1;
  for (let other = 0; other < s.lights.length; other++) if (s.lights[other].is === 'gone') gone += 1;
  light.is = 'gone';
  light.left = { at: s.t, x: light.x, y: light.y, vx: within(light.vx, -260, 260), vy: within(light.vy, -260, 260) };
  s.dark = glideTo(s.dark, s.t, gone / s.lights.length, Kept.darkens, 0);
  s.late = glideTo(s.late, s.t, gone / (s.lights.length + 1), 3, 0);
  s.answers.push({ kind: 'go', light: index });
};

/** A tap is quick and stays where it came down. */
const TAP = { time: 0.3, way: 10 } as const;

export function liftEvening(s: EveningState, page: EveningPage, finger: number, cancelled: boolean) {
  'worklet';
  if (s.finger !== finger) return;
  s.finger = null;
  const index = s.held;
  s.held = -1;
  s.idle = 0;
  if (index < 0) return;
  const light = s.lights[index];
  const rest = page.rests[index];
  const tapped = s.t - s.down.t < TAP.time && Math.hypot(light.want.x - rest.x, light.want.y - rest.y) < TAP.way;
  if (!cancelled && (tapped || rest.y - light.y > Kept.lift || light.vy < -Kept.flick)) letGo(s, index);
  else {
    light.is = 'here';
    s.answers.push({ kind: 'back', light: index });
  }
}

/** The same without a finger, for a switch or a keyboard. */
export function sendLight(s: EveningState, index: number) {
  'worklet';
  if (s.lights[index]?.is !== 'here') return;
  s.idle = 0;
  letGo(s, index);
}

/** All five are kept: the sky turns, and every star draws its way. */
export function turnSky(s: EveningState) {
  'worklet';
  s.idle = 0;
  s.late = glideTo(s.late, s.t, 1, 3, 0);
  s.trail = glideTo(s.trail, s.t, 1.05, s.still ? 0.6 : Kept.trails, 0);
}

/** Down to a black page. */
export function sleepSky(s: EveningState) {
  'worklet';
  s.idle = 0;
  s.quiet = 0.75;
  s.sleep = glideTo(s.sleep, s.t, 1, Kept.sleeps.over, Kept.sleeps.after);
}

/** Where a light is kept, as far as the sky has turned. */
export function seatOf(s: EveningState, page: EveningPage, index: number): Spot {
  'worklet';
  const seat = page.seats[index];
  return { x: page.pole.x + Math.cos(seat.turn + s.turned) * seat.far, y: page.pole.y + Math.sin(seat.turn + s.turned) * seat.far };
}

/** Let go, it goes on as the hand sent it, and slowly turns toward its own place. It arrives there at rest. */
function climb(s: EveningState, page: EveningPage, index: number) {
  'worklet';
  const light = s.lights[index];
  const seat = seatOf(s, page, index);
  const since = s.t - light.left.at;
  if (s.still) {
    // It goes out where it was and comes up where it is kept.
    const there = since >= Kept.fades / 2;
    light.x = there ? seat.x : light.left.x;
    light.y = there ? seat.y : light.left.y;
    light.up = there ? 1 : 0;
    light.thread = 0;
  } else {
    const share = within(since / Kept.climbs, 0, 1);
    const way = calm(share);
    const drift = since * (1 - share) * (1 - share) * 0.35;
    light.x = mix(light.left.x + light.left.vx * drift, seat.x, way) + Math.sin(share * Math.PI) * Math.sin(index * 2 + 1) * 16;
    light.y = mix(light.left.y + light.left.vy * drift, seat.y, way);
    light.up = calm(share * 1.1);
    light.thread = share < 0.7 ? Math.max(light.thread, Math.min(1, since * 1.4)) : Math.max(0, 1 - (since / Kept.climbs - 0.7) / 0.9);
  }
  const lands = s.still ? Kept.fades : Kept.lands;
  if (since >= lands && !light.kept) {
    light.kept = true;
    s.answers.push({ kind: 'kept', light: index });
  }
}

/** One small step (seconds). `flows` is false where lines may only finish what they began. */
export function stepEvening(s: EveningState, page: EveningPage, dt: number, flows: boolean) {
  'worklet';
  s.t += dt;
  s.idle += dt;
  s.wakes += ((flows && !s.still ? 1 : 0) - s.wakes) * (1 - Math.exp((-dt * 3) / Kept.rests));
  if (!s.still) s.flow += dt * s.wakes;
  if (!s.still) s.turned += dt * s.wakes * mix(Kept.turns.from, Kept.turns.to, within(glideAt(s.trail, s.t), 0, 1));
  s.quieted += (s.quiet - s.quieted) * (s.still ? 1 : 1 - Math.exp(-dt * 3));
  for (let index = 0; index < s.lights.length; index++) {
    const light = s.lights[index];
    const x = light.x;
    const y = light.y;
    if (light.is === 'here') {
      const rest = page.rests[index];
      const near = 1 - Math.exp(-dt * 3.2);
      light.x += (rest.x - light.x) * near;
      light.y += (rest.y - light.y) * near;
      light.thread *= Math.exp(-dt * 2);
      light.away = Math.max(0, light.away - dt * 1.2);
    } else {
      light.away = Math.min(1, light.away + dt * 1.2);
      if (light.is === 'held') {
        const near = 1 - Math.exp(-dt * 11);
        light.x += (light.want.x - light.x) * near;
        light.y += (light.want.y - light.y) * near;
        light.thread = Math.min(1, light.thread + dt * 1.4);
      } else climb(s, page, index);
    }
    light.vx = mix(light.vx, (light.x - x) / dt, 1 - Math.exp(-dt * 30));
    light.vy = mix(light.vy, (light.y - y) / dt, 1 - Math.exp(-dt * 30));
  }
}

/** How bright a light is. */
export function brightness(s: EveningState, index: number) {
  'worklet';
  const light = s.lights[index];
  const comes = glideAt(light.comes, s.t);
  if (s.still && light.is === 'gone') {
    const share = within((s.t - light.left.at) / Kept.fades, 0, 1);
    return comes * Math.abs(1 - 2 * share);
  }
  return comes * (light.is === 'held' ? 1.15 : 1);
}

/** Nothing is on its way, so nothing has to be drawn. */
export function eveningRests(s: EveningState, page: EveningPage) {
  'worklet';
  // A black page has nothing left to draw.
  if (s.sleep.to === 1 && arrived(s.sleep, s.t)) return true;
  if (s.held >= 0 || (s.wakes > 0.01 && !s.still) || Math.abs(s.quiet - s.quieted) > 0.004) return false;
  if (!arrived(s.told, s.t) || !arrived(s.dark, s.t) || !arrived(s.trail, s.t) || !arrived(s.late, s.t) || !arrived(s.sleep, s.t)) return false;
  for (let index = 0; index < s.lights.length; index++) {
    const light = s.lights[index];
    if (!arrived(light.comes, s.t)) return false;
    if (light.is === 'gone' && s.t - light.left.at < Kept.climbs * 1.7) return false;
    // Its name comes back too, and its thread goes.
    if (light.is === 'here' && (light.away > 0 || light.thread > 0.01)) return false;
    if (light.is === 'here' && Math.hypot(light.x - page.rests[index].x, light.y - page.rests[index].y) > 0.1) return false;
  }
  return true;
}
