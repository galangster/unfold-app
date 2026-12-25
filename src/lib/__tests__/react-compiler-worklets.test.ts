import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { transformSync } from '@babel/core';

const SRC = join(__dirname, '../..');
const ROOT = join(SRC, '..');
const files = readdirSync(SRC, { recursive: true, encoding: 'utf8' })
  .filter((file) => /\.tsx?$/.test(file) && !file.includes('__tests__'))
  .map((file) => ({ file, source: readFileSync(join(SRC, file), 'utf8') }))
  .filter(({ source }) => /'worklet'|\buse(DerivedValue|Animated|FrameCallback|PathValue)|Gesture\.|runOnUI|with(Timing|Spring|Delay|Repeat|Sequence)/.test(source));

/** As the phone gets it, React Compiler included. */
const forPhone = (source: string, filename: string) => transformSync(source, {
  filename, cwd: ROOT, configFile: join(ROOT, 'babel.config.js'), babelrc: false, sourceMaps: false,
  caller: { name: 'metro', bundler: 'metro', platform: 'ios', engine: 'hermes', isDev: false, projectRoot: ROOT, supportsStaticESM: true, supportsReactCompiler: true } as never,
})!.code!;

/** Small functions React Compiler has lifted out of a worklet without making them worklets. Calling one closes the app on a phone. */
const lifted = (code: string) => [...code.matchAll(/\.__closure\s*=\s*\{([^}]*)\}/g)]
  .flatMap(([, held]) => held.match(/\b_temp\d*\b/g) ?? [])
  .filter((name) => !code.includes(`${name}.__workletHash`));

/** A shared value read only to be told of its changes. React Compiler takes the line out, and the drawing stands still. */
const readForNothing = (source: string) => source.match(/\bvoid [\w.]+\.(value|get\(\))|[{;]\s*[\w.]+\.value;/g) ?? [];

const screen = (body: string) => `import { useDerivedValue } from 'react-native-reanimated';
export function Screen({ at, xs }) { const x = ${body}; return dot(x); }`;

it('compiles as the phone does, and sees both mistakes', () => {
  const dropped = screen('useDerivedValue(() => { void at.value; return xs.value; })');
  expect(forPhone(dropped, __filename)).not.toMatch(/__closure\s*=\s*\{[^}]*\bat\b/);
  expect(readForNothing(dropped)).toHaveLength(1);
  expect(readForNothing(dropped.replace('void ', ''))).toHaveLength(1);
  expect(readForNothing('{ return at.value; }')).toEqual([]);
  expect(lifted(forPhone(screen('useDerivedValue(() => xs.map((_, index) => index))'), __filename))).toEqual(['_temp']);
  expect(lifted(forPhone(screen("useDerivedValue(() => xs.map((_, index) => { 'worklet'; return index; }))"), __filename))).toEqual([]);
});

it('reads no shared value for nothing', () => {
  expect(files.length).toBeGreaterThan(100);
  expect(files.filter(({ source }) => readForNothing(source).length).map(({ file }) => file)).toEqual([]);
});

it('leaves every worklet with what it calls', () => {
  expect(files.filter(({ file, source }) => lifted(forPhone(source, join(SRC, file))).length).map(({ file }) => file)).toEqual([]);
}, 180_000);
