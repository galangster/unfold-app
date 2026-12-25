/**
 * How each of the twenty doors opens. `move` takes its parts from shut (0) to
 * open (1); the parts are named in `scripts/doors/places.ts`, where the doors
 * are built.
 */
import type { ModelPart } from './model';
import { calm, mix, type Pose } from './space';

export type DoorPlace =
  | 'ark' | 'fold' | 'tent' | 'narrow' | 'beautiful' | 'courts' | 'garden' | 'sea' | 'tomb' | 'veil'
  | 'house' | 'prison' | 'ruin' | 'city' | 'pillars' | 'heaven' | 'ancient' | 'cave' | 'book' | 'stable';

type Poses = Record<string, Pose>;

export interface Opening {
  /** How far behind the wall's face the way in stands. */
  z: number;
  /** What the light on the floor comes through: its left and right edge and its height. */
  gap: (open: number) => readonly [number, number, number];
  move?: (parts: Poses, open: number, seconds: number, all: readonly ModelPart[]) => void;
  /** How much light comes round it while it is shut. */
  leak?: number;
  /** How much of that light is cut into bars. */
  bars?: (open: number) => number;
  /** How much of its light has come back, for a door that begins broken. */
  gain?: (open: number) => number;
  /** How high its threshold is. */
  floor?: number;
  /** How far up the way in stands, where it was built from the ground. */
  lifted?: number;
  /** The way in has no top of its own: it goes out between these heights. */
  fades?: readonly [number, number];
  /** Its way in is wider than its opening, so what is beside the opening is left out. */
  clips?: boolean;
}

/** When the nth of several parts has its turn. `over` is how long each takes, as a share of all of it. */
const turnOf = (open: number, index: number, count: number, over: number) => calm((open - (index / count) * (1 - over)) / over);
const SIDES = [['l', -1], ['r', 1]] as const;

/** Two leaves that swing: `far` in radians, away from the reader where it is above 0. */
const leaves = (far: number) => (parts: Poses, open: number) => {
  parts.l.ry = -far * open;
  parts.r.ry = far * open;
};
const between = (half: number, tall: number) => (open: number) => [-half * open, half * open, tall] as const;
const always = (half: number, tall: number) => () => [-half, half, tall] as const;

const HEAVEN = 1.86;
const PAGES = 9;
const RIBS = 7;

export const OPENINGS: Record<DoorPlace, Opening> = {
  ark: {
    z: -0.24,
    gap: (open) => [-0.62, 0.62, 2.05 * calm(open * 1.3)],
    move: ({ ramp }, open) => { ramp.rx = mix(0.17, Math.PI / 2 + 0.04, open); },
  },
  fold: {
    z: -0.16,
    gap: always(0.6, 2.3),
    bars: (open) => 1 - open,
    leak: 0.55,
    move: ({ gate }, open) => { gate.ry = -mix(0.1, 1.75, open); },
  },
  // Its cloths are folded by the shader.
  tent: { z: 0.1, gap: between(0.78, 2.6), leak: 0.5, clips: true },
  narrow: {
    z: -0.54,
    gap: (open) => [-0.4 * open - 0.02, 0.4 * open + 0.02, 3.7],
    clips: true,
    move: ({ l, r }, open) => {
      const apart = mix(0.035, 0.4, open);
      l.x = -apart;
      r.x = apart;
    },
  },
  beautiful: { z: -0.15, floor: 0.3, gap: between(0.74, 2.5), move: leaves(1.45) },
  courts: { z: -0.8, gap: between(0.65, 2.34), leak: 0.5, move: leaves(1.5) },
  garden: { z: -0.22, gap: between(0.75, 2.5), leak: 0.8, move: leaves(1.6) },
  sea: {
    z: -0.88,
    fades: [1.7, 3.3],
    gap: between(0.62, 3),
    clips: true,
    move: ({ l, r }, open, seconds) => {
      const apart = mix(0.015, 0.66, open);
      const swell = 0.006 * Math.sin(seconds * 0.6);
      l.x = -apart;
      r.x = apart;
      l.tall = 1 + swell;
      r.tall = 1 - swell;
    },
  },
  tomb: {
    z: -0.38,
    gap: (open) => [-0.7, mix(-0.62, 0.7, open), 1.98],
    move: ({ stone }, open) => {
      stone.x = mix(0.1, 1.62, open);
      stone.rz = -stone.x / 0.95;
    },
  },
  veil: {
    z: -0.14,
    floor: 0.1,
    gap: (open) => between(0.62, 3.3)(calm(open * 1.3 - 0.3)),
    clips: true,
  },
  house: {
    z: -0.39,
    floor: 0.33,
    lifted: 0.33,
    gap: (open) => [mix(0.5, -0.6, open), 0.6, 2.3],
    move: ({ leaf }, open) => { leaf.ry = mix(0.16, 1.72, open); },
  },
  prison: {
    z: -0.42,
    gap: always(0.68, 2.5),
    bars: (open) => 1 - open,
    leak: 0.62,
    move: (parts, open, seconds) => {
      leaves(1.9)(parts, open);
      const fallen = calm((open - 0.25) / 0.5);
      for (const [side, way] of SIDES) {
        const chain = parts[`c${side}`];
        chain.y = mix(2.15, 1.32, fallen);
        chain.rz = way * 0.04 * Math.sin(seconds * 0.8 + way) * (1 - fallen);
      }
    },
  },
  ruin: {
    z: -0.26,
    floor: 0.06,
    gap: always(0.72, 2.8),
    gain: (open) => 0.34 + 0.66 * calm(open * 1.25 - 0.2),
    leak: 0.34,
    move: (parts, open, _seconds, all) => {
      const stones = all.filter((part) => part.home);
      stones.forEach(({ name, home, fell }, index) => {
        if (!home || !fell) return;
        const share = turnOf(open, index, stones.length, 0.42);
        const at = (n: number, by = share) => mix(fell[n], home[n], by);
        const stone = parts[name];
        stone.x = at(0);
        stone.y = at(1) + Math.sin(share * Math.PI) * 0.35 + 0.06;
        stone.z = at(2, calm(share * 1.15));
        stone.rx = at(3);
        stone.ry = at(4);
        stone.rz = at(5);
      });
    },
  },
  city: { z: -0.39, gap: between(0.68, 2.4), move: leaves(-1.5) },
  pillars: {
    z: -0.3,
    floor: 0.22,
    gap: between(0.72, 3),
    bars: (open) => 0.7 * (1 - open),
    leak: 0.3,
    move: (parts, open) => {
      for (let i = 0; i < 7; i++) {
        const share = turnOf(open, i, 7, 0.5);
        const side = i < 4 ? -1 : 1;
        const slot = i < 4 ? i : 6 - i;
        const pillar = parts[`p${i}`];
        pillar.ry = mix(0.14, Math.PI / 2, calm(share * 1.7));
        pillar.x = mix(-0.96 + i * 0.32, side * (1.1 - slot * 0.115), calm(share * 1.7 - 0.7));
      }
    },
  },
  heaven: {
    z: -0.12,
    gap: between(1, 2.9),
    leak: 0.2,
    move: (parts, open, seconds) => {
      const left = 1 - open;
      const { r0, r1, r2 } = parts;
      r0.ry = 0.75 * left + 0.02 * Math.sin(seconds * 0.3);
      r1.rx = -0.85 * left;
      r1.ry = 0.2 * left;
      r2.rx = 0.35 * left;
      r2.ry = -0.55 * left;
      r2.rz = seconds * 0.03;
      for (let i = 0; i < 12; i++) {
        const a = (Math.PI * 2 * (i + 0.5)) / 12;
        const share = turnOf(open, i % 6, 6, 0.7);
        const blade = parts[`b${i}`];
        blade.x = Math.cos(a) * share * 1.12;
        blade.y = HEAVEN + Math.sin(a) * share * 1.12;
        blade.z = -0.02 * share;
        blade.size = Math.max(0.001, 1 - share);
      }
    },
  },
  ancient: {
    z: -0.3,
    gap: (open) => [-0.72, 0.72, 2.95 * calm(open)],
    leak: 0.05,
    move: (parts, open) => {
      for (let i = 0; i < 8; i++) {
        const y = i * 0.375 + mix(0.06, 0, open) + 2.95 * calm(open);
        const over = Math.max(0, y - 2.6);
        const bar = parts[`d${i}`];
        bar.y = Math.min(y, 2.6);
        bar.z = -0.02 - Math.min(0.35, over * 0.14);
        bar.size = over < 2.9 ? 1 : 0;
      }
    },
  },
  cave: {
    z: -1.1,
    fades: [1.5, 2.9],
    gap: (open) => [-0.55 * open - 0.06, 0.55 * open + 0.06, 2.4],
    leak: 0.4,
    clips: true,
    move: (parts, open) => {
      for (let i = 0; i < RIBS; i++) {
        const apart = (0.06 + 0.1 * i) * turnOf(open, RIBS - 1 - i, RIBS, 0.6);
        parts[`l${i}`].x = -apart;
        parts[`r${i}`].x = apart;
      }
    },
  },
  book: {
    z: -0.12,
    floor: 0.1,
    gap: between(0.9, 2.9),
    leak: 0.1,
    move: (parts, open, seconds) => {
      for (const [side, way] of SIDES) {
        parts[`${side}c`].ry = way * mix(0.1, 2.05, calm(open * 1.25));
        for (let i = 0; i < PAGES; i++) {
          const share = calm((open - 0.05 - i * 0.045) / 0.55);
          parts[`${side}${i}`].ry = way * (mix(0.085 - i * 0.008, 1.92 - i * 0.085, share) + 0.012 * Math.sin(seconds * 0.7 + i) * share);
        }
      }
    },
  },
  stable: {
    z: 0.18,
    gap: (open) => [mix(0.7, -0.7, open), 0.72, 2.3],
    move: ({ t, b }, open) => {
      t.ry = -mix(0.16, 1.95, calm(open * 1.35));
      b.ry = -mix(0.04, 1.85, calm(open * 1.35 - 0.35));
    },
  },
};
