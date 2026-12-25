#!/usr/bin/env node
/**
 * Draws the pictures of the widget "Your sky", in each size and look: the
 * ground before the day is read, and after. The layout
 * (src/widgets/ios/UnfoldToday.tsx) builds the same file names. How to run it
 * is in draw.mjs.
 */
import { draw } from './draw.mjs';

const jobs = ['s', 'm', 'l', 'x'].flatMap((size) =>
  ['dark', 'light', 'glass'].flatMap((look, index) =>
    ['open', 'read'].map((state, read) => ({ file: `${size}-${look}-${state}.webp`, args: [size, index, read] }))));

await draw('sky.html', 'Sky', jobs);
