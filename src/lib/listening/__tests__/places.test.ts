import { placesOf, starAt, starsOf } from '../places';

const line = (text: string, y: number, width: number) => ({ text, x: 0, y, width, height: 30 });

describe('placesOf', () => {
  it('puts each word on its line, by its share of the letters', () => {
    const places = placesOf(['ab', 'cd', 'efg'], [line('ab cd ', 0, 50), line('efg', 30, 30)]);
    expect(places.map(([middle, , width]) => [middle, width])).toEqual([[10, 20], [40, 20], [15, 30]]);
    expect(places[0]![1]).toBe(places[1]![1]);
    expect(places[2]![1]).toBeGreaterThan(30);
  });
  it('finds the foot of the letters where the phone says how tall they are', () => {
    const [place] = placesOf(['a'], [{ ...line('a', 0, 10), ascender: 16, descender: -4 }]);
    expect(place![1]).toBe(21);
  });
  it('keeps a last word that the lines have lost on the last line', () => {
    expect(placesOf(['a', 'b'], [line('a', 0, 10)])[1]![3]).toBe(0);
    expect(placesOf(['a'], [])).toEqual([[0, 0, 0, 0]]);
  });
});

describe('the sky of sentences', () => {
  const middle = { x: 200, y: 300 };
  it.each([1, 2, 15, 60])('has a star for each of %s sentences, and ends in the middle', (count) => {
    const stars = starsOf(count, middle, 150);
    expect(stars).toHaveLength(count);
    expect(stars.at(-1)!.x).toBeCloseTo(middle.x);
    expect(stars.at(-1)!.y).toBeCloseTo(middle.y);
    stars.forEach(({ x, y }) => expect(Math.hypot(x - middle.x, y - middle.y)).toBeLessThanOrEqual(150.01));
  });
  it.each([[15, 123], [40, 150], [60, 150], [80, 150]])('keeps %s stars far enough apart to touch', (count, radius) => {
    const stars = starsOf(count, middle, radius);
    stars.forEach((star, i) => stars.slice(i + 1).forEach((other) => expect(Math.hypot(star.x - other.x, star.y - other.y)).toBeGreaterThan(20)));
  });
  it('gives the star nearest a finger, and none out of reach', () => {
    const stars = [{ x: 0, y: 0 }, { x: 20, y: 0 }];
    expect(starAt(stars, 14, 0, 30)).toBe(1);
    expect(starAt(stars, 90, 0, 30)).toBe(-1);
  });
});
