/**
 * Draws the pictures of a widget into a folder of ios/ExpoWidgetsTarget, each
 * by calling `picture(...args)` in a page of this folder.
 *
 *   npm install --global playwright
 *   NODE_PATH=$(npm root --global) node scripts/widget-art/draw-hours.mjs
 *   NODE_PATH=$(npm root --global) node scripts/widget-art/draw-sky.mjs
 *   NODE_PATH=$(npm root --global) node scripts/widget-art/draw-heart.mjs
 *   NODE_PATH=$(npm root --global) node scripts/widget-art/draw-lamp.mjs
 *   NODE_PATH=$(npm root --global) node scripts/widget-art/draw-prayers.mjs
 *
 * It needs Chrome, named by CHROME_PATH if Playwright doesn't find one. The
 * grounds in light.js are DarkColors and LightColors.background, so a change
 * there needs new pictures.
 */
import { Buffer } from 'node:buffer';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));

/** `jobs` name a file and what `picture` in the page is called with. */
export async function draw(page, folder, jobs) {
  const { chromium } = createRequire(join(process.env.NODE_PATH ?? here, '/'))('playwright');
  const out = join(here, '../../ios/ExpoWidgetsTarget', folder);
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });
  const queue = [...jobs];
  await Promise.all([1, 2, 3, 4].map(async () => {
    const tab = await browser.newPage();
    await tab.goto(pathToFileURL(join(here, page)).href);
    for (let job = queue.shift(); job; job = queue.shift()) {
      const url = await tab.evaluate((args) => globalThis.picture(...args), job.args);
      writeFileSync(join(out, job.file), Buffer.from(url.split(',')[1], 'base64'));
    }
  }));
  await browser.close();
  console.log(`${jobs.length} pictures in ${out}`);
}
