/**
 * Twenty doorways out of the Bible. x is across, y is up, z is toward the
 * reader; the way in is at x = 0. Each function builds one door as it stands
 * shut and returns the shape of its way in. How each one opens is in
 * `src/lib/doors/openings.ts`, by the names of the parts here.
 */
import * as THREE from 'three';
import type { DoorPlace } from '../../src/lib/doors/openings';
import { arch, halfArch, holed, type Kit, poly, rect, wedge } from './kit';

const P = Math.PI;
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
/** The same scattered number for the same n, every time. */
const rnd = (n: number) => {
  const s = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return s - Math.floor(s);
};

const steps = (k: Kit, n: number, w: number, d: number, z: number, h: number) => {
  for (let i = 0; i < n; i++) k.box(w + (n - 1 - i) * 0.34, h, d + (n - 1 - i) * 0.42, 0, i * h, z + (n - 1 - i) * 0.21, { tone: 1.1 });
};
const column = (k: Kit, x: number, y: number, z: number, h: number, r: number) => {
  k.add(new THREE.CylinderGeometry(r * 0.86, r, h, 18, 1).translate(x, y + h / 2, z), { edge: 0, tone: 1.05 });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * P * 2 + 0.13;
    k.thread(
      [
        [x + Math.sin(a) * r, y, z + Math.cos(a) * r],
        [x + Math.sin(a) * r * 0.86, y + h, z + Math.cos(a) * r * 0.86],
      ],
      { weight: 0.55 },
    );
  }
  k.box(r * 2.7, 0.1, r * 2.7, x, y + h, z);
  k.box(r * 2.3, 0.08, r * 2.3, x, y + h - 0.1, z);
  k.box(r * 2.7, 0.12, r * 2.7, x, y - 0.001, z);
};

export const PLACES: Record<DoorPlace, (k: Kit) => THREE.Shape> = {
  // The ark. Its side is a door that comes down as a ramp.
  ark(k) {
    const n = 14,
      h = 3.5 / n,
      w = (y) => 1.12 + 0.52 * Math.sin(clamp(y / 3.5) * 1.75),
      z = (y) => 0.4 * Math.sin((y / 3.5) * 1.9 + 0.1);
    for (let i = 0; i < n; i++) {
      const y = i * h,
        W = w(y + h / 2),
        tilt = ((-0.4 * 1.9) / 3.5) * Math.cos(((y + h / 2) / 3.5) * 1.9 + 0.1),
        o = { rx: -tilt, tone: 0.95 + 0.3 * rnd(i) };
      const Z = z(y + h / 2) - 0.1;
      if (y < 2.05) for (const s of [-1, 1]) k.box(W - 0.68, h * 0.96, 0.3, (s * (0.68 + W)) / 2, y, Z, o);
      else k.box(W * 2, h * 0.96, 0.3, 0, y, Z, o);
    }
    for (const x of [-1.02, 1.02])
      for (let i = 0; i < 6; i++) k.box(0.09, 0.46, 0.1, x, 0.1 + i * 0.56, z(0.35 + i * 0.56) + 0.06, { rx: 0.22 * Math.cos(((0.35 + i * 0.56) / 3.5) * 1.9), tone: 1.2 });
    k.box(1.62, 0.12, 0.5, 0, 2.05, z(2.05) - 0.03, { tone: 1.3 });
    k.box(1.9, 0.1, 1.0, 0, 3.5, 0.1);
    k.extrude(
      poly([
        [-1.0, 0],
        [1.0, 0],
        [0, 0.52],
      ]),
      0.7,
      -0.25,
      { move: [0, 3.6, 0], of: 'wood' },
    );
    k.part('ramp', 0, 0.06, 0.2);
    for (let i = 0; i < 5; i++) k.box(0.262, 2.0, 0.09, -0.528 + i * 0.264, 0, 0, { part: 'ramp', of: 'wood', tone: 1.1 });
    for (let i = 0; i < 5; i++) k.box(1.28, 0.07, 0.06, 0, 0.22 + i * 0.39, 0.07, { part: 'ramp', tone: 1.3 });
    for (const s of [-1, 1])
      k.thread(
        [
          [s * 0.6, 1.9, 0.04],
          [s * 0.66, 1.95, -0.05],
        ],
        { part: 'ramp' },
      );

    return rect(-0.68, 0, 0.68, 2.05);
  },

  // The sheepfold: a wall laid by hand, curved round the flock, and a gate of poles.
  fold(k) {
    const R = 2.3,
      cz = -R + 0.1,
      put = (a, y, wa, h, d, j) => {
        const g = new THREE.BoxGeometry(wa * R * 0.95, h * 0.94, d, 2, 2, 1),
          p = g.getAttribute('position');
        for (let i = 0; i < p.count; i++) {
          const e = (Math.abs(p.getX(i)) > wa * R * 0.4 ? 1 : 0) + (Math.abs(p.getY(i)) > h * 0.4 ? 1 : 0);
          if (e > 1) {
            p.setX(i, p.getX(i) * 0.93);
            p.setY(i, p.getY(i) * 0.88);
          }
        }
        g.computeVertexNormals();
        g.rotateY(a);
        g.translate(Math.sin(a) * R, y + h / 2, cz + Math.cos(a) * R + (rnd(j) - 0.5) * 0.06);
        k.add(g, { edge: 34, tone: 0.8 + rnd(j * 3) * 0.55 });
      };
    let j = 0;
    for (let r = 0; r < 10; r++) {
      const h = 0.235,
        y = r * h;
      for (const s of [-1, 1]) {
        let a = 0.275;
        while (a < 0.8 - r * 0.018) {
          const w = 0.09 + rnd(++j) * 0.11;
          put(s * (a + w / 2), y, w, h, 0.46 + rnd(j) * 0.1, j);
          a += w;
        }
      }
    }
    k.box(1.86, 0.24, 0.52, 0, 2.35, 0.08, { of: 'wood', tone: 1.25 });
    for (let i = 0; i < 9; i++)
      k.rod(
        [
          [-1.35 + i * 0.3, 2.62, 0.12],
          [-1.2 + i * 0.3, 2.82 + 0.09 * rnd(i), 0.05],
          [-0.95 + i * 0.29, 2.66 + 0.16 * rnd(i + 5), 0.12],
        ],
        0.018,
        { tone: 1.4, round: 5 },
      );
    k.part('gate', -0.6, 0, 0.12);
    for (let i = 0; i < 5; i++) k.add(new THREE.CylinderGeometry(0.036, 0.042, 1.16, 9).rotateZ(P / 2).translate(0.6, 0.28 + i * 0.36, 0), { part: 'gate', edge: 0, tone: 1.4 });
    for (const x of [0.05, 1.15]) k.box(0.09, 1.98, 0.09, x, 0.08, 0, { part: 'gate', tone: 1.3 });
    k.rod(
      [
        [0.07, 0.22, 0.05],
        [1.13, 1.82, 0.05],
      ],
      0.034,
      { part: 'gate', tone: 1.4 },
    );
    for (let i = 0; i < 5; i++)
      k.thread(
        [
          [0.05, 0.28 + i * 0.36, 0.04],
          [1.15, 0.28 + i * 0.36, 0.04],
        ],
        { part: 'gate' },
      );

    return rect(-0.64, 0, 0.64, 2.35);
  },

  // Abraham's tent in the heat of the day.
  tent(k) {
    k.cloths.push({ kind: 0, across: 40, down: 8, tone: 1.35 }, { kind: 1, across: 66, down: 26, tone: 1.1 }, { kind: 2, across: 66, down: 26, tone: 1.1 });
    k.rod(
      [
        [0, 3.1, 0.5],
        [0, 3.55, 0.5],
      ],
      0.03,
      { tone: 1.6 },
    );
    for (const s of [-1, 1]) {
      k.rod(
        [
          [s * 1.68, 0, 0.38],
          [s * 1.7, 2.12, 0.38],
        ],
        0.035,
        { tone: 1.6 },
      );
      k.thread(
        [
          [s * 1.75, 1.95, 0.42],
          [s * 2.45, 0, 1.05],
        ],
        { weight: 0.8 },
      );
      k.thread(
        [
          [s * 1.75, 1.95, 0.1],
          [s * 2.6, 0, 0.1],
        ],
        { weight: 0.6 },
      );
      k.box(0.06, 0.16, 0.06, s * 2.45, 0, 1.05);
      k.thread(
        [
          [0, 3.5, 0.5],
          [s * 1.75, 1.95, 0.42],
        ],
        { weight: 0.5 },
      );
    }
    const w = poly([
      [-1.5, 0],
      [1.5, 0],
      [1.5, 1.95],
      [0.6, 2.38],
      [0.2, 2.8],
      [0, 3.1],
      [-0.2, 2.8],
      [-0.6, 2.38],
      [-1.5, 1.95],
    ]);

    return w;
  },

  // The small gate: two great stones, and a way between them.
  narrow(k) {
    for (const [n, s] of [
      ['l', -1],
      ['r', 1],
    ]) {
      k.part(n);
      const f = poly([
        [s * 0.03, 0],
        [s * 1.22, 0],
        [s * 1.02, 3.95],
        [s * 0.03, 3.72],
      ]);
      k.extrude(f, 1.0, -0.55, { part: n, of: 'strands', tone: 1.05, weight: 1.25 });
      k.extrude(
        poly([
          [s * 0.03, 0],
          [s * 1.42, 0],
          [s * 1.38, 0.3],
          [s * 0.03, 0.3],
        ]),
        1.3,
        -0.7,
        { part: n, tone: 1.1 },
      );
    }

    return rect(-0.9, 0, 0.9, 3.7);
  },

  // The temple gate called Beautiful.
  beautiful(k) {
    steps(k, 3, 2.5, 1.0, 0.2, 0.1);
    const y = 0.3;
    for (const s of [-1, 1]) {
      column(k, s * 1.18, y, 0.34, 2.42, 0.165);
      column(k, s * 1.18, y, -0.18, 2.42, 0.15);
    }
    k.box(2.95, 0.2, 1.0, 0, y + 2.52, 0.08, { tone: 1.1 });
    k.box(3.1, 0.07, 1.1, 0, y + 2.72, 0.08);
    k.extrude(
      poly([
        [-1.52, 0],
        [1.52, 0],
        [0, 0.6],
      ]),
      0.92,
      -0.38,
      { move: [0, y + 2.79, 0], tone: 1.05, weight: 1.2 },
    );
    k.extrude(
      poly([
        [-1.16, 0.07],
        [1.16, 0.07],
        [0, 0.48],
      ]),
      0.04,
      0.54,
      { move: [0, y + 2.79, 0], tone: 1.5 },
    );
    for (let i = 0; i < 21; i++) k.box(0.055, 0.1, 0.05, -1.35 + i * 0.135, y + 2.57, 0.6, { tone: 1.4, weight: 0.7 });
    k.extrude(holed(rect(-1.0, 0, 1.0, 2.52), rect(-0.76, 0, 0.76, 2.26)), 0.22, -0.16, { move: [0, y, 0], tone: 1.1 });
    for (const [n, s] of [
      ['l', -1],
      ['r', 1],
    ]) {
      k.part(n, s * 0.76, y, -0.06);
      const w = 0.755,
        c = (-s * w) / 2;
      k.box(w, 2.25, 0.08, c, 0, 0, { part: n, tone: 1.15 });
      for (let r = 0; r < 5; r++)
        for (let q = 0; q < 2; q++) {
          const X = c + (q - 0.5) * 0.35,
            Y = 0.1 + r * 0.425;
          for (let m = 0; m < 3; m++) k.box(0.3 - m * 0.085, 0.37 - m * 0.085, 0.035, X, Y + m * 0.0425, 0.055 + m * 0.022, { part: n, tone: 1.1 + m * 0.25, weight: 0.8 });
          k.add(new THREE.OctahedronGeometry(0.045).translate(X, Y + 0.185, 0.13), { part: n, tone: 2 });
        }
    }

    return rect(-0.76, y, 0.76, y + 2.26);
  },

  // Gate after gate, and the courts beyond. The lattice folds back.
  courts(k) {
    const N = 5;
    for (let i = 0; i < N; i++) {
      const h = 1.42 - i * 0.155,
        t = 3.45 - i * 0.24,
        z = 0.95 - i * 0.42;
      k.extrude(holed(arch(h, t), arch(h - 0.15, t - 0.15, THREE.Path)), 0.2, z, { tone: 1.15 - i * 0.06, of: i % 2 ? 'stone' : 'none', weight: 1.1 });
    }
    const half = 0.65,
      tall = 2.34;
    for (const [n, s] of [
      ['l', -1],
      ['r', 1],
    ]) {
      k.part(n, s * half, 0, -0.7);
      const fr = halfArch(half, tall, -s);
      k.extrude(fr, 0.012, -0.03, { part: n, tone: 0.35, edge: 30, weight: 1.3 });
      const on = (x, y) => x > 0.01 && x < half - 0.005 && y > 0 && (y < tall - half || Math.hypot(half - x, y - tall + half) < half);
      const g = 0.21;
      for (let a = -14; a < 26; a++)
        for (const m of [1, -1]) {
          let from = null,
            last = null;
          for (let q = 0; q <= 70; q++) {
            const x = (q / 70) * half,
              y = a * g + m * x,
              ok = on(x, y);
            if (ok) {
              if (!from) from = [x, y];
              last = [x, y];
            }
          }
          if (from && last !== from) {
            const L = Math.hypot(last[0] - from[0], last[1] - from[1]);
            if (L > 0.04)
              k.box(L, 0.022, 0.03, (-s * (from[0] + last[0])) / 2, (from[1] + last[1]) / 2, 0, {
                part: n,
                mid: true,
                rz: Math.atan2(last[1] - from[1], -s * (last[0] - from[0])),
                tone: 1.6,
                weight: 0.6,
              });
          }
        }
      k.box(0.05, tall - 0.03, 0.06, -s * (half - 0.03), 0, 0, { part: n, tone: 1.4 });
      k.box(half, 0.08, 0.06, (-s * half) / 2, 0, 0, { part: n, tone: 1.4 });
    }

    return arch(half, tall);
  },

  // The garden across the valley: two olive trees that have grown together over a gate.
  garden(k) {
    let j = 3;
    const leaf = (x, y, z, a, s) => {
      const g = new THREE.BufferGeometry(),
        c = Math.cos(a) * s,
        d = Math.sin(a) * s,
        w = s * 0.22;
      g.setAttribute(
        'position',
        new THREE.BufferAttribute(new Float32Array([0, 0, 0, c * 0.5 - d * 0.22, d * 0.5 + c * 0.22, w, c, d, 0, 0, 0, 0, c, d, 0, c * 0.5 + d * 0.22, d * 0.5 - c * 0.22, w]), 3),
      );
      g.computeVertexNormals();
      k.add(g.translate(x, y, z), { edge: 1, weight: 0.55, tone: 1.9 });
    };
    for (const s of [-1, 1]) {
      for (let q = 0; q < 6; q++) {
        const a = (q / 6) * P * 2,
          tw = (v) => a + v * 3.2 * s,
          r = (v) => 0.235 - 0.12 * v + 0.16 * Math.pow(1 - v, 6);
        k.rod(
          Array.from({ length: 9 }, (_, i) => {
            const v = i / 8,
              lean = 1.1 + 0.1 * Math.sin(v * 4 + s) - 0.92 * Math.pow(v, 2.4);
            return [s * lean + Math.cos(tw(v)) * r(v), v * 2.95 - 0.18 * Math.pow(v, 5), Math.sin(tw(v)) * r(v)];
          }),
          0.1 - 0.015 * (q % 2),
          { tone: 1.15, steps: 34, round: 8 },
        );
        k.thread(
          Array.from({ length: 33 }, (_, i) => {
            const v = i / 32,
              lean = 1.1 + 0.1 * Math.sin(v * 4 + s) - 0.92 * Math.pow(v, 2.4),
              R = r(v) + 0.1;
            return [s * lean + Math.cos(tw(v)) * R, v * 2.95 - 0.18 * Math.pow(v, 5), Math.sin(tw(v)) * R];
          }),
          { weight: 0.9 },
        );
      }
      for (let b = 0; b < 15; b++) {
        const v = 0.5 + 0.5 * rnd(++j),
          lean = 1.1 - 0.92 * Math.pow(v, 2.4),
          x0 = s * lean,
          y0 = v * 2.95,
          dx = (rnd(j * 2) - 0.38) * 1.5 * s,
          dy = 0.25 + 0.75 * rnd(j * 3),
          dz = (rnd(j * 5) - 0.5) * 1.0,
          at = (q) => [x0 + dx * q, y0 + dy * q - 0.22 * q * q, dz * q];
        k.rod([at(0), at(0.5), at(1)], 0.017, { tone: 1.3, round: 5, steps: 8 });
        for (let l = 0; l < 11; l++) {
          const q = 0.25 + (0.75 * l) / 10,
            p = at(q),
            a = Math.atan2(dy, dx) + (l % 2 ? 1 : -1) * (0.6 + 0.5 * rnd(j + l));
          leaf(p[0], p[1], p[2], a, 0.15 + 0.08 * rnd(j * l + 1));
        }
      }
    }
    for (const [n, s] of [
      ['l', -1],
      ['r', 1],
    ]) {
      k.part(n, s * 0.72, 0, 0.02);
      for (let i = 0; i < 5; i++) {
        const h = 1.12 + 0.3 * Math.sin((((i + 0.5) / 5) * P) / 2);
        k.extrude(
          poly([
            [-0.055, 0],
            [0.055, 0],
            [0.055, h],
            [0, h + 0.08],
            [-0.055, h],
          ]),
          0.05,
          0,
          { part: n, move: [-s * (0.075 + i * 0.14), 0, 0], tone: 1.2 },
        );
      }
      for (const y of [0.25, 0.85]) k.box(0.7, 0.07, 0.05, -s * 0.35, y, -0.05, { part: n, tone: 1.2 });
    }

    return arch(0.8, 2.72);
  },

  // The sea, standing on the right and on the left.
  sea(k) {
    const seam = (y) => 0.17 * Math.sin(y * 1.75 + 0.5) * (0.4 + y * 0.25);
    for (const [n, s] of [
      ['l', -1],
      ['r', 1],
    ]) {
      k.part(n);
      for (let d = 0; d < 4; d++) {
        const pts = [],
          q = 1 - d * 0.06,
          z = 0.55 - d * 0.36,
          H = 3.35 + (s > 0 ? 0.0 : 0.16);
        for (let i = 0; i <= 26; i++) {
          const y = (i / 26) * H;
          pts.push([seam(y) + s * d * 0.04, y * q]);
        }
        const top = seam(H);
        for (let i = 1; i <= 34; i++) {
          const a = i / 34;
          pts.push([top + s * (1.72 * Math.pow(a, 0.86) - 0.16 * Math.sin(a * P) * (1 - a)), (H + 0.22 * Math.sin(a * P * 1.2) * Math.pow(1 - a, 2) - H * Math.pow(a, 2.1)) * q]);
        }
        k.extrude(poly(pts), 0.34, z - 0.34, { part: n, of: d ? 'strands' : 'water', tone: 1.2 - d * 0.12, edge: 40, weight: d ? 0.6 : 1.3 });
        k.thread(
          pts.map(([x, y]) => [x, y, z + 0.002]),
          { part: n, weight: d ? 0.8 : 1.5 },
        );
      }
    }

    return poly([
      [-1.0, 0],
      [1.0, 0],
      [0.95, 3.4],
      [-0.95, 3.4],
    ]);
  },

  // The tomb, and the stone that was very large.
  tomb(k) {
    const hill = (w, h, seed, cut) => {
      const p = [];
      for (let i = 0; i <= 40; i++) {
        const a = P - (i / 40) * P;
        p.push([Math.cos(a) * w * (1 + 0.035 * Math.sin(a * 7 + seed)), Math.pow(Math.sin(a), 0.62) * h * (1 + 0.03 * Math.sin(a * 5 + seed * 2))]);
      }
      if (cut) {
        p.push([0.7, 0]);
        for (let i = 0; i <= 26; i++) {
          const a = (i / 26) * P;
          p.push([Math.cos(a) * 0.7, 1.28 + Math.sin(a) * 0.7]);
        }
        p.push([-0.7, 0]);
      }
      return poly(p);
    };
    for (let i = 0; i < 6; i++) {
      const o = hill(1.78 - i * 0.1, 3.1 - i * 0.16, i, i < 3);
      k.extrude(o, 0.24, 0.12 - i * 0.26, { of: 'rock', tone: 1.15 - i * 0.1, edge: 40, weight: i ? 0.8 : 1.2, segments: 26 });
    }
    k.box(3.4, 0.14, 0.62, 0.4, 0, 0.42, { tone: 1.1 });
    k.box(3.4, 0.08, 0.1, 0.4, 0.14, 0.7, { tone: 1.2 });
    k.part('stone', 0, 1.05, 0.4);
    const c = new THREE.CylinderGeometry(0.95, 0.95, 0.26, 56).rotateX(P / 2);
    k.add(c, { part: 'stone', tone: 1.2, weight: 1.4 });
    for (const r of [0.8, 0.62, 0.42, 0.2])
      k.thread(
        Array.from({ length: 49 }, (_, i) => [Math.cos((i / 48) * P * 2) * r, Math.sin((i / 48) * P * 2) * r, 0.134]),
        { part: 'stone', weight: 0.8 },
      );
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * P * 2 + rnd(i) * 0.3,
        r = 0.3 + 0.4 * rnd(i + 3);
      k.thread(
        [
          [Math.cos(a) * r, Math.sin(a) * r, 0.134],
          [Math.cos(a + 0.1) * (r + 0.18), Math.sin(a + 0.1) * (r + 0.18), 0.134],
        ],
        { part: 'stone', weight: 0.6 },
      );
    }

    return arch(0.7, 1.98);
  },

  // The veil of the temple, torn in two from top to bottom.
  veil(k) {
    const H = 3.35;
    k.cloths.push({ kind: 3, across: 78, down: 40, tone: 1.25 }, { kind: 4, across: 78, down: 40, tone: 1.25 });
    for (const s of [-1, 1]) {
      column(k, s * 1.46, 0, 0.02, 3.42, 0.13);
    }
    k.box(3.4, 0.13, 0.36, 0, 3.62, 0.02, { tone: 1.25 });
    k.rod(
      [
        [-1.4, 3.42, 0.05],
        [1.4, 3.42, 0.05],
      ],
      0.03,
      { tone: 1.8 },
    );
    for (let i = 0; i < 15; i++)
      k.thread([
        [-1.19 + i * 0.17, 3.35, 0.05],
        [-1.19 + i * 0.17, 3.46, 0.05],
      ]);
    k.box(3.6, 0.1, 0.8, 0, 0, 0, { tone: 1.05 });

    return rect(-1.22, 0.1, 1.22, H);
  },

  // The house where someone stands and knocks.
  house(k) {
    k.extrude(holed(rect(-1.36, 0, 1.36, 2.95), arch(0.62, 2.12, THREE.Path)), 0.62, -0.4, { move: [0, 0.33, 0], of: 'stone', tone: 1.05, weight: 1.2 });
    k.box(2.98, 0.16, 0.86, 0, 3.28, -0.09, { tone: 1.2 });
    k.box(2.72, 0.2, 0.1, 0, 3.44, 0.22, { tone: 1.1 });
    k.box(2.72, 0.2, 0.1, 0, 3.44, -0.42, { tone: 1.1 });
    for (const s of [-1, 1]) k.box(0.1, 0.2, 0.6, s * 1.31, 3.44, -0.1, { tone: 1.1 });
    for (let i = 0; i < 6; i++) k.add(new THREE.CylinderGeometry(0.055, 0.055, 0.3, 9).rotateX(P / 2).translate(-1.05 + i * 0.42, 3.08, 0.34), { edge: 40, tone: 1.4 });
    for (let i = 0; i < 9; i++) k.extrude(wedge(0.62, 0.84, (P * i) / 9 + 0.012, (P * (i + 1)) / 9 - 0.012, 0, 1.83), 0.09, 0.22, { tone: 1.25, weight: 0.9 });
    for (let i = 0; i < 3; i++) k.box(1.74 + (2 - i) * 0.3, 0.11, 0.4 + (2 - i) * 0.3, 0, i * 0.11, 0.36 + (2 - i) * 0.15, { tone: 1.1 });
    k.part('leaf', -0.62, 0.33, -0.02);
    k.extrude(arch(0.61, 2.1), 0.1, -0.05, { part: 'leaf', move: [0.62, 0, 0], of: 'wood', tone: 1.1, weight: 1.2 });
    for (const y of [0.4, 1.42]) {
      k.box(0.98, 0.085, 0.03, 0.52, y, 0.065, { part: 'leaf', tone: 1.7 });
      for (let i = 0; i < 5; i++) k.add(new THREE.OctahedronGeometry(0.026).translate(0.14 + i * 0.19, y + 0.042, 0.09), { part: 'leaf', tone: 2 });
    }
    k.add(new THREE.TorusGeometry(0.085, 0.017, 8, 24).translate(1.03, 0.93, 0.1), { part: 'leaf', edge: 0, tone: 2.4 });
    k.thread(
      Array.from({ length: 25 }, (_, i) => [1.03 + Math.cos((i / 24) * P * 2) * 0.085, 0.93 + Math.sin((i / 24) * P * 2) * 0.085, 0.12]),
      { part: 'leaf', weight: 1.1 },
    );

    return arch(0.62, 2.12);
  },

  // The prison at midnight. The doors fly open and the chains fall.
  prison(k) {
    let j = 0;
    for (let r = 0; r < 7; r++) {
      const h = 0.5,
        y = r * h;
      let x = -1.55 + (r % 2 ? 0.0 : -0.12);
      while (x < 1.5) {
        const w = 0.55 + rnd(++j) * 0.4,
          x1 = Math.min(1.58, x + w);
        const cx = (x + x1) / 2;
        const clear = y + h < 2.5 && x1 > -0.72 && x < 0.72;
        if (!clear) k.box(x1 - x - 0.02, h - 0.02, 0.66 + rnd(j) * 0.1, cx, y, -0.12, { tone: 0.8 + rnd(j + 7) * 0.5 });
        else {
          if (x < -0.72 - 0.1) k.box(-0.72 - x - 0.02, h - 0.02, 0.7, (x - 0.72) / 2, y, -0.12, { tone: 1 });
          if (x1 > 0.72 + 0.1) k.box(x1 - 0.72 - 0.02, h - 0.02, 0.7, (x1 + 0.72) / 2, y, -0.12, { tone: 1 });
        }
        x = x1;
      }
    }
    for (const [n, s] of [
      ['l', -1],
      ['r', 1],
    ]) {
      k.part(n, s * 0.7, 0, 0.2);
      for (let i = 0; i < 4; i++) {
        const x = -s * (0.05 + i * 0.2);
        k.rod(
          [
            [x, 0.04, 0],
            [x, 2.44, 0],
          ],
          0.03,
          { part: n, tone: 1.7 },
        );
        k.thread(
          [
            [x, 0.04, 0.03],
            [x, 2.44, 0.03],
          ],
          { part: n },
        );
      }
      for (const y of [0.1, 0.85, 1.6, 2.34]) k.box(0.68, 0.07, 0.05, -s * 0.345, y, 0, { part: n, tone: 1.5 });
      const link = (g, i, len) => {
        for (let q = 0; q < len; q++)
          k.add(
            new THREE.TorusGeometry(0.058, 0.014, 6, 14)
              .scale(0.72, 1.15, 1)
              .rotateY(q % 2 ? P / 2 : 0)
              .translate(0, -0.1 * q, 0),
            { part: g, edge: 0, tone: 2.6 },
          );
      };
      k.part('c' + n, s * 1.18, 2.15, 0.3);
      link('c' + n, 0, 11);
      k.add(new THREE.TorusGeometry(0.1, 0.02, 8, 20).translate(s * 1.18, 2.24, 0.3), { edge: 0, tone: 2.4 });
      k.add(new THREE.TorusGeometry(0.13, 0.035, 8, 20).rotateX(P / 2).translate(0, -1.18, 0), { part: 'c' + n, edge: 0, tone: 2.4 });
    }

    return rect(-0.72, 0, 0.72, 2.5);
  },

  // The gate that was burned with fire. Its stones get up again.
  ruin(k) {
    const H = 0.42,
      W = 0.62;
    let j = 0;
    const stone = (g, home, fall) => {
      const n = 's' + j++;
      k.stone(n, home, fall);
      k.add(g, { part: n, tone: 0.85 + rnd(j) * 0.5, weight: 1.05 });
    };
    for (const s of [-1, 1])
      for (let r = 0; r < 5; r++) {
        const w = W + (r % 2 ? 0.14 : 0),
          up = r > 1 + (s > 0 ? 1 : 0);
        stone(
          new THREE.BoxGeometry(w, H - 0.02, 0.58, 1, 1, 1),
          [s * (0.74 + w / 2), r * H + H / 2, 0, 0, 0, 0],
          up
            ? [s * (1.15 + rnd(j) * 0.75), H / 2 + (rnd(j + 2) > 0.6 ? H * 0.9 : 0), 0.55 + rnd(j + 1) * 0.85, 0.1 * s, rnd(j) * 2, rnd(j + 5) > 0.5 ? P / 2 : 0.06]
            : [s * (0.74 + w / 2), r * H + H / 2, 0, 0, s * 0.03 * r, 0],
        );
      }
    const N = 9;
    for (let i = 0; i < N; i++) {
      const a = (P * (i + 0.5)) / N,
        g = new THREE.ExtrudeGeometry(wedge(0.74, 1.24, -P / N / 2 + 0.012, P / N / 2 - 0.012, 0, 0), { depth: 0.56, bevelEnabled: false, curveSegments: 5 }).translate(
          -0.99,
          0,
          -0.28,
        );
      const cx = Math.cos(a) * 0.99,
        cy = 5 * H + Math.sin(a) * 0.99;
      stone(g, [cx, cy, 0, 0, 0, a], [(i - 4) * 0.36 + 0.1 * rnd(j), 0.24 + 0.16 * rnd(j + 4), 0.62 + 0.95 * rnd(j + 8), 0, rnd(j) * 2.4, a + 1.1 * rnd(j + 3)]);
    }
    k.box(3.3, 0.06, 0.95, 0, 0, -0.05, { tone: 1 });
    for (let i = 0; i < 12; i++) k.add(new THREE.DodecahedronGeometry(0.05 + 0.05 * rnd(i)).translate(-1.5 + 3 * rnd(i + 20), 0.05, 0.7 + rnd(i + 40)), { tone: 1.1, weight: 0.7 });

    return arch(0.8, 2.92);
  },

  // The city gate, where the elders sat to judge.
  city(k) {
    for (const s of [-1, 1]) {
      k.box(0.92, 3.35, 1.0, s * 1.22, 0, 0.1, { of: 'stone', tone: 1.1, weight: 1.2 });
      k.box(1.04, 0.14, 1.12, s * 1.22, 3.35, 0.1, { tone: 1.2 });
      for (let i = 0; i < 3; i++) for (const z of [0.55, -0.36]) k.box(0.22, 0.26, 0.2, s * 1.22 + (i - 1) * 0.38, 3.49, z, { tone: 1.1 });
      for (const z of [0.1]) for (const x of [-0.41, 0.41]) k.box(0.2, 0.26, 0.24, s * 1.22 + x, 3.49, z, { tone: 1.1 });
      for (const y of [1.5, 2.5]) k.extrude(arch(0.055, 0.42), 0.03, 0.6, { move: [s * 1.22, y, 0], tone: 0.2 });
      k.box(0.62, 0.34, 0.3, s * 1.22, 0, 0.76, { tone: 1.15 });
    }
    k.extrude(holed(rect(-0.78, 0, 0.78, 2.95), arch(0.7, 2.45, THREE.Path)), 0.55, -0.4, { of: 'stone', tone: 1 });
    for (let i = 0; i < 4; i++) k.box(0.22, 0.22, 0.5, -0.57 + i * 0.38, 2.95, -0.12, { tone: 1.1 });
    for (const [n, s] of [
      ['l', -1],
      ['r', 1],
    ]) {
      k.part(n, s * 0.7, 0, -0.05);
      k.extrude(halfArch(0.695, 2.44, -s), 0.1, -0.05, { part: n, tone: 1.15, weight: 1.2 });
      for (let r = 0; r < 11; r++)
        for (let q = 0; q < 3; q++) {
          const x = 0.13 + q * 0.215,
            y = 0.16 + r * 0.21;
          if (y > 1.75 && Math.hypot(0.7 - x, y - 1.75) > 0.6) continue;
          k.add(new THREE.ConeGeometry(0.052, 0.07, 4).rotateX(P / 2).translate(-s * x, y, 0.085), { part: n, tone: 1.8, weight: 0.6 });
        }
    }

    return arch(0.7, 2.45);
  },

  // Wisdom's house with its seven pillars. They turn one after another, and step aside.
  pillars(k) {
    steps(k, 2, 2.75, 1.0, 0.1, 0.11);
    k.box(2.9, 0.2, 0.86, 0, 3.02, 0, { tone: 1.15 });
    k.box(3.1, 0.1, 1.0, 0, 3.22, 0, { tone: 1.2 });
    k.box(2.6, 0.16, 0.7, 0, 3.32, 0, { tone: 1.05 });
    for (const s of [-1, 1]) k.box(0.2, 2.8, 0.6, s * 1.28, 0.22, 0, { tone: 1.1 });
    for (let i = 0; i < 7; i++) k.add(new THREE.SphereGeometry(0.045, 10, 8).translate(-0.96 + i * 0.32, 3.12, 0.45), { edge: 0, tone: 3 });
    for (let i = 0; i < 7; i++) {
      const n = 'p' + i;
      k.part(n, 0, 0.22, 0);
      k.box(0.31, 2.79, 0.1, 0, 0, 0, { part: n, tone: 1.2, weight: 1.1 });
      for (const s of [-1, 1]) {
        k.box(0.2, 2.44, 0.02, 0, 0.18, s * 0.055, { part: n, tone: 1.5, weight: 0.7 });
        k.thread(
          [
            [0, 0.32, s * 0.07],
            [0, 2.48, s * 0.07],
          ],
          { part: n, weight: 0.9 },
        );
        k.add(new THREE.OctahedronGeometry(0.045).scale(1, 1, 0.4).translate(0, 2.36 - i * 0.0, s * 0.07), { part: n, tone: 2 });
      }
    }

    return rect(-1.18, 0.22, 1.18, 3.02);
  },

  // A door standing open in heaven. Three rings turn until they are one.
  heaven(k) {
    const cy = 1.86,
      ring = (r0, r1) => {
        const s = new THREE.Shape();
        s.absarc(0, 0, r1, 0, P * 2, false);
        const h = new THREE.Path();
        h.absarc(0, 0, r0, 0, P * 2, true);
        s.holes.push(h);
        return s;
      };
    [
      [1.5, 1.62],
      [1.3, 1.43],
      [1.09, 1.23],
    ].forEach(([a, b], i) => {
      const n = 'r' + i;
      k.part(n, 0, cy, 0);
      k.extrude(ring(a, b), 0.16, -0.08, { part: n, segments: 72, tone: 1.35, weight: 1.15 });
      const c = [48, 24, 12][i];
      for (let q = 0; q < c; q++) {
        const t = (q / c) * P * 2;
        k.thread(
          [
            [Math.cos(t) * (a + 0.02), Math.sin(t) * (a + 0.02), 0.083],
            [Math.cos(t) * (b - 0.02), Math.sin(t) * (b - 0.02), 0.083],
          ],
          { part: n, weight: 0.7 },
        );
      }
    });
    for (let i = 0; i < 12; i++) {
      const n = 'b' + i;
      k.part(n, 0, cy, 0);
      k.extrude(wedge(0.0, 1.08, (P * 2 * i) / 12 + 0.01, (P * 2 * (i + 1)) / 12 - 0.01, 0, 0), 0.035, -0.05 - (i % 2) * 0.03, { part: n, tone: 1.2, weight: 1 });
    }
    for (let i = 0; i < 4; i++)
      k.add(new THREE.CylinderGeometry(1.0 - i * 0.16, 1.0 - i * 0.16, 0.06, 48).scale(1, 1, 0.45).translate(0, 0.02 + i * 0.085, 0.3 - i * 0.06), { tone: 1.2 });
    const way = new THREE.Shape();
    way.absarc(0, cy, 1.09, 0, P * 2, false);

    return way;
  },

  // The ancient doors of the psalm: they are lifted up.
  ancient(k) {
    for (const s of [-1, 1]) {
      k.extrude(
        poly([
          [s * 0.74, 0],
          [s * 1.52, 0],
          [s * 1.36, 3.0],
          [s * 0.74, 3.0],
        ]),
        0.92,
        -0.46,
        { of: 'strands', tone: 1.05, weight: 1.3 },
      );
      k.box(0.1, 3.0, 0.1, s * 0.8, 0, 0.48, { tone: 1.3 });
    }
    k.extrude(
      poly([
        [-1.55, 3.0],
        [1.55, 3.0],
        [1.7, 3.42],
        [-1.7, 3.42],
      ]),
      1.06,
      -0.53,
      { tone: 1.2, weight: 1.3 },
    );
    k.box(2.7, 0.16, 0.8, 0, 3.42, 0, { tone: 1.1 });
    k.box(2.2, 0.14, 0.62, 0, 3.58, 0, { tone: 1.05 });
    for (let i = 0; i < 8; i++) {
      const n = 'd' + i;
      k.part(n);
      const w = 1.46;
      k.box(w, 0.365, 0.16, 0, 0, -0.1, { part: n, tone: 1.1 + 0.08 * (i % 2), weight: 1.1 });
      k.box(w - 0.16, 0.22, 0.04, 0, 0.072, 0.0, { part: n, tone: 1.4, weight: 0.7 });
      for (let q = 0; q < 5; q++) k.add(new THREE.OctahedronGeometry(0.036).translate((q - 2) * 0.28, 0.182, 0.03), { part: n, tone: 1.9, weight: 0.7 });
    }

    return rect(-0.74, 0, 0.74, 3.0);
  },

  // The mouth of the cave where Elijah stood.
  cave(k) {
    const N = 7;
    for (let i = 0; i < N; i++)
      for (const [m, s] of [
        ['l', -1],
        ['r', 1],
      ]) {
        const n = m + i;
        k.part(n);
        const z = 0.75 - i * 0.27,
          p = [],
          g = 0.1 + 0.62 * (1 - i / N) + 0.02;
        const edge = (y) => g * Math.sqrt(Math.max(0, 1 - Math.pow(y / (3.02 - i * 0.11), 3))) + 0.06 * Math.sin(y * 2.6 + i * 1.3 + s) + 0.03 * Math.sin(y * 6 + i * 2.1);
        for (let q = 0; q <= 24; q++) {
          const y = (q / 24) * (2.95 - i * 0.1);
          p.push([s * Math.max(0.0, edge(y)), y]);
        }
        const T = 3.55 - i * 0.13,
          W = 1.72 - i * 0.05;
        for (let q = 0; q <= 22; q++) {
          const a = (P / 2) * (1 - q / 22);
          p.push([s * (Math.cos(a) * W * (1 + 0.05 * Math.sin(a * 9 + i + s)) + (q ? 0 : 0)), Math.pow(Math.sin(a), 0.7) * T * (1 + 0.025 * Math.sin(a * 11 + i * 2))]);
        }
        k.extrude(poly(p), 0.24, z - 0.24, { part: n, of: 'rock', tone: 1.2 - i * 0.09, edge: 45, weight: i ? 0.8 : 1.2 });
        k.thread(
          p.slice(0, 25).map(([x, y]) => [x, y, z + 0.004]),
          { part: n, weight: 1.3 },
        );
      }

    return rect(-0.95, 0, 0.95, 3.1);
  },

  // A book tall enough to walk into. The unfolding of the words gives light.
  book(k) {
    const w = 0.98,
      H = 2.95,
      N = 9;
    k.box(2.5, 0.1, 1.0, 0, 0, 0, { tone: 1.1 });
    for (const s of [-1, 1]) k.add(new THREE.CylinderGeometry(0.1, 0.1, H + 0.1, 16).translate(s * 1.06, 0.1 + H / 2, -0.06), { edge: 40, tone: 1.3 });
    for (const [m, s] of [
      ['l', -1],
      ['r', 1],
    ]) {
      k.part(m + 'c', s * 1.05, 0.1, 0.1);
      k.box(w + 0.04, H, 0.07, (-s * (w + 0.04)) / 2, 0, 0, { part: m + 'c', tone: 1.25, weight: 1.4 });
      for (const q of [0.1, 0.17]) {
        const x0 = -s * q,
          x1 = -s * (w - q + 0.03);
        for (const z of [0.037])
          k.thread(
            [
              [x0, q, z],
              [x1, q, z],
              [x1, H - q, z],
              [x0, H - q, z],
              [x0, q, z],
            ],
            { part: m + 'c', weight: 1 },
          );
      }
      const cx = (-s * w) / 2;
      k.thread(
        Array.from({ length: 33 }, (_, i) => [cx + Math.cos((i / 32) * P * 2) * 0.22, H / 2 + Math.sin((i / 32) * P * 2) * 0.22, 0.037]),
        { part: m + 'c' },
      );
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * P * 2;
        k.thread(
          [
            [cx + Math.cos(a) * 0.27, H / 2 + Math.sin(a) * 0.27, 0.037],
            [cx + Math.cos(a) * (i % 2 ? 0.34 : 0.42), H / 2 + Math.sin(a) * (i % 2 ? 0.34 : 0.42), 0.037],
          ],
          { part: m + 'c', weight: 0.9 },
        );
      }
      for (let i = 0; i < N; i++) {
        const n = m + i;
        k.part(n, s * 1.05, 0.14, 0.05 - i * 0.013);
        k.box(w - 0.03, H - 0.1, 0.004, (-s * (w - 0.03)) / 2, 0, 0, { part: n, tone: 1.9, weight: 0.8 });
        for (let l = 0; l < 15; l++)
          if (rnd(i * 31 + l) > 0.12) {
            const y = 2.45 - l * 0.145,
              len = l % 5 === 4 ? 0.35 + 0.2 * rnd(l + i) : 0.66;
            for (const z of [0.004, -0.004])
              k.thread(
                [
                  [-s * 0.14, y, z],
                  [-s * (0.14 + len), y, z],
                ],
                { part: n, weight: 0.45 },
              );
          }
      }
    }

    return rect(-1.0, 0.1, 1.0, 0.1 + H);
  },

  // The stable, on the night there was no room in the inn.
  stable(k) {
    for (const s of [-1, 1]) {
      k.box(0.16, 2.35, 0.16, s * 1.26, 0, 0.32, { of: 'wood', tone: 1.3 });
      k.box(0.14, 2.35, 0.14, s * 1.26, 0, -0.62, { tone: 1.1 });
      for (let i = 0; i < 2; i++) k.box(0.255, 2.3, 0.06, s * (0.88 + i * 0.265), 0, 0.28, { of: 'wood', tone: 1 });
      k.rod(
        [
          [s * 1.24, 1.7, 0.36],
          [s * 0.78, 2.28, 0.36],
        ],
        0.045,
        { tone: 1.4 },
      );
    }
    k.box(2.76, 0.17, 0.18, 0, 2.3, 0.32, { tone: 1.3 });
    k.extrude(
      poly([
        [-1.3, 2.47],
        [1.3, 2.47],
        [0, 3.42],
      ]),
      0.05,
      0.26,
      { of: 'wood', tone: 0.95 },
    );
    for (const s of [-1, 1]) {
      const a = Math.atan2(1.06, 1.45);
      for (let i = 0; i < 6; i++) {
        const q = i / 6,
          L = 1.86 / 6;
        const cx = s * (1.62 - (q + 1 / 12) * 1.62),
          cy = 2.36 + (q + 1 / 12) * 1.22;
        k.box(L * 1.32, 0.075, 1.42, cx, cy, -0.12, { mid: true, rz: -s * (a - 0.1), tone: 1.0 + 0.12 * (i % 2), weight: 1 });
      }
    }
    k.rod(
      [
        [0, 3.62, 0.62],
        [0, 3.62, -0.84],
      ],
      0.05,
      { tone: 1.5 },
    );
    k.part('b', -0.74, 0, 0.3);
    k.part('t', -0.74, 1.16, 0.3);
    for (const [n, h] of [
      ['b', 1.12],
      ['t', 1.1],
    ]) {
      for (let i = 0; i < 5; i++) k.box(0.288, h, 0.06, 0.15 + i * 0.295, 0, 0, { part: n, of: 'wood', tone: 1.1 });
      for (const y of [0.12, h - 0.2]) k.box(1.44, 0.09, 0.04, 0.74, y, 0.05, { part: n, tone: 1.35 });
      k.rod(
        [
          [0.08, 0.2, 0.06],
          [1.4, h - 0.18, 0.06],
        ],
        0.035,
        { part: n, tone: 1.4 },
      );
    }
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * P * 2,
        r = i % 2 ? 0.07 : i % 4 === 0 ? 0.2 : 0.14;
      k.thread(
        [
          [0, 3.84, 0.4],
          [Math.cos(a + P / 2) * r, 3.84 + Math.sin(a + P / 2) * r * 1.25, 0.4],
        ],
        { weight: 1.5 },
      );
    }
    k.add(new THREE.SphereGeometry(0.035, 10, 8).translate(0, 3.84, 0.4), { edge: 0, tone: 9 });

    return rect(-0.74, 0, 0.74, 2.3);
  },
};
