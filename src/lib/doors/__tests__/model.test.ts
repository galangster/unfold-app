import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DOORS } from '../catalog';
import { MOST_PARTS, readModel } from '../model';
import { OPENINGS } from '../openings';

const ASSETS = join(__dirname, '../../../../assets');
const file = (name: string) => new Uint8Array(readFileSync(join(ASSETS, 'doors', `${name}.bin`)));

it.each(['tower', ...DOORS.map(({ place }) => place)])('reads %s whole', (name) => {
  const model = readModel(file(name));
  expect(model.order).toHaveLength(model.indices);
  expect(Array.from(model.order).every((corner) => corner < model.corners)).toBe(true);
  expect(model.lines).toBeGreaterThan(20);
  expect(model.parts.length).toBeLessThanOrEqual(MOST_PARTS);
  if (name !== 'tower') expect(model.way).toBeGreaterThan(0);
});

it('has a picture, a sound and a way to open for every door', () => {
  expect(DOORS.map(({ place }) => place).sort()).toEqual(Object.keys(OPENINGS).sort());
  for (const { place } of DOORS) {
    expect(existsSync(join(ASSETS, 'doors/pictures', `${place}.webp`))).toBe(true);
    expect(existsSync(join(ASSETS, 'audio/doors', `${place}.m4a`))).toBe(true);
  }
});

it('refuses anything else', () => {
  expect(() => readModel(new Uint8Array(40))).toThrow('This is not a door');
  expect(() => readModel(file('ark').subarray(0, 5000))).toThrow();
});
