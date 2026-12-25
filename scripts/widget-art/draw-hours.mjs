#!/usr/bin/env node
/**
 * Draws the pictures of the widget "The hours" into ios/ExpoWidgetsTarget/Hours,
 * in each size and look: one for every half hour of sun and every hour of moon.
 * The glass look, which stores larger, moves by the hour all day.
 *
 *   npm install --global playwright
 *   NODE_PATH=$(npm root --global) node scripts/widget-art/draw-hours.mjs
 *
 * It needs Chrome, named by CHROME_PATH if Playwright doesn't find one. The
 * grounds in hours.html are DarkColors and LightColors.background, so a change
 * there needs new pictures. The layout (src/widgets/ios/UnfoldVerse.tsx) builds the same file names.
 */
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const { chromium } = createRequire(join(process.env.NODE_PATH ?? here, '/'))('playwright');
const out = join(here, '../../ios/ExpoWidgetsTarget/Hours');
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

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

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const queue = [...jobs];
await Promise.all([1, 2, 3, 4].map(async () => {
  const page = await browser.newPage();
  await page.goto(pathToFileURL(join(here, 'hours.html')).href);
  for (let job = queue.shift(); job; job = queue.shift()) {
    const url = await page.evaluate((all) => picture(...all), job.args);
    writeFileSync(join(out, job.file), Buffer.from(url.split(',')[1], 'base64'));
  }
}));
await browser.close();
console.log(`${jobs.length} pictures in ${out}`);
