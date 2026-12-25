import { placesInOtherBooks } from '@/lib/bible-recent-places';

const at = (bookId: number, chapter: number) => ({ bookId, bookName: `Book ${bookId}`, chapter, translation: 'BSB', lastReadAt: '' });

it('gives the latest place in each other book', () => {
  const places = placesInOtherBooks([at(43, 5), at(43, 4), at(19, 23), at(45, 8), at(19, 1)], 43);
  expect(places.map(({ bookId, chapter }) => [bookId, chapter])).toEqual([[19, 23], [45, 8]]);
  expect(placesInOtherBooks([at(43, 5)], 43)).toEqual([]);
  expect(placesInOtherBooks(Array.from({ length: 20 }, (_, index) => at(index + 1, 1)), 1)).toHaveLength(8);
});
