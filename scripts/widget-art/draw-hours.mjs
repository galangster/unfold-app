#!/usr/bin/env node
/**
 * Draws the pictures of the widget "The hours", in each size and look: one for
 * every half hour of sun and every hour of moon. The glass look, which stores
 * larger, moves by the hour all day. The layout (src/widgets/ios/UnfoldVerse.tsx)
 * builds the same file names. How to run it is in draw.mjs.
 */
import { draw } from './draw.mjs';

/** Each picture shows the light at the middle of the time it stands for. */
function timesOf(look) {
  const times = [];
  for (let hour = 6, step; hour < 30; hour += step) {
    step = hour < 19 && look !== 'glass' ? 0.5 : 1;
    times.push({ hour: hour % 24, at: (hour + step / 2) % 24 });
  }
  return times;
}
const name = (hour) => `${String(Math.floor(hour)).padStart(2, '0')}${hour % 1 ? '30' : '00'}`;

const jobs = ['s', 'm', 'l', 'x'].flatMap((size) =>
  ['dark', 'light', 'glass'].flatMap((look, index) =>
    timesOf(look).map(({ hour, at }) => ({ file: `${size}-${look}-${name(hour)}.webp`, args: [size, index, at] }))));

await draw('hours.html', 'Hours', jobs);
