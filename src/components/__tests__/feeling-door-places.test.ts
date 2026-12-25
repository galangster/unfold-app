/** The feelings page is only reachable in the app where one of these leads to it. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const src = (path: string) => readFileSync(join(__dirname, '../../', path), 'utf8');
const between = (source: string, from: string, to: string) => {
  const start = source.indexOf(from);
  const end = source.indexOf(to, start);
  expect(start).toBeGreaterThan(-1);
  expect(end).toBeGreaterThan(start);
  return source.slice(start, end);
};

it('stands under both of Today’s empty states', () => {
  const card = src('components/home/DevotionalCard.tsx');
  expect(between(card, 'function FirstTimeEmptyState', '\n}\n')).toContain('<FeelingDoor');
  expect(between(card, 'function ReturningEmptyState(', '\n}\n')).toContain('<FeelingDoor');
});

it('has a row on You', () => {
  const row = between(src('app/(tabs)/(you)/index.tsx'), 'icon={HeartIcon}', '/>');
  expect(row).toContain('label="How are you?"');
  expect(row).toContain("router.push('/feelings')");
});
