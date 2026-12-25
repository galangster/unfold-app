/**
 * The tower the doors belong to. It has four sides, and a door on the side
 * that faces the reader. However many doors there are, the next one is always
 * just round the corner.
 */
import * as THREE from 'three';
import { HALF } from '../../src/lib/doors/space';
import { arch, type Kit } from './kit';

const TALL = 4.16;
const SIDES = [0, 1, 2, 3].map((side) => (side * Math.PI) / 2);
const CORNERS = [-1, 1].flatMap((x) => [-1, 1].map((z) => [x, z] as const));

/** Returns its lit windows, as triangles. */
export function tower(k: Kit): number[] {
  const lit: number[] = [];
  const window = (half: number, tall: number, x: number, y: number, z: number, turn: number) => {
    const pane = new THREE.ShapeGeometry(arch(half, tall), 12).translate(x, y, z).rotateY(turn).toNonIndexed();
    lit.push(...pane.getAttribute('position').array);
    const outline: [number, number][] = [[-half, 0]];
    for (let i = 0; i <= 15; i++) {
      const a = Math.PI * (1 - i / 15);
      outline.push([Math.cos(a) * half, tall - half + Math.sin(a) * half]);
    }
    outline.push([half, 0]);
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
    k.thread(
      outline.map(([u, v]) => [(u + x) * cos + (z + 0.004) * sin, y + v, -(u + x) * sin + (z + 0.004) * cos]),
      { weight: 0.9 },
    );
  };

  k.box(HALF * 2, TALL, HALF * 2, 0, 0, 0, { tone: 0.62, weight: 1.35 });
  for (const [x, z] of CORNERS) {
    k.box(0.26, TALL, 0.26, x * (HALF - 0.06), 0, z * (HALF - 0.06), { tone: 0.9, weight: 0.8 });
    k.box(0.4, 0.16, 0.4, x * (HALF - 0.06), 0, z * (HALF - 0.06));
  }
  k.box(HALF * 2 + 0.3, 0.1, HALF * 2 + 0.3, 0, TALL, 0, { tone: 0.95 });
  k.box(HALF * 2 + 0.52, 0.12, HALF * 2 + 0.52, 0, TALL + 0.1, 0, { tone: 1.05, weight: 1.2 });

  // Above, it goes on in smaller storeys, each with its own small lit openings.
  const second = { y: TALL + 0.22, half: 1.36, tall: 0.92 };
  k.box(second.half * 2, second.tall, second.half * 2, 0, second.y, 0, { tone: 0.8, weight: 1.1 });
  for (const turn of SIDES) for (let i = -2; i <= 2; i++) window(0.13, 0.56, i * 0.48, second.y + 0.15, second.half + 0.006, turn);
  k.box(second.half * 2 + 0.24, 0.1, second.half * 2 + 0.24, 0, second.y + second.tall, 0, { tone: 1.05, weight: 1.1 });

  const third = { y: second.y + second.tall + 0.1, half: 0.78, tall: 0.74 };
  k.box(third.half * 2, third.tall, third.half * 2, 0, third.y, 0, { tone: 0.85 });
  for (const turn of SIDES) window(0.2, 0.54, 0, third.y + 0.08, third.half + 0.006, turn);
  k.box(third.half * 2 + 0.2, 0.08, third.half * 2 + 0.2, 0, third.y + third.tall, 0, { tone: 1.05 });
  for (const [x, z] of CORNERS) {
    const spire = new THREE.ConeGeometry(0.12, 0.42, 4).rotateY(Math.PI / 4);
    k.add(spire.translate(x * (second.half - 0.06), third.y + 0.21, z * (second.half - 0.06)), { tone: 1.2, weight: 0.8 });
  }

  const roof = third.y + third.tall + 0.08;
  const curve = Array.from({ length: 15 }, (_, i) => {
    const a = ((i / 14) * Math.PI) / 2;
    return new THREE.Vector2(Math.max(0.0001, Math.cos(a) * 0.66), roof + Math.sin(a) * 0.74);
  });
  k.add(new THREE.LatheGeometry(curve, 40), { edge: 0, tone: 1.15 });
  for (let i = 0; i < 12; i++) {
    const turn = (i / 12) * Math.PI * 2;
    k.thread(
      curve.map((p) => [Math.cos(turn) * p.x, p.y, Math.sin(turn) * p.x]),
      { weight: 0.6 },
    );
  }
  k.rod(
    [
      [0, roof + 0.7, 0],
      [0, roof + 1.06, 0],
    ],
    0.022,
    { tone: 1.6 },
  );
  return lit;
}
