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

it('is behind each need on Today, and in its list of everything', () => {
  expect(src('components/home/TodayBoxes.tsx')).toContain("router.push({ pathname: '/feelings', params: { feeling } })");
  expect(src('lib/today-boxes.ts')).toContain("way: { to: '/feelings' }");
});

it('has a row on You', () => {
  const row = between(src('app/(tabs)/(you)/index.tsx'), 'icon={HeartIcon}', '/>');
  expect(row).toContain('label="How are you?"');
  expect(row).toContain("router.push('/feelings')");
});
