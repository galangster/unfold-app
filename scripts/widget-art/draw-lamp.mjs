#!/usr/bin/env node
/**
 * Draws the pictures of the widget "The lamp", in each size and look, with the
 * light at Today or at the Bible. The signs are the app's own, taken from
 * src/components/light/lamp-shader.ts. The layout
 * (src/widgets/ios/UnfoldStreak.tsx) builds the same file names. How to run it
 * is in draw.mjs.
 */
import { readFileSync } from 'node:fs';
import { draw } from './draw.mjs';

const shader = readFileSync(new URL('../../src/components/light/lamp-shader.ts', import.meta.url), 'utf-8');
// Skia's shaders and the browser's name a pair of numbers differently.
const signs = shader.split('export const PLACE_SIGNS = `')[1].split('`;')[0].replace(/\bfloat([234])\b/g, 'vec$1');

const lit = { today: 0, bible: 2 };
const jobs = ['s', 'm', 'l', 'x'].flatMap((size) =>
  ['dark', 'light', 'glass'].flatMap((look, index) =>
    (size === 's' ? ['bible'] : ['today', 'bible']).map((place) => ({ file: `${size}-${look}-${place}.webp`, args: [size, index, lit[place], signs] }))));

await draw('lamp.html', 'Lamp', jobs);
