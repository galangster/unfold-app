import { figureOutline, planSky, SKY_FIGURES } from '../sky-figures';
import { leafAt, plateBox, platePlace, plateSvg, seriesPlate } from '../series-plate';

jest.mock('react-native-reanimated', () => ({ Easing: { bezier: () => () => 0, in: () => undefined, out: () => undefined, inOut: () => undefined } }));

const figure = SKY_FIGURES[0];
const { box, height } = plateBox(340, 460);
const draw = (kept: boolean[], drawn = figure) => seriesPlate({ seed: 'one', figure: drawn, kept, box });
const days = (count: number, read: number) => Array.from({ length: count }, (_, day) => day < read);

describe('a series as an open book', () => {
  it('sends up one line for each day read, and it ends at that day’s star', () => {
    const plate = draw([true, false, true, false, false]);
    expect(plate.days.map(({ day }) => day).sort()).toEqual([0, 2]);
    const round = (n: number) => Math.round(n * 100) / 100;
    for (const { day, path } of plate.days) {
      expect(path.endsWith(`${round(plate.stars[day].x)} ${round(plate.stars[day].y)}`)).toBe(true);
    }
    expect(plate.stars.map(({ lit }) => lit)).toEqual([true, false, true, false, false]);
  });

  it('draws the picture itself only once every day of it was read', () => {
    const whole = (figureOutline(figure).match(/M/g) ?? []).length || figure.lines.length;
    expect(whole).toBeGreaterThan(0);
    expect(draw(days(7, 7)).outline.match(/M/g)).toHaveLength(figure.lines.length);
    const { stars, lines } = planSky(figure, 7);
    expect(stars).toHaveLength(7);
    expect(draw(days(7, 6)).outline.match(/M/g) ?? []).toHaveLength(lines.filter(({ from, to }) => from < 6 && to < 6).length);
    expect(draw(days(7, 0))).toMatchObject({ outline: '', days: [] });
  });

  it('turns a leaf from the one page to the other, and never below the book', () => {
    const { book } = box;
    for (const deep of [0, 0.5, 1]) {
      const [lies, turned] = [leafAt(book, 1, deep, 0), leafAt(book, 1, deep, 1)];
      expect(lies.x - book.x).toBeCloseTo(book.x - turned.x);
      expect(lies.y).toBeCloseTo(turned.y);
      let before = lies.x;
      for (let turn = 0.05; turn <= 1; turn += 0.05) {
        const edge = leafAt(book, 1, deep, turn);
        expect(edge.x).toBeLessThan(before);
        expect(edge.y).toBeLessThanOrEqual(book.y);
        expect(leafAt(book, 0, deep, turn).x).toBe(book.x);
        before = edge.x;
      }
    }
  });

  it('looks the same each time, and has its own quiet stars for each series', () => {
    expect(draw(days(5, 5))).toEqual(draw(days(5, 5)));
    expect(seriesPlate({ seed: 'two', figure, kept: days(5, 5), box }).dust).not.toEqual(draw(days(5, 5)).dust);
  });

  it.each([[280, 200], [340, 460], [382, 300], [1000, 440]])('keeps every picture and the book inside %d wide and %d tall', (width, tallest) => {
    const room = plateBox(width, tallest);
    expect(room.height).toBeLessThanOrEqual(tallest);
    const place = platePlace(room.box);
    for (const { points } of SKY_FIGURES) {
      for (const [x, y] of points) {
        const at = place({ x, y });
        expect(at.x).toBeGreaterThan(0);
        expect(at.x).toBeLessThan(width);
        expect(at.y).toBeGreaterThan(0);
        // Room for the days to climb.
        expect(at.y).toBeLessThan(room.box.book.y - room.box.book.page * 0.36);
      }
    }
    expect(room.box.book.x - room.box.book.page).toBeGreaterThan(0);
    expect(room.box.book.y).toBeLessThan(room.height);
  });

  it.each([1, 3, 7, 40, 365])('has a number in every place for %d days, in the drawing and on paper', (count) => {
    const svg = plateSvg(draw(days(count, count)), { line: '#8a6a2f', light: '#8a6a2f', paper: true }, 'a series/1');
    expect(svg).not.toMatch(/NaN|undefined|Infinity/);
    expect(svg.match(/id="plate-aseries1-star"/g)).toHaveLength(1);
    expect(height).toBeGreaterThan(0);
  });
});
