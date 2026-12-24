/**
 * Three-way text merge for writing. `base` is the text both copies started
 * from. A line only one side changed takes that side's version, so an edit or
 * a deletion made on one device is kept. Where both sides rewrote the same
 * lines, both versions stay: a merge must never drop words someone wrote.
 */

const LETTER_OR_DIGIT = /^[\p{L}\p{N}]$/u;
/** A combining mark: an accent, or an emoji's variation selector. It belongs to the character before it. */
const MARK = /^\p{M}$/u;

/** The whole character that ends at `end` in `text`, a surrogate pair included. */
function characterBefore(text: string, end: number): string {
  const code = text.charCodeAt(end - 1);
  const pair = code >= 0xdc00 && code <= 0xdfff && end >= 2;
  return text.slice(pair ? end - 2 : end - 1, end);
}

/** The whole character that starts at `start` in `text`. */
function characterAt(text: string, start: number): string {
  const point = text.codePointAt(start);
  return point === undefined ? '' : String.fromCodePoint(point);
}

/** The character that ends at `end`, past any marks it carries: the base those marks attach to. */
function baseBefore(text: string, end: number): string {
  let at = end;
  while (at > 0) {
    const character = characterBefore(text, at);
    if (!MARK.test(character)) return character;
    at -= character.length;
  }
  return '';
}

/**
 * Whether `text` holds `part` as whole words. At an end of `part` that is a
 * letter or digit (its marks included, as in an accented letter), no letter
 * or digit runs on outside it. An end that is a space, punctuation or an
 * emoji already separates the words. Characters are read whole, so a
 * character outside the basic plane counts as one, and a mark right after
 * `part` means it stops inside a character.
 */
export function holdsWholeWords(text: string, part: string): boolean {
  if (!part) return false;
  const first = characterAt(part, 0);
  const startsWithMark = MARK.test(first);
  const startsInWord = startsWithMark || LETTER_OR_DIGIT.test(first);
  const endsInWord = LETTER_OR_DIGIT.test(baseBefore(part, part.length));
  for (let at = text.indexOf(part); at >= 0; at = text.indexOf(part, at + 1)) {
    const runsOnBefore = startsInWord && at > 0 && (startsWithMark || LETTER_OR_DIGIT.test(baseBefore(text, at)));
    const after = characterAt(text, at + part.length);
    const runsOnAfter = MARK.test(after) || (endsInWord && LETTER_OR_DIGIT.test(after));
    if (!runsOnBefore && !runsOnAfter) return true;
  }
  return false;
}

/** Past this many line pairs the comparison is skipped and both texts stay. */
const MAX_LINE_PAIRS = 4_000_000;

/** For each line of `from`, the matching line in `to`, or -1: one longest common subsequence. */
function matchLines(from: readonly string[], to: readonly string[]): number[] {
  const width = to.length + 1;
  const lengths = new Uint32Array((from.length + 1) * width);
  for (let i = from.length - 1; i >= 0; i -= 1) {
    for (let j = to.length - 1; j >= 0; j -= 1) {
      lengths[i * width + j] = from[i] === to[j]
        ? lengths[(i + 1) * width + j + 1] + 1
        : Math.max(lengths[(i + 1) * width + j], lengths[i * width + j + 1]);
    }
  }
  const matches = new Array<number>(from.length).fill(-1);
  let i = 0;
  let j = 0;
  while (i < from.length && j < to.length) {
    if (from[i] === to[j]) {
      matches[i] = j;
      i += 1;
      j += 1;
    } else if (lengths[(i + 1) * width + j] >= lengths[i * width + j + 1]) i += 1;
    else j += 1;
  }
  return matches;
}

/**
 * Whether `text` already says all of `part`: it holds it as whole words, or
 * it goes on from a phrase that was saved in the middle of a word.
 */
function holds(text: string, part: string): boolean {
  return holdsWholeWords(text, part) || (/\s/.test(part) && text.trimStart().startsWith(part));
}

/** Joins two pieces of writing with a blank line, or a new line inside a block of lines. */
function joinBoth(first: string, second: string, separator: string): string {
  if (!first.trim()) return second;
  if (!second.trim()) return first;
  return `${first.trimEnd()}${separator}${second.trimStart()}`;
}

/**
 * Both sides changed the same lines. When one holds the other, it stands for
 * both. When both only wrote on after the same words, those words are kept
 * once with each side's addition after them.
 */
function keepBoth(base: string, first: string, second: string, separator: string): string {
  if (holds(first, second.trim())) return first;
  if (holds(second, first.trim())) return second;
  const start = base.trimEnd();
  if (start && first.startsWith(start) && second.startsWith(start)) {
    const firstAddition = first.slice(start.length);
    const secondAddition = second.slice(start.length);
    // An addition that runs straight on is the end of a word or a sentence:
    // only a break lets the second one follow the first.
    if (/^\s/.test(secondAddition)) return `${first.trimEnd()}${secondAddition}`;
    if (/^\s/.test(firstAddition)) return `${second.trimEnd()}${firstAddition}`;
  }
  return joinBoth(first, second, separator);
}

type LineEdits = {
  /** For each base line, whether this side still has it. */
  kept: boolean[];
  /** The lines this side wrote, by the base line they come before. */
  added: string[][];
};

function editsFrom(base: readonly string[], lines: readonly string[]): LineEdits {
  const matches = matchLines(base, lines);
  const added: string[][] = Array.from({ length: base.length + 1 }, () => []);
  let gap = 0;
  let at = 0;
  matches.forEach((match, index) => {
    if (match < 0) return;
    added[gap].push(...lines.slice(at, match));
    gap = index + 1;
    at = match + 1;
  });
  added[gap].push(...lines.slice(at));
  return { kept: matches.map((match) => match >= 0), added };
}

/** Leaves out of `added` each line `other` added as well, so it reads once. */
function withoutLinesInBoth(added: string[][], other: string[][]): string[][] {
  const counts = new Map<string, number>();
  for (const line of other.flat()) if (line.trim()) counts.set(line, (counts.get(line) ?? 0) + 1);
  return added.map((lines) => lines.filter((line) => {
    const count = counts.get(line) ?? 0;
    if (count === 0) return true;
    counts.set(line, count - 1);
    return false;
  }));
}

/**
 * Merge two copies edited from `base`. `first` reads before `second` where
 * both wrote in the same place. With no base, both texts are kept. A line
 * leaves the text when either side took it out, and every line either side
 * wrote stays.
 */
export function mergeTextThreeWay(base: string, first: string, second: string): string {
  if (first === second || second === base) return first;
  if (first === base) return second;

  const baseLines = base.trim() ? base.split('\n') : [];
  const firstLines = first.split('\n');
  const secondLines = second.split('\n');
  if (baseLines.length * Math.max(firstLines.length, secondLines.length) > MAX_LINE_PAIRS) {
    return keepBoth('', first, second, '\n\n');
  }
  const mine = editsFrom(baseLines, firstLines);
  const theirs = editsFrom(baseLines, secondLines);
  const theirsOnly = withoutLinesInBoth(theirs.added, mine.added);

  const merged: string[] = [];
  for (let line = 0; line <= baseLines.length; line += 1) {
    const mineText = mine.added[line].join('\n');
    const theirsText = theirsOnly[line].join('\n');
    if (!theirsText.trim()) {
      merged.push(...(mine.added[line].length > 0 ? mine.added[line] : theirsOnly[line]));
    } else if (!mineText.trim()) merged.push(...theirsOnly[line]);
    else {
      let end = line;
      while (end < baseLines.length && !mine.kept[end] && !theirs.kept[end]) end += 1;
      // Paragraphs keep their blank line, and so do two whole texts.
      const whole = line === 0 && end === baseLines.length;
      const separator = whole || /^\s*\n/.test(theirsText) ? '\n\n' : '\n';
      merged.push(keepBoth(baseLines.slice(line, end).join('\n'), mineText, theirsText, separator));
    }
    if (line < baseLines.length && mine.kept[line] && theirs.kept[line]) merged.push(baseLines[line]);
  }
  return merged.join('\n');
}
