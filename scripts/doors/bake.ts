/**
 * Builds the tower and the twenty doors and writes them as the app reads them
 * (`src/lib/doors/model.ts`), so a phone never has to build one:
 *
 *   bun scripts/doors/bake.ts
 *
 * With `--check` it writes nothing and fails if a file is out of date.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import * as THREE from 'three';
import { CLOTH, LINE_BYTES, MAGIC, REACH, SOLID_BYTES, TONES, WEIGHTS, type ModelHead } from '../../src/lib/doors/model';
import { Kit, type Line } from './kit';
import { PLACES } from './places';
import { tower } from './tower';

const small = (value: number) => {
  const whole = Math.round((value / REACH) * 32767);
  if (Math.abs(whole) > 32767) throw new Error(`${value} is out of reach`);
  return whole;
};
const byte = (value: number, steps: number) => Math.min(255, Math.max(0, Math.round(value * steps)));

/** A cloth lies here as a flat grid, u across and v from its foot up. The shader folds it. */
function layCloths(kit: Kit) {
  const solids = kit.cloths.map(({ kind, across, down, tone }) => {
    const positions: number[] = [];
    const at = (i: number, j: number) => [i / across, 1 - j / down, 0];
    for (let j = 0; j < down; j++)
      for (let i = 0; i < across; i++) {
        positions.push(...at(i, j), ...at(i, j + 1), ...at(i + 1, j), ...at(i, j + 1), ...at(i + 1, j + 1), ...at(i + 1, j));
      }
    return { positions, normals: new Array(positions.length).fill(0), of: 0, tone, part: CLOTH + kind };
  });
  const lines = kit.cloths.flatMap(({ kind, across, down }) => {
    const part = CLOTH + kind;
    const found: Line[] = [];
    const last = Math.floor(across / 3) * 3;
    for (let i = 0; i <= across; i += 3)
      for (let j = 0; j < down; j++) {
        found.push({ from: [i / across, 1 - j / down, 0], to: [i / across, 1 - (j + 1) / down, 0], weight: i === 0 || i === last ? 1.2 : 0.62, part });
      }
    for (let i = 0; i < across; i++) for (const y of [1, 0]) found.push({ from: [i / across, y, 0], to: [(i + 1) / across, y, 0], weight: 1.1, part });
    return found;
  });
  return { solids, lines };
}

function write(kit: Kit, way: number[], windows: number[] = []): Buffer {
  const cloths = layCloths(kit);
  const known = new Map<string, number>();
  const corners: Buffer[] = [];
  const order: number[] = [];
  for (const { positions, normals, of, tone, part } of [...kit.solids, ...cloths.solids]) {
    for (let i = 0; i < positions.length; i += 3) {
      const one = Buffer.alloc(SOLID_BYTES);
      for (let c = 0; c < 3; c++) {
        one.writeInt16LE(small(positions[i + c]), c * 2);
        one.writeInt8(Math.round(normals[i + c] * 127), 8 + c);
      }
      one.writeUInt8(part, 6);
      one.writeUInt8(of, 7);
      one.writeUInt8(byte(tone, TONES), 11);
      const key = one.toString('latin1');
      let index = known.get(key);
      if (index === undefined) {
        index = corners.length;
        known.set(key, index);
        corners.push(one);
      }
      order.push(index);
    }
  }
  const lines = [...kit.lines, ...cloths.lines].map(({ from, to, weight, part }) => {
    const one = Buffer.alloc(LINE_BYTES);
    for (let c = 0; c < 3; c++) {
      one.writeInt16LE(small(from[c]), c * 2);
      one.writeInt16LE(small(to[c]), 8 + c * 2);
    }
    one.writeUInt8(part, 6);
    one.writeUInt8(byte(weight, WEIGHTS), 7);
    return one;
  });
  const wide = corners.length > 65535;
  const indices = Buffer.alloc(order.length * (wide ? 4 : 2));
  order.forEach((index, i) => (wide ? indices.writeUInt32LE(index, i * 4) : indices.writeUInt16LE(index, i * 2)));
  const flat = (points: number[]) => Buffer.from(Float32Array.from(points).buffer);
  const round = (numbers: readonly number[]) => numbers.map((n) => Math.round(n * 1e4) / 1e4);

  const head: ModelHead = {
    parts: kit.parts.map(({ name, at, home, fell }) => ({ name, at: round(at) as [number, number, number], ...(home && fell ? { home: round(home), fell: round(fell) } : {}) })),
    corners: corners.length,
    indices: order.length,
    wide,
    lines: lines.length,
    way: way.length / 3,
    windows: windows.length / 3,
  };
  const pieces = [Buffer.concat(corners), Buffer.concat(lines), flat(way), flat(windows), indices];
  let words = JSON.stringify(head);
  // Everything after it starts on a whole four bytes.
  while ((Buffer.byteLength(words) + 8) % 4) words += ' ';
  const start = Buffer.alloc(8);
  start.writeUInt32LE(MAGIC, 0);
  start.writeUInt32LE(Buffer.byteLength(words), 4);
  return Buffer.concat([start, Buffer.from(words), ...pieces]);
}

const files = new Map<string, Buffer>();
for (const [place, build] of Object.entries(PLACES)) {
  const kit = new Kit();
  const way = new THREE.ShapeGeometry(build(kit), 40).toNonIndexed();
  files.set(place, write(kit, [...way.getAttribute('position').array]));
}
const kit = new Kit();
const windows = tower(kit);
files.set('tower', write(kit, [], windows));

const checking = process.argv.includes('--check');
const folder = join(import.meta.dir, '../../assets/doors');
let stale = 0;
for (const [name, file] of files) {
  const path = join(folder, `${name}.bin`);
  if (!checking) writeFileSync(path, file);
  else if (!file.equals(readFileSync(path))) {
    stale += 1;
    console.error(`${name}.bin is out of date: run bun scripts/doors/bake.ts`);
  }
  if (!checking) console.log(name.padEnd(10), `${Math.round(file.length / 1024)} KB`);
}
if (stale) process.exit(1);
