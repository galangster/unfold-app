import { placeNames } from '../verse-names';

const at = (n: number, x: number, y: number) => ({ n, x, y });

it('puts each name on the side of its light that has room', () => {
  const [left, right] = placeNames([at(1, 80, 100), at(2, 320, 200)], 393);
  expect(left.left).toBeGreaterThan(80);
  expect(right.left).toBeLessThan(320);
  expect(right.left).toBeGreaterThan(0);
});

it('keeps names of neighbouring lights from lying on each other', () => {
  const names = placeNames([at(1, 300, 100), at(2, 305, 104), at(3, 298, 107)], 393);
  names.slice(1).forEach((name, i) => expect(name.top - names[i].top).toBeGreaterThanOrEqual(20));
});

it('keeps a name off the other light in its row', () => {
  const names = placeNames([at(1, 300, 100), at(2, 270, 104)], 393);
  const name = names.find(({ n }) => n === 1)!;
  expect(name.left + 124).toBeLessThan(270);
});

it('keeps the lowest names over the words under the field, and still off each other', () => {
  const names = placeNames([at(1, 80, 300), at(2, 84, 330), at(3, 300, 100)], 393, 335);
  const top = (n: number) => names.find((name) => name.n === n)!.top;
  expect(top(2)).toBe(315);
  expect(top(1)).toBeLessThanOrEqual(295);
  expect(top(3)).toBe(90);
});
