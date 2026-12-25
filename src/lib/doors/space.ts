/** Places, turns and lenses for the tower and its doors, as plain numbers. One unit is about a man's stride; y is up, z is toward the reader. */

/** Half the width of the tower, so each of its walls stands this far from its middle. */
export const HALF = 1.86;

export const mix = (from: number, to: number, share: number) => from + (to - from) * share;
export const within = (value: number, low = 0, high = 1) => Math.min(high, Math.max(low, value));
/** Leaves at rest and arrives at rest. */
export const calm = (share: number) => {
  const x = within(share);
  return x * x * x * (x * (x * 6 - 15) + 10);
};

/** Where one moving part of a door is: its place, its turn (radians, x then y then z) and its size. */
export interface Pose {
  x: number; y: number; z: number;
  rx: number; ry: number; rz: number;
  size: number;
  /** Taller or shorter than it was built. */
  tall: number;
}

export const poseAt = ([x, y, z]: readonly number[]): Pose => ({ x, y, z, rx: 0, ry: 0, rz: 0, size: 1, tall: 1 });

/** Writes a pose into a list of matrices, column by column as the graphics chip takes them. */
export function writePose(out: Float32Array, index: number, pose: Pose): void {
  const o = index * 16;
  const [a, b] = [Math.cos(pose.rx), Math.sin(pose.rx)];
  const [c, d] = [Math.cos(pose.ry), Math.sin(pose.ry)];
  const [e, f] = [Math.cos(pose.rz), Math.sin(pose.rz)];
  const across = pose.size;
  const up = pose.size * pose.tall;
  out[o] = c * e * across;
  out[o + 1] = (a * f + b * e * d) * across;
  out[o + 2] = (b * f - a * e * d) * across;
  out[o + 3] = 0;
  out[o + 4] = -c * f * up;
  out[o + 5] = (a * e - b * f * d) * up;
  out[o + 6] = (b * e + a * f * d) * up;
  out[o + 7] = 0;
  out[o + 8] = d * across;
  out[o + 9] = -b * c * across;
  out[o + 10] = a * c * across;
  out[o + 11] = 0;
  out[o + 12] = pose.x;
  out[o + 13] = pose.y;
  out[o + 14] = pose.z;
  out[o + 15] = 1;
}

/** Something that stands on the ground, turned about the upright line through it. `deep` flattens it against the wall behind. */
export function writeStanding(out: Float32Array, x: number, z: number, turn: number, deep = 1): void {
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  out.set([cos, 0, -sin, 0, 0, 1, 0, 0, sin * deep, 0, cos * deep, 0, x, 0, z, 1]);
}

export interface Lens {
  /** The edges of what it sees, at the nearest distance. */
  left: number; right: number; top: number; bottom: number;
  near: number;
  far: number;
  /** Where it stands. It never tilts, so the horizon stays where the land has it. */
  y: number;
  z: number;
}

/** From the world to the screen, for a lens that looks straight ahead. */
export function writeLens(out: Float32Array, { left, right, top, bottom, near, far, y, z }: Lens): void {
  const wide = right - left;
  const tall = top - bottom;
  const a = (right + left) / wide;
  const b = (top + bottom) / tall;
  const c = -(far + near) / (far - near);
  const d = (-2 * far * near) / (far - near);
  const sx = (2 * near) / wide;
  const sy = (2 * near) / tall;
  out.set([sx, 0, 0, 0, 0, sy, 0, 0, a, b, c, -1, -a * z, -sy * y - b * z, -c * z + d, z]);
}
