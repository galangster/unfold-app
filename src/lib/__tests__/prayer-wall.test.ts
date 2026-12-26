import { FADES, firstRow, lampSeed, NICHE, nearMiddle, nearSill, passesWords, scrollTo, wallHeight, wallLayout } from '@/lib/prayer-wall';

const lay = (width: number, height: number, lineHeight = width >= 600 ? 24 : 20, sides = { left: 0, right: 0 }) => wallLayout({ width, height, sides, top: 104, lineHeight, gutter: 20 });
const PAGES = [[320, 568], [375, 667], [402, 874], [440, 956], [669, 750], [750, 669], [1024, 1366], [1366, 1024]] as const;

describe.each(PAGES)('a page of %d by %d', (width, height) => {
  const wall = lay(width, height);

  it('fits its row, with lamps large enough to touch', () => {
    expect(wall.left).toBeGreaterThanOrEqual(19.9);
    expect(wall.cell.width).toBeGreaterThan(90);
    expect(wall.columns).toBeGreaterThanOrEqual(2);
  });

  it('draws every row that can be seen, wherever it is scrolled to', () => {
    expect(wall.rows * wall.columns).toBeLessThanOrEqual(wall.places);
    // The words are out by then, where the lamp of the app stands.
    expect((wall.rows - 1) * wall.cell.height).toBeGreaterThanOrEqual(height - wall.top - FADES.words.foot[1]);
  });

  it('leaves room for the words under the one that is near, and over the keyboard', () => {
    expect(height - nearSill(wall, 0)).toBeGreaterThan(300);
    expect(nearMiddle(wall, 1)).toBeLessThanOrEqual(nearMiddle(wall, 0));
    expect(nearSill(wall, 1)).toBeLessThan(height * 0.48);
  });
});

it.each([
  ['a closed iPhone Duo', 466, 678, { left: 0, right: 84 }],
  ['a page on its side with a wide inset', 678, 466, { left: 0, right: 84 }],
  ['a page with a wide inset on the left', 466, 678, { left: 84, right: 0 }],
] as const)('stands clear of the side on %s', (_, width, height, sides) => {
  const wall = lay(width, height, 20, sides);
  const end = wall.left + wall.cell.width * wall.columns;
  expect(wall.left).toBeGreaterThanOrEqual(sides.left + 19.9);
  expect(end).toBeLessThanOrEqual(width - sides.right - 19.9);
  // The lamp that is stood before is in the middle of the same room.
  expect(wall.middle).toBeCloseTo((wall.left + end) / 2);
  expect(wall.middle).toBeCloseTo((sides.left + width - sides.right) / 2);
  // Its neighbours' light is out before the side begins, and whole over the wall's own niches.
  const [out, whole, goes, gone] = wall.sideFades;
  if (sides.right) expect(gone).toBe(width - sides.right);
  else expect(goes).toBeGreaterThan(width);
  if (sides.left) expect(out).toBe(sides.left);
  else expect(whole).toBeLessThan(0);
  const beside = ((NICHE.width - NICHE.wide) / 2) * wall.scale;
  expect(whole).toBeLessThanOrEqual(wall.left + beside + 2);
  expect(goes).toBeGreaterThanOrEqual(end - beside - 2);
});

it('gives a low page the smaller lamp', () => {
  expect(lay(466, 678).low).toBe(true);
  expect(lay(375, 667).low).toBe(true);
  expect(lay(402, 874).low).toBe(false);
});

it('gives large words wider cells', () => {
  expect(lay(402, 874, 40).columns).toBe(2);
  expect(lay(402, 874).columns).toBe(3);
});

it('begins the drawing at the row that is at the top, and never past the last one', () => {
  expect(firstRow(-40, 180, 5, 9)).toBe(0);
  expect(firstRow(400, 180, 5, 9)).toBe(2);
  expect(firstRow(4000, 180, 5, 9)).toBe(4);
  expect(firstRow(400, 180, 5, 2)).toBe(0);
});

it('scrolls only as far as it has to', () => {
  const wall = lay(402, 874);
  expect(scrollTo(1, 0, 40, wall, 100)).toBe(0);
  const far = scrollTo(39, 0, 40, wall, 100);
  expect(far).toBeCloseTo(wallHeight(40, wall) - (874 - 104 - 100));
  // It is there now, so it stays.
  expect(scrollTo(39, far, 40, wall, 100)).toBe(far);
  // A short wall has nowhere to go.
  expect(scrollTo(2, 300, 3, wall, 100)).toBe(0);
});

it('tells lamps written one after another apart, always the same way', () => {
  const seeds = ['p1', 'p2', 'p3', 'p4'].map(lampSeed);
  expect(new Set(seeds.map(Math.floor)).size).toBeGreaterThan(1);
  expect(seeds.every((seed) => seed >= 1 && seed < 31)).toBe(true);
  expect(lampSeed('p1')).toBe(seeds[0]);
});

it('lets the words wait for a lamp that comes up from below them', () => {
  const wall = lay(402, 874);
  expect(passesWords(0, 0, wall, 0)).toBe(false);
  expect(passesWords(wall.columns * 3, 0, wall, 0)).toBe(true);
  // Scrolled up to the top of the page, the same lamp has no way to go.
  expect(passesWords(wall.columns * 3, wall.cell.height * 3, wall, 0)).toBe(false);
});
