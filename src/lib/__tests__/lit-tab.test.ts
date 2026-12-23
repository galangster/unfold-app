import { litTabGroup } from '@/lib/lit-tab';
import { isVisibleTabGroup } from '@/lib/visible-tabs';

it('lights the tab the reader is in', () => {
  expect(litTabGroup('(today)', '(journal)')).toBe('(today)');
});

it('keeps the last tab lit deeper inside You, and lets the page name its own', () => {
  expect(litTabGroup('(you)', '(you)', '(today)')).toBe('(today)');
  expect(litTabGroup('(you)', undefined, '(bible)')).toBe('(bible)');
  expect(litTabGroup('(you)', '(journal)', '(today)')).toBe('(journal)');
});

it('keeps the tab a You page was opened from lit, and none when a link landed in You', () => {
  expect(litTabGroup('(you)', '(journal)')).toBe('(journal)');
  expect(isVisibleTabGroup(litTabGroup('(you)', '(you)'))).toBe(false);
  expect(isVisibleTabGroup(litTabGroup('(you)', undefined))).toBe(false);
});
