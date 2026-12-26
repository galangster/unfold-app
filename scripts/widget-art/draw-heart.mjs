#!/usr/bin/env node
/**
 * Draws the pictures of the widget "By heart", in each size and look: a ring
 * of light more for each of the seven steps. The layout
 * (src/widgets/ios/UnfoldDashboard.tsx) builds the same file names. How to run
 * it is in draw.mjs.
 */
import { draw } from './draw.mjs';

const jobs = ['s', 'm', 'l', 'x'].flatMap((size) =>
  ['dark', 'light', 'glass'].flatMap((look, index) =>
    [1, 2, 3, 4, 5, 6, 7].map((step) => ({ file: `${size}-${look}-${step}.webp`, args: [size, index, step] }))));

await draw('heart.html', 'Heart', jobs);
