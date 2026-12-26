import { files, forPhone, leavesWorkletsWhole, lifted, readForNothing } from './fixtures/worklets-for-phone';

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

leavesWorkletsWhole(0, 3);
