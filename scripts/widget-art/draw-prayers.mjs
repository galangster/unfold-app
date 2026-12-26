#!/usr/bin/env node
/**
 * Draws the pictures of the widget "Prayer lights": for each size and look the
 * wall, and one niche in each of its states. The layout
 * (src/widgets/ios/UnfoldPrayers.tsx) builds the same file names. How to run it
 * is in draw.mjs.
 */
import { draw } from './draw.mjs';

const jobs = ['s', 'm', 'l', 'x'].flatMap((size) =>
  ['dark', 'light', 'glass'].flatMap((look, index) =>
    ['wall', 'empty', 'low', 'bright', 'hills', 'peaks', 'water'].map((state) => ({ file: `${size}-${look}-${state}.webp`, args: [size, index, state] }))));

await draw('prayers.html', 'Prayers', jobs);
