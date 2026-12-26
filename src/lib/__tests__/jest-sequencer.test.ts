interface TestFile { path: string; duration?: number; context: { config: object } }
interface Sequencer {
  shard(tests: TestFile[], options: { shardIndex: number; shardCount: number }): TestFile[];
  sort(tests: TestFile[]): TestFile[];
}
const SlowFirst = jest.requireActual('../../../jest.sequencer.js') as new () => Sequencer;

const context = { config: { rootDir: '/app', id: 'x', cache: false } };
const file = (path: string): TestFile => ({ context, path: `/app/src/lib/__tests__/${path}` });
const tests = [
  ...Array.from({ length: 101 }, (_, index) => file(`ordinary-${index}.test.ts`)),
  ...['touch', 'still', 'over'].map((name) => file(`day-lands-${name}.test.ts`)),
];
const parts = [1, 2, 3].map((shardIndex) => (
  new SlowFirst().shard([...tests], { shardIndex, shardCount: 3 })
));

it('gives every test file to exactly one part of a split run', () => {
  const given = parts.flat().map(({ path }) => path);
  expect([...given].sort()).toEqual(tests.map(({ path }) => path).sort());
});

it('never puts two of the slowest files in one part', () => {
  expect(parts.map((part) => part.filter(({ path }) => path.includes('day-lands')).length)).toEqual([1, 1, 1]);
});

it('starts the slow files first', () => {
  const order = new SlowFirst().sort([...tests]);
  expect(order.slice(0, 3).every(({ path }) => path.includes('day-lands'))).toBe(true);
});

it('leaves files that were never timed untimed', () => {
  const order = new SlowFirst().sort([...tests]);
  expect(order.filter(({ duration }) => duration !== undefined)).toEqual([]);
});
