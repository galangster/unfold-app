/**
 * What the doors are built from: solids, and the thin lines along their edges.
 * Runs only when `bun scripts/doors/bake.ts` does; the app reads what it wrote.
 */
import * as THREE from 'three';

type Point = readonly [number, number, number];
type Flat = readonly [number, number];

/** What a surface is made of. `door-shaders.ts` draws the same numbers. */
const MADE_OF = { none: 0, stone: 1, wood: 2, strands: 3, water: 4, rock: 5 } as const;

interface Look {
  /** The part that moves by itself. Left out, it stands still. */
  part?: string;
  of?: keyof typeof MADE_OF;
  /** How light it is. */
  tone?: number;
  /** Edges sharper than this get a line (degrees). 0 for none. */
  edge?: number;
  /** How wide its lines are. */
  weight?: number;
}
interface BoxLook extends Look {
  rx?: number;
  ry?: number;
  rz?: number;
  mid?: boolean;
}
interface ExtrudeLook extends Look {
  segments?: number;
  move?: Point;
}
interface RodLook extends Look {
  steps?: number;
  round?: number;
}

export interface Solid {
  positions: ArrayLike<number>;
  normals: ArrayLike<number>;
  of: number;
  tone: number;
  part: number;
}
export interface Line {
  from: Point;
  to: Point;
  weight: number;
  part: number;
}
export interface Part {
  name: string;
  at: Point;
  home?: readonly number[];
  fell?: readonly number[];
}
/** One cloth: a flat grid here, which the shader folds. */
export interface Cloth {
  kind: number;
  across: number;
  down: number;
  tone: number;
}

const v = (p: Point) => new THREE.Vector3(...p);

export class Kit {
  parts: Part[] = [{ name: 'still', at: [0, 0, 0] }];
  solids: Solid[] = [];
  lines: Line[] = [];
  cloths: Cloth[] = [];

  part(name: string, x = 0, y = 0, z = 0) {
    this.parts.push({ name, at: [x, y, z] });
  }

  /** A stone that has fallen: where it belongs and where it lies, each as a place and a turn. */
  stone(name: string, home: number[], fell: number[]) {
    this.parts.push({ name, at: [0, 0, 0], home, fell });
  }

  private index(name = 'still') {
    const at = this.parts.findIndex((part) => part.name === name);
    if (at < 0) throw new Error(`No part called ${name}`);
    return at;
  }

  add(shape: THREE.BufferGeometry, { part, of = 'none', tone = 1, edge = 24, weight = 1 }: Look = {}) {
    const index = this.index(part);
    if (edge) {
      const ends = new THREE.EdgesGeometry(shape, edge).getAttribute('position').array;
      for (let i = 0; i < ends.length; i += 6) {
        this.lines.push({ from: [ends[i], ends[i + 1], ends[i + 2]], to: [ends[i + 3], ends[i + 4], ends[i + 5]], weight, part: index });
      }
    }
    const loose = shape.index ? shape.toNonIndexed() : shape;
    this.solids.push({ positions: loose.getAttribute('position').array, normals: loose.getAttribute('normal').array, of: MADE_OF[of], tone, part: index });
  }

  box(width: number, height: number, deep: number, x: number, y: number, z: number, look: BoxLook = {}) {
    const shape = new THREE.BoxGeometry(width, height, deep);
    if (look.ry) shape.rotateY(look.ry);
    if (look.rx) shape.rotateX(look.rx);
    if (look.rz) shape.rotateZ(look.rz);
    this.add(shape.translate(x, y + (look.mid ? 0 : height / 2), z), look);
  }

  extrude(outline: THREE.Shape, deep: number, z: number, look: ExtrudeLook = {}) {
    const shape = new THREE.ExtrudeGeometry(outline, { depth: deep, bevelEnabled: false, curveSegments: look.segments ?? 22 });
    if (look.move) shape.translate(...look.move);
    this.add(shape.translate(0, 0, z), look);
  }

  rod(points: Point[], radius: number, look: RodLook = {}) {
    const straight = points.length === 2;
    const along = straight ? new THREE.LineCurve3(v(points[0]), v(points[1])) : new THREE.CatmullRomCurve3(points.map(v));
    this.add(new THREE.TubeGeometry(along, look.steps ?? (straight ? 1 : 22), radius, look.round ?? 7, false), { edge: 0, ...look });
  }

  /** A thin bright line in space. */
  thread(points: Point[], { part, weight = 1 }: Look = {}) {
    const index = this.index(part);
    for (let i = 1; i < points.length; i++) this.lines.push({ from: points[i - 1], to: points[i], weight, part: index });
  }
}

export const rect = (x0: number, y0: number, x1: number, y1: number) =>
  poly([
    [x0, y0],
    [x1, y0],
    [x1, y1],
    [x0, y1],
  ]);

export function poly(points: readonly Flat[]) {
  const shape = new THREE.Shape();
  points.forEach(([x, y], i) => (i ? shape.lineTo(x, y) : shape.moveTo(x, y)));
  shape.closePath();
  return shape;
}

export function arch<T extends THREE.Path = THREE.Shape>(half: number, tall: number, Kind: new () => T = THREE.Shape as unknown as new () => T) {
  const shape = new Kind();
  shape.moveTo(-half, 0);
  shape.lineTo(-half, tall - half);
  shape.absarc(0, tall - half, half, Math.PI, 0, true);
  shape.lineTo(half, 0);
  shape.closePath();
  return shape;
}

/** Half of an arched leaf, from its hinge at 0 inward. */
export function halfArch(half: number, tall: number, way: number) {
  const points: Flat[] = [
    [0, 0],
    [way * half, 0],
    [way * half, tall],
  ];
  for (let i = 1; i <= 18; i++) {
    const a = (Math.PI / 2) * (1 - i / 18);
    points.push([way * (half - Math.cos(a) * half), tall - half + Math.sin(a) * half]);
  }
  return poly(points);
}

export function wedge(inner: number, outer: number, from: number, to: number, x: number, y: number) {
  const shape = new THREE.Shape();
  shape.moveTo(x + Math.cos(from) * inner, y + Math.sin(from) * inner);
  shape.absarc(x, y, outer, from, to, false);
  shape.absarc(x, y, inner, to, from, true);
  shape.closePath();
  return shape;
}

export function holed(outer: THREE.Shape, hole: THREE.Path) {
  outer.holes.push(hole);
  return outer;
}
