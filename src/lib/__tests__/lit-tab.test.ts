import { litTabGroup } from '@/lib/lit-tab';
import { isVisibleTabGroup } from '@/lib/visible-tabs';

it('lights the tab the reader is in', () => {
  expect(litTabGroup('(today)', '(journal)')).toBe('(today)');
});

it('keeps the tab a You page was opened from lit, and none when it came from You', () => {
  expect(litTabGroup('(you)', '(journal)')).toBe('(journal)');
  expect(isVisibleTabGroup(litTabGroup('(you)', '(you)'))).toBe(false);
  expect(isVisibleTabGroup(litTabGroup('(you)', undefined))).toBe(false);
});
