import TOUCHED from '@/constants/touched-verses.json';
import { VERSE_COUNT } from '@/components/light/verse-lights';
import { verseNumber } from '../verse-number';

it('finds the light of every verse a finger can find', () => {
  for (const [n, reference] of TOUCHED as [number, string, string][]) expect([reference, verseNumber(reference)]).toEqual([reference, n]);
});

it('counts from the first verse to the last, and takes the start of a passage', () => {
  expect(verseNumber('Genesis 1:1')).toBe(0);
  expect(verseNumber('Revelation 22:21')).toBe(VERSE_COUNT - 1);
  expect(verseNumber('Psalm 46:10-11')).toBe(verseNumber('Psalm 46:10'));
  expect(verseNumber('Isaiah 52:13–53:12')).toBe(verseNumber('Isaiah 52:13'));
  expect(verseNumber('Matthew 5:3, 5')).toBe(verseNumber('Matthew 5:3'));
});

it('has a light for every verse of the app’s own Bible, also where other translations count differently', () => {
  expect(verseNumber('Psalm 106:42')).toBe(verseNumber('Psalm 106:41')! + 1);
  expect(verseNumber('Lamentations 2:1')).toBe(verseNumber('Lamentations 1:22')! + 1);
  expect(verseNumber('Matthew 17:22')).toBe(verseNumber('Matthew 17:20')! + 1);
});

it('has no light for a verse that is not there', () => {
  for (const reference of [undefined, null, '', 'Hope 3:1', 'John 3:99', 'Matthew 17:21']) expect(verseNumber(reference)).toBeNull();
});
