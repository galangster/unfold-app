import { FIELD_KIT, lineEffect } from './light-lines';

/** How many waves the outline of a figure is made of. More of them make sharper corners. */
export const WAVES = 24;
const SAMPLES = 480;

interface Outline {
  /** How far below the middle of the field its own middle lies, where 1 is as far as a figure reaches. */
  middle: number;
  /** The line itself, from 0 to 1 around it, right half and left half alike. Seen from its own middle it never doubles back. */
  at: (along: number) => readonly [x: number, y: number];
  /** How much quieter its higher waves are, so a corner is a small bend in the strands and never rings. */
  softens: number;
}

const TURN = Math.PI * 2;

/** What the ring can stand as. */
const OUTLINES = {
  /** The reader: a whole ring, with one light within. */
  you: { middle: 0, softens: 0, at: (along) => [Math.sin(along * TURN) * 0.8, -Math.cos(along * TURN) * 0.8] },
  heart: {
    middle: -0.05,
    softens: 3,
    at: (along) => {
      const turn = along * TURN;
      return [
        Math.sin(turn) ** 3 * 0.92,
        -(13 * Math.cos(turn) - 5 * Math.cos(2 * turn) - 2 * Math.cos(3 * turn) - Math.cos(4 * turn)) / 17.4,
      ];
    },
  },
  /** An open book: over the tops of both pages from the fold, down the edge, and back along the feet. */
  book: {
    middle: 0.02,
    softens: 1.6,
    at: (along) => {
      const side = along < 0.5 ? 1 : -1;
      const half = (along < 0.5 ? along : 1 - along) * 2;
      const page = (x: number) => -0.44 - 0.2 * Math.sin(x * Math.PI * 0.8);
      const foot = (x: number) => 0.58 - 0.13 * Math.sin(x * Math.PI * 0.6);
      if (half < 0.4) return [side * (half / 0.4), page(half / 0.4)];
      if (half < 0.6) return [side, page(1) + ((half - 0.4) / 0.2) * (foot(1) - page(1))];
      return [side * ((1 - half) / 0.4), foot((1 - half) / 0.4)];
    },
  },
  /** The flame of a lamp, without its tip: the shader draws that, because waves can't come to a point. */
  flame: {
    middle: 0.25,
    softens: 2,
    at: (along) => {
      const turn = along * TURN;
      return [0.8 * Math.sin(turn) * Math.sin(turn / 2) ** 2, -0.8 * Math.cos(turn) + 0.1];
    },
  },
} satisfies Record<string, Outline>;

export type LightFigureName = keyof typeof OUTLINES;

export interface Figure {
  /** The outline's distance from its middle, going round from the top, as so much of each wave. */
  waves: number[];
  middle: number;
  /** How much of the fold of a book it has. */
  fold: number;
  /** How much light it holds in its middle. */
  holds: number;
  /** How much of a flame it is: its tip sways, and the light within stands upright. */
  burns: number;
}

/** The waves that together make this outline. */
function wavesOf({ at, middle, softens }: Outline): number[] {
  const seen = Array.from({ length: SAMPLES }, (_, index) => {
    const [x, y] = at(index / SAMPLES);
    return { turn: Math.atan2(x, middle - y), far: Math.hypot(x, y - middle) };
  }).sort((a, b) => a.turn - b.turn);
  const waves = new Array<number>(WAVES).fill(0);
  seen.forEach(({ turn, far }, index) => {
    const before = index ? seen[index - 1].turn : seen[seen.length - 1].turn - TURN;
    const after = index < seen.length - 1 ? seen[index + 1].turn : seen[0].turn + TURN;
    const share = (after - before) / 2 / TURN;
    for (let wave = 0; wave < WAVES; wave++) waves[wave] += far * share * Math.cos(wave * turn) * (wave ? 2 : 1);
  });
  return waves.map((much, wave) => much * Math.exp(-((wave / WAVES) ** 2) * softens));
}

export const FIGURES = Object.fromEntries((Object.keys(OUTLINES) as LightFigureName[]).map((name) => [name, {
  waves: wavesOf(OUTLINES[name]),
  middle: OUTLINES[name].middle,
  fold: name === 'book' ? 1 : 0,
  holds: name === 'you' || name === 'flame' ? 1 : 0,
  burns: name === 'flame' ? 1 : 0,
}])) as Record<LightFigureName, Figure>;

/**
 * The figure this far, 0 to 1, from one to another. On the way its corners are
 * rounded off, so it is always one calm line and never two shapes at once.
 */
export function between(from: Figure, to: Figure, far: number): Figure & { parted: number } {
  'worklet';
  const parted = 4 * far * (1 - far);
  const mix = (a: number, b: number) => a + (b - a) * far;
  return {
    waves: from.waves.map((much, wave) => mix(much, to.waves[wave]) * Math.exp(-((wave / 7) ** 2) * parted * 1.3)),
    middle: mix(from.middle, to.middle),
    // The fold is gone before the pages move, and comes once they lie open.
    fold: Math.max(from.fold * (1 - far * 4), to.fold * (far * 4 - 3), 0),
    holds: mix(from.holds, to.holds),
    burns: mix(from.burns, to.burns),
    parted,
  };
}

/**
 * Seven strands woven along the outline of a figure. They lie close while it
 * stands, and part while it turns into the next one. Exported to be drawn in a test.
 */
export const FIGURE_SOURCE = `${FIELD_KIT}
uniform float4 u_w0;      // the waves of the outline, four at a time
uniform float4 u_w1;
uniform float4 u_w2;
uniform float4 u_w3;
uniform float4 u_w4;
uniform float4 u_w5;
uniform float u_middle;
uniform float u_parted;   // 0 while it stands, 1 half way to the next
uniform float u_fold;
uniform float u_holds;    // the light within
uniform float u_burns;
uniform float u_on;       // the light coming into all of it
half4 main(float2 p) {
  float half_ = u_size.x * 0.5; float reach = half_ * 0.80;
  float2 at = p - u_size * 0.5; float up = clamp(0.5 - at.y / reach * 0.75, 0.0, 1.2);
  // A flame leans one way low down and the other way at its tip, and sways the more the higher it is.
  at.x -= u_burns * up * (9.0 * sin(up * 4.6 - 0.6) + up * 4.0 * (sin(u_t * 1.1) + 0.4 * sin(u_t * 1.9 + 1.0)));
  float2 v = at - float2(0.0, u_middle * reach); float r = length(v);
  float fades = 1.0 - smoothstep(0.80, 1.0, length(at) / half_);
  if (fades <= 0.0) { return lay(p, 0.0, 0.0); }
  float turn = r > 0.5 ? atan(v.x, -v.y) : 0.0;
  float4 n0 = float4(0.0, 1.0, 2.0, 3.0); float4 n1 = n0 + 4.0; float4 n2 = n0 + 8.0; float4 n3 = n0 + 12.0; float4 n4 = n0 + 16.0; float4 n5 = n0 + 20.0;
  float4 first = u_w0 * cos(n0 * turn); float4 second = u_w1 * cos(n1 * turn);
  // The first few waves alone are the same outline without its corners. The wide light lies along that one, so it has no edges.
  float round_ = dot(first, float4(1.0)) + dot(second, float4(0.55, 0.30, 0.12, 0.03));
  float edge = reach * (dot(first + second, float4(1.0)) + dot(u_w2, cos(n2 * turn))
    + dot(u_w3, cos(n3 * turn)) + dot(u_w4, cos(n4 * turn)) + dot(u_w5, cos(n5 * turn)));
  float climbs = -reach * (dot(u_w0 * n0, sin(n0 * turn)) + dot(u_w1 * n1, sin(n1 * turn)) + dot(u_w2 * n2, sin(n2 * turn))
    + dot(u_w3 * n3, sin(n3 * turn)) + dot(u_w4 * n4, sin(n4 * turn)) + dot(u_w5 * n5, sin(n5 * turn)));
  // The tip is a round rise while the strands turn, and comes to its point as they close.
  float blunt = 0.02 + 0.9 * (1.0 - u_burns); float from = sqrt(turn * turn + blunt * blunt);
  float tip = u_burns * u_burns * reach * 0.44 * exp((blunt - from) * 6.0);
  edge = max(edge + tip, 8.0); climbs -= tip * 6.0 * turn / from;
  // How far off the outline this is, straight across it and not along the ray from the middle.
  float lean = sqrt(1.0 + (climbs / edge) * (climbs / edge));
  float away = (r - edge) / lean;
  float apart = mix(4.8, 12.0, u_parted) * (1.0 + 0.10 * sin(u_t * 0.6));
  // Into a corner and into a flame's tip the strands draw together, and meet there.
  apart *= mix(1.0, 0.30, u_burns * smoothstep(0.35, 1.15, up)) / (1.0 + 0.55 * (lean - 1.0));
  float line = 0.0; float glow = 0.0;
  if (abs(away) < apart * 1.2 + 14.0) {
    for (int k = 0; k < 7; k++) {
      float n = float(k);
      float a = turn * 4.0 + n * 0.8976 + u_t * 0.30; float b = turn * 3.0 - u_t * 0.17 + n * 0.8976;
      float steep = apart * (4.0 * cos(a) + 0.54 * cos(b)) / edge / lean;
      float d = abs(away - apart * (sin(a) + 0.18 * sin(b))) / sqrt(1.0 + steep * steep);
      float near = 0.5 + 0.5 * cos(a);
      float runs = comet(turn / 6.28318 - u_t * 0.05 + n * 0.381, 3.0);
      line = max(line, ink(d, 0.85 + 0.35 * near) * (mix(0.30, 0.40, u_paper) + 0.32 * near + 0.55 * runs));
      glow += exp(-d * d / 10.0) * (0.05 + runs * 0.24);
    }
  }
  // Where the outline turns in sharply the rays crowd together, and so would the glow, and it would run on along them.
  glow *= (1.0 - smoothstep(apart + 2.0, apart + 9.0, abs(r - edge)) * smoothstep(1.02, 1.25, lean)) / (1.0 + 0.35 * (lean - 1.0));
  float wide = r - reach * round_;
  glow += 0.20 * exp(-wide * wide / 340.0) + 0.07 * (1.0 - smoothstep(-26.0, 2.0, wide));
  float2 lamp = v * float2(1.0 + u_burns * (0.5 + 1.3 * smoothstep(0.0, 50.0, -v.y)), v.y < 0.0 ? mix(1.0, 0.48, u_burns) : 1.0);
  glow += u_holds * 0.55 * exp(-dot(lamp, lamp) / 520.0);
  if (u_fold > 0.0) {
    float along = at.y / reach;
    float there = u_fold * smoothstep(-0.40, -0.28, along) * (1.0 - smoothstep(0.42, 0.56, along));
    line = max(line, ink(abs(at.x), 1.0) * 0.75 * there); glow += 0.16 * there * exp(-at.x * at.x / 60.0);
  }
  return lay(p, glow * fades * u_on, min(line, 1.0) * u_on);
}
`;

export const figureEffect = () => lineEffect('figure', FIGURE_SOURCE);
