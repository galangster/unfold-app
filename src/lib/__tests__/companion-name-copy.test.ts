import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const SRC = join(__dirname, '../..');

/** Readers choose the companion's name, so the app can only offer this one as an example of a name to give. */
const EXAMPLES = ['lib/companion-actions/settings.ts'];

const sources = (readdirSync(SRC, { recursive: true, encoding: 'utf8' }) as string[])
  .filter((file) => /\.tsx?$/.test(file) && !file.includes('__tests__'))
  .map((file) => join(SRC, file));

const withoutComments = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

it('never writes a name for the companion into the app', () => {
  expect(sources.length).toBeGreaterThan(500);
  const named = sources
    .filter((file) => /\bTheo\b/.test(withoutComments(readFileSync(file, 'utf8'))))
    .map((file) => relative(SRC, file).replace(/\\/g, '/'));
  expect(named).toEqual(EXAMPLES);
});
