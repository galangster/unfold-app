import { readdirSync, readFileSync } from 'fs';
import { join, relative } from 'path';

/**
 * Unfold does not count days in a row, and says nothing about them (Nick,
 * 2026-12-26). Comments are left out, and so is what no reader sees.
 */
const UNSEEN = [
  /\/\*[\s\S]*?\*\//g,
  /(?<=^|\s)\/\/.*/gm,
  // iOS knows the lamp widget by this name.
  /UnfoldStreak\w*/g,
  // What older versions saved. The last reading is still kept under its first name.
  /FORGOTTEN_STREAK|streak(?:LastReadDate|Current|Longest|GraceDaysUsedThisWeek|WeekStart|WeekendAmnesty|Freezes|JustReset)/g,
  /'streak\.(?:open|weekends)'/g,
  // A reader who asks for theirs is shown their sky.
  /^.*'sky\.open'\],$/gm,
  /Rain streaked the window/g,
];
/** Ink that is long and thin. */
const INK = ['src/components/light/MarkerInk.tsx', 'src/lib/marker-stroke.ts'];

const APP = join(__dirname, '../../..');
const files = (folder: string): string[] => readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
  const path = join(folder, entry.name);
  if (entry.isDirectory()) return entry.name === '__tests__' ? [] : files(path);
  return /\.tsx?$/.test(entry.name) ? [path] : [];
});

it('counts no days in a row anywhere a reader can see', () => {
  const said = [...files(join(APP, 'src')), join(APP, 'public/support.html'), join(APP, 'app.json')].flatMap((path) =>
    (UNSEEN.reduce((text, unseen) => text.replace(unseen, ''), readFileSync(path, 'utf8')).match(/.*(?:streak|days in a row).*/gi) ?? []).map((line) => `${relative(APP, path)}: ${line.trim()}`));
  expect(said.filter((line) => !INK.some((file) => line.startsWith(file)))).toEqual([]);
});
