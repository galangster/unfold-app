/** One line of a text as the phone set it. */
export interface SetLine { text: string; x: number; y: number; width: number; height: number; ascender?: number; descender?: number }

/** Where a word stands: its middle, the foot of its letters, how wide it is, and where its line begins. */
export type WordPlace = readonly [middle: number, foot: number, width: number, begins: number];

/** Where the letters stand in a line, for a phone that doesn't say. */
const FOOT = 0.68;

/**
 * Where each word of a text stands, from its lines. A phone tells the lines but
 * not the words in them, so within a line each takes the share its letters have.
 */
export function placesOf(words: readonly string[], lines: readonly SetLine[]): WordPlace[] {
  let line = 0;
  /** Letters before this line, and before this word. */
  let before = 0;
  let letters = 0;
  return words.map((word) => {
    while (line < lines.length - 1 && letters >= before + lines[line]!.text.length) {
      before += lines[line]!.text.length;
      line += 1;
    }
    const from = letters;
    letters += word.length + 1;
    const on = lines[line];
    if (!on) return [0, 0, 0, 0];
    const each = on.width / Math.max(1, on.text.trimEnd().length);
    const width = word.length * each;
    const { ascender, descender } = on;
    const up = Math.abs(ascender ?? 0);
    const foot = up ? (on.height - up - Math.abs(descender ?? 0)) / 2 + up : on.height * FOOT;
    return [on.x + (from - before) * each + width / 2, on.y + foot, width, on.x];
  });
}

export interface Star { x: number; y: number }

/** Stars this far apart can each be touched, as long as the reading isn't very long. */
const APART = 26;
/** The first one stands at the upper left, and there are at least and at most this many turns. */
const WINDS = { from: 2.55, least: 1, most: 5 } as const;

/** One star for each sentence, evenly along a line that winds inward to the last. */
export function starsOf(count: number, middle: Star, radius: number): Star[] {
  // The last one stands in the middle by itself, with the others no nearer to it than to each other.
  const near = Math.min(0.5, Math.max(1 / Math.sqrt(Math.max(1, count - 1)), APART / radius));
  const turns = Math.min(WINDS.most, Math.max(WINDS.least, (count * APART) / (Math.PI * radius)));
  return Array.from({ length: count }, (_, i) => {
    const left = i === count - 1 ? 0 : Math.sqrt(1 - (count > 2 ? i / (count - 2) : 0) * (1 - near * near));
    const angle = WINDS.from + turns * Math.PI * 2 * (1 - left);
    return { x: middle.x + Math.cos(angle) * radius * left, y: middle.y + Math.sin(angle) * radius * left };
  });
}

/** The star nearest to a finger, or -1 if none is within reach. */
export function starAt(stars: readonly Star[], x: number, y: number, reach: number): number {
  let nearest = -1;
  let away = reach;
  stars.forEach((star, i) => {
    const far = Math.hypot(star.x - x, star.y - y);
    if (far <= away) { away = far; nearest = i; }
  });
  return nearest;
}
