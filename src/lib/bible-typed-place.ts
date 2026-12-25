import { BIBLE_BOOKS, BOOK_BY_ID, referenceToRoute, resolveBookName, type BibleBookInfo, type ParsedReference } from '@/lib/bible-constants';

const MOST_BOOKS = 5;
/** A shorter word by itself is too often another word: "names" is not James. */
const SHORTEST_TO_MEND = 7;
const PSALMS = 19;
const NAMES = [...BIBLE_BOOKS.map(({ id, name }) => ({ id, name: name.toLowerCase() })), { id: PSALMS, name: 'psalm' }];
/** A place once `asPlace` has written it out: "1 cor 13:4-7". */
const PLACE = /^(.*[a-z])\s*(\d{1,3})(?::(\d{1,3}))?(?:-(\d{1,3})(:\d{1,3})?)?$/;

/** How many letters are added, missing, wrong or swapped with the next. */
function slips(typed: string, name: string): number {
  let before: number[] = [];
  let row = Array.from({ length: name.length + 1 }, (_, index) => index);
  for (let i = 1; i <= typed.length; i += 1) {
    const next = [i];
    for (let j = 1; j <= name.length; j += 1) {
      next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (typed[i - 1] === name[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && typed[i - 1] === name[j - 2] && typed[i - 2] === name[j - 1]) next[j] = Math.min(next[j], before[j - 2] + 1);
    }
    before = row;
    row = next;
  }
  return row[name.length];
}

/** Small letters, single spaces, no dots or commas after words or at the end, and "First Cor" as "1 cor". */
const tidy = (typed: string) => typed.trim().toLowerCase().replace(/\s+/g, ' ').replace(/([a-z])[.,]/g, '$1').replace(/[.,;!?]+$/, '')
  .replace(/^(?:1st|first) /, '1 ').replace(/^(?:2nd|second) /, '2 ').replace(/^(?:3rd|third) /, '3 ')
  .replace(/^([123])(?=[a-z])/, '$1 ');

/** "ii tim chapter 3 verses 16 to 17" as "2 tim 3:16-17". */
const asPlace = (tidied: string) => tidied
  .replace(/^i{1,3} /, (roman) => `${roman.length - 1} `)
  .replace(/ (?:chapters?|ch) ?(?=\d)/, ' ')
  .replace(/(\d) ?(?:to|through|thru|and|[-‐-―−]) ?(?=\d)/g, '$1-')
  .replace(/(\d) ?(?:verses?|vv|vs?) ?(?=\d)/, '$1:')
  .replace(/ (?:verses?|vv|vs?) ?(?=\d)/, ' ')
  .replace(/(\d)(?: ?[:.,] ?| )(?=\d)/g, '$1:');

const sorted = (word: string) => [...word].sort().join('');

/** The one book whose name is nearest, if no more letters than this are off. */
function nearestBook(typed: string, most: number): number | null {
  const near = NAMES
    // The first sign has to be right: it is the number in "1 Peter", and "truth" is not Ruth.
    .filter(({ name }) => name[0] === typed[0] && Math.abs(name.length - typed.length) <= most)
    // In a short word only swapped letters count: "jhon" is John, but "like" is not Luke.
    .filter(({ name }) => typed.length > 4 || sorted(name) === sorted(typed))
    .map(({ id, name }) => ({ id, off: slips(typed, name) }))
    .filter(({ off }) => off <= most)
    .sort((a, b) => a.off - b.off);
  const isTie = near.some(({ id, off }) => off === near[0].off && id !== near[0].id);
  return near.length > 0 && !isTie ? near[0].id : null;
}

function bookTyped(typed: string, most: number): number | null {
  const known = resolveBookName(typed);
  if (known !== null) return known;
  const starting = typed.length >= 3 ? BIBLE_BOOKS.filter((book) => book.name.toLowerCase().startsWith(typed)) : [];
  return starting.length === 1 ? starting[0].id : nearestBook(typed, most);
}

/**
 * The place that someone typed or said, written the way people do on a phone.
 * Only the search field reads this loosely; a reference in stored text has to be exact.
 */
export function placeTyped(typed: string): ParsedReference | null {
  const exact = referenceToRoute(typed);
  if (exact) return exact;
  const match = PLACE.exec(asPlace(tidy(typed)));
  if (!match) return null;
  const [, name, chapter, verse, end, endsInAnother] = match;
  const bookId = bookTyped(name, name.length >= 8 ? 2 : 1);
  if (bookId === null) return null;
  const book = BOOK_BY_ID[bookId];
  // What runs over several chapters ("Matthew 5-7") opens where it starts.
  const isInOne = !endsInAnother && (verse !== undefined || book.chapterCount === 1);
  return referenceToRoute(`${book.name} ${chapter}${verse ? `:${verse}` : ''}${end && isInOne ? `-${end}` : ''}`);
}

/** The books that typed words can mean: "Jo" is five of them, "Peter" two, and "Jn" is John. */
export function booksTyped(typed: string): BibleBookInfo[] {
  const start = tidy(typed);
  if (!start) return [];
  const known = start.length >= SHORTEST_TO_MEND ? bookTyped(start, 1) : resolveBookName(start);
  return BIBLE_BOOKS.filter(({ id, name }) => {
    const full = name.toLowerCase();
    // From four letters on, so that "the" is not Thessalonians.
    return id === known || full.startsWith(start) || (start.length > 3 && full.replace(/^\d /, '').startsWith(start));
  }).slice(0, MOST_BOOKS);
}
