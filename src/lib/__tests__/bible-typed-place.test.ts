import { BIBLE_BOOKS, BOOK_BY_ID, referenceToRoute } from '../bible-constants';
import { booksTyped, placeTyped } from '../bible-typed-place';

function read(typed: string): string | null {
  const place = placeTyped(typed);
  if (!place) return null;
  const verses = place.verse === undefined ? '' : `:${place.verse}${place.verseEnd === undefined ? '' : `-${place.verseEnd}`}`;
  return `${BOOK_BY_ID[place.bookId].name} ${place.chapter}${verses}`;
}

it.each([
  ['john 3:16', 'John 3:16'],
  ['John 3 16', 'John 3:16'],
  ['rom 8.28', 'Romans 8:28'],
  ['rom 8, 28', 'Romans 8:28'],
  ['2 tim 3 16-17', '2 Timothy 3:16-17'],
  ['john chapter 3 verse 16', 'John 3:16'],
  ['psalm 23 verses 1 to 3', 'Psalms 23:1-3'],
  ['Romans 8 v 28', 'Romans 8:28'],
  ['Romans 8 v28', 'Romans 8:28'],
  ['First Corinthians 13', '1 Corinthians 13'],
  ['2nd peter 1', '2 Peter 1'],
  ['Matt 5-7', 'Matthew 5'],
  ['eccles 3', 'Ecclesiastes 3'],
  ['revelations 3', 'Revelation 3'],
  ['jhon 3', 'John 3'],
  ['philipians 4 6', 'Philippians 4:6'],
  ['1 thesalonians 5', '1 Thessalonians 5'],
  ['1thesalonians 5', '1 Thessalonians 5'],
  ['mathew 5', 'Matthew 5'],
  ['jude 5', 'Jude 1:5'],
  ['jude verse 5', 'Jude 1:5'],
  ['jude 5 to 7', 'Jude 1:5-7'],
  ['1 Cor. 13:4', '1 Corinthians 13:4'],
  ['2 Tim. 3 16', '2 Timothy 3:16'],
  ['third john 1 4', '3 John 1:4'],
  ['ii tim 3 16', '2 Timothy 3:16'],
  ['john ch. 3 v. 16', 'John 3:16'],
  ['john 3v16', 'John 3:16'],
  ['psalm 119 vs 105', 'Psalms 119:105'],
  ['john 3 verses 16 and 17', 'John 3:16-17'],
  ['john 3:16 through 18', 'John 3:16-18'],
  ['john 3:16\u201118', 'John 3:16-18'],
  ['gen 1:1-2:3', 'Genesis 1:1'],
  ['pslam 23', 'Psalms 23'],
  // Two spaces on a phone put a full stop.
  ['john 3:16. ', 'John 3:16'],
  ['John, chapter 3, verse 16', 'John 3:16'],
  ['habbakuk 2', 'Habakkuk 2'],
  ['phillipians 4', 'Philippians 4'],
])('reads %s', (typed, place) => expect(read(typed)).toBe(place));

it('reads every book by its name and its short name, however the verse is set off', () => {
  for (const book of BIBLE_BOOKS) {
    for (const name of [book.name, book.abbreviation, `${book.abbreviation}.`]) {
      for (const typed of [`${name} 1 2`, `${name} 1.2`, `${name} chapter 1 verse 2`]) {
        expect([typed, read(typed)]).toEqual([typed, `${book.name} 1:2`]);
      }
    }
  }
});

it.each(['love', 'love 3', '40 days', 'about 3', 'jesus 12', 'jo 3', 'peter 3', 'john 99', 'psalm 151 2', '', '3 16', 'the 12', 'truth 1', 'like 10', 'mary 3', 'names 2', 'judes 3', 'hearers 3', '4 peter 1', 'constructor 3', 'constructor 3 4'])(
  'leaves %s to the word search',
  (typed) => expect(placeTyped(typed)).toBeNull(),
);

it('stays out of stored references, which have to be exact', () => {
  expect(referenceToRoute('John 3 16')).toBeNull();
});

const books = (typed: string) => booksTyped(typed).map((book) => book.name);

it('names the books that words can mean', () => {
  expect(books('jo')).toEqual(['Joshua', 'Job', 'Joel', 'Jonah', 'John']);
  expect(books('jn')).toEqual(['John']);
  expect(books('peter')).toEqual(['1 Peter', '2 Peter']);
  expect(books('second kings')).toEqual(['2 Kings']);
  expect(books('philipians')).toEqual(['Philippians']);
});

it.each(['names', 'judea', 'judged', 'mary', 'romance', 'humans', 'kindness', 'forgiveness', 'strength', 'the', 'revolution', 'relation', 'numbered', 'constructor'])('sees no book in %s', (typed) => {
  expect(books(typed)).toEqual([]);
});
