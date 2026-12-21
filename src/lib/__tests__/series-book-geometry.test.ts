import { bookTitle, projectBook, SERIES_BOOK_PAPER_FRACTION } from '../series-book-geometry';

it.each([
  [68, 94],
  [196, 280],
  [660, 920],
])('fits the %i × %i closed book and matches the opening hinge', (width, height) => {
  const { frontWidth, frontHeight, point } = projectBook(width, height);
  expect(frontWidth).toBeCloseTo(width * (1 - SERIES_BOOK_PAPER_FRACTION));
  expect(frontHeight).toBeLessThan(height);
  expect(point(1, 1, 0)).toEqual([frontWidth, frontHeight]);
  expect(point(1, 1, 1)).toEqual([width, height]);
  const [pageX, pageY] = point(0.99, 0.99, 0.85);
  expect(pageX).toBeGreaterThan(frontWidth);
  expect(pageY).toBeGreaterThan(frontHeight);
  expect(pageX).toBeLessThan(width);
  expect(pageY).toBeLessThan(height);
});

it.each([
  'Our Daily Bread',
  'The Quiet Work of Grace',
  'The Kingdom in Ordinary Things',
  'Moving Through a Long Season of Uncertainty with Grace and Hope',
])('fits %s without stranded words', (title) => {
  const fit = bookTitle(title, 66, 72);
  const lines = fit.text.split('\n');
  expect(lines.join(' ')).toBe(title);
  expect(lines.every((line) => line.split(' ').length > 1)).toBe(true);
  expect(fit.fontSize * 1.4 * lines.length).toBeLessThanOrEqual(72);
  expect(bookTitle(title, 132, 144).fontSize).toBeCloseTo(fit.fontSize * 2);
});
