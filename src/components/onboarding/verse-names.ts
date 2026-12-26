import { Spacing } from '@/constants/spacing';

/** Room for the longest name, and how tall a name is with the air around it. */
export const NAME_WIDTH = 124;
export const NAME_HEIGHT = Spacing['5'];
/** How far the words of most names reach from their light. */
const WORDS_WIDTH = NAME_WIDTH * 0.7;
/** From the light to its name. */
const BESIDE = Spacing['3'];

/** Puts each name beside its light, toward the middle of the page, and keeps one from lying on another, or on another's light, or on the words that begin at `floor`. */
export function placeNames(places: readonly { n: number; x: number; y: number }[], width: number, floor = Infinity) {
  const names = places.map(({ n, x, y }) => {
    const toLeft = x > width / 2;
    return { n, toLeft, left: toLeft ? x - BESIDE - NAME_WIDTH : x + BESIDE, top: y - NAME_HEIGHT / 2 };
  }).sort((a, b) => a.top - b.top);
  const crosses = (one: { left: number }, other: { left: number }) => one.left < other.left + NAME_WIDTH && other.left < one.left + NAME_WIDTH;
  names.forEach((name, i) => {
    for (const other of names.slice(0, i)) {
      if (crosses(name, other) && name.top < other.top + NAME_HEIGHT) name.top = other.top + NAME_HEIGHT;
    }
    // Another light in its row stays clear: the name begins on the far side of it.
    const from = name.toLeft ? name.left + NAME_WIDTH - WORDS_WIDTH : name.left;
    const inRow = places.filter(({ x, y }) => Math.abs(y - name.top - NAME_HEIGHT / 2) < NAME_HEIGHT / 2 && x > from && x < from + WORDS_WIDTH);
    if (inRow.length > 0) {
      name.left = name.toLeft
        ? Math.max(0, Math.min(...inRow.map(({ x }) => x)) - BESIDE - NAME_WIDTH)
        : Math.min(width - NAME_WIDTH, Math.max(...inRow.map(({ x }) => x)) + BESIDE);
    }
  });
  for (let i = names.length - 1; i >= 0; i -= 1) {
    const name = names[i];
    name.top = Math.min(name.top, floor - NAME_HEIGHT);
    for (const under of names.slice(i + 1)) {
      if (crosses(name, under) && under.top - name.top < NAME_HEIGHT) name.top = under.top - NAME_HEIGHT;
    }
  }
  return names;
}
