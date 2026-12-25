import TOUCHED from '@/constants/touched-verses.json';
import { verseNumber } from '../verse-number';

it('finds the light of every verse a finger can find', () => {
  for (const [n, reference] of TOUCHED as [number, string, string][]) expect([reference, verseNumber(reference)]).toEqual([reference, n]);
});

it('counts from the first verse to the last, and takes the start of a passage', () => {
  expect(verseNumber('Genesis 1:1')).toBe(0);
  expect(verseNumber('Revelation 22:21')).toBe(31_083);
  expect(verseNumber('Psalm 46:10-11')).toBe(verseNumber('Psalm 46:10'));
});

it('has no light for a verse that is not there', () => {
  for (const reference of [undefined, null, '', 'Hope 3:1', 'John 3:99', 'Matthew 17:21']) expect(verseNumber(reference)).toBeNull();
});
