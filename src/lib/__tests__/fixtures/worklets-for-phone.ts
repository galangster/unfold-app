/**
 * Compiles the app's worklets as the phone gets them. It takes a while for all
 * of them, so `react-compiler-worklets-*.test.ts` share them out: Jest runs
 * files side by side.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { transformSync } from '@babel/core';

const SRC = join(__dirname, '../../..');
const ROOT = join(SRC, '..');
export const files = readdirSync(SRC, { recursive: true, encoding: 'utf8' })
  .filter((file) => /\.tsx?$/.test(file) && !file.includes('__tests__'))
  .map((file) => ({ file, source: readFileSync(join(SRC, file), 'utf8') }))
  .filter(({ source }) => /'worklet'|\buse(DerivedValue|Animated|FrameCallback|PathValue)|Gesture\.|runOnUI|with(Timing|Spring|Delay|Repeat|Sequence)/.test(source));

/** As the phone gets it, React Compiler included. */
export const forPhone = (source: string, filename: string) => transformSync(source, {
  filename, cwd: ROOT, configFile: join(ROOT, 'babel.config.js'), babelrc: false, sourceMaps: false,
  caller: { name: 'metro', bundler: 'metro', platform: 'ios', engine: 'hermes', isDev: false, projectRoot: ROOT, supportsStaticESM: true, supportsReactCompiler: true } as never,
})!.code!;

/** Small functions React Compiler has lifted out of a worklet without making them worklets. Calling one closes the app on a phone. */
export const lifted = (code: string) => [...code.matchAll(/\.__closure\s*=\s*\{([^}]*)\}/g)]
  .flatMap(([, held]) => held.match(/\b_temp\d*\b/g) ?? [])
  .filter((name) => !code.includes(`${name}.__workletHash`));

/** A shared value read only to be told of its changes. React Compiler takes the line out, and the drawing stands still. */
export const readForNothing = (source: string) => source.match(/\bvoid [\w.]+\.(value|get\(\))|[{;]\s*[\w.]+\.value;/g) ?? [];

/** Every `of`-th file, starting from `share`. */
export function leavesWorkletsWhole(share: number, of: number) {
  it('leaves every worklet with what it calls', () => {
    const mine = files.filter((_, index) => index % of === share);
    expect(mine.length).toBeGreaterThan(30);
    expect(mine.filter(({ file, source }) => lifted(forPhone(source, join(SRC, file))).length).map(({ file }) => file)).toEqual([]);
  }, 180_000);
}
