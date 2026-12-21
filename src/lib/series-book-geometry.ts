/** Fraction of the closed book occupied by its exposed page edges. */
export const SERIES_BOOK_PAPER_FRACTION = 0.078;

/** Oblique projection. The front board stays square to the reader for legibility. */
export function projectBook(width: number, height: number) {
  const frontWidth = width * (1 - SERIES_BOOK_PAPER_FRACTION);
  const frontHeight = height * 0.956;
  const point = (x: number, y: number, depth: number) =>
    [
      x * frontWidth + depth * (width - frontWidth),
      y * frontHeight + depth * (height - frontHeight),
    ] as const;
  return { frontWidth, frontHeight, point };
}

// Advances measured in the bundled PP Editorial New Light at 100 px.
const UPPER = [
  67, 61, 64, 71, 60, 58, 70, 75, 34, 45, 71, 58, 92, 73, 67, 58, 67, 63, 50, 60, 72, 69, 95, 71, 65, 54,
];
const LOWER = [
  44, 48, 39, 48, 42, 30, 46, 51, 26, 24, 50, 25, 74, 52, 47, 48, 46, 36, 36, 33, 49, 48, 69, 46, 46, 39,
];
function advance(word: string) {
  let width = 0;
  for (const c of word) {
    const code = c.charCodeAt(0);
    width += UPPER[code - 65] ?? LOWER[code - 97] ?? (code > 255 ? 100 : 54);
  }
  return width / 100;
}

/** Balance a fixed-size printed title. Native auto-fit still handles font substitutions. */
export function bookTitle(title: string, width: number, height: number) {
  const words = title.trim().split(/\s+/);
  const widths = words.map(advance);
  const space = 0.21;
  let best = { text: title, fontSize: 0 };
  for (let count = 1; count <= Math.max(1, Math.min(8, Math.floor(words.length / 2))); count++) {
    let remaining = widths.reduce((sum, value) => sum + value + space, 0);
    const lines: string[] = [];
    let widest = 0;
    let start = 0;
    for (let rows = count; rows > 0; rows--) {
      const target = remaining / rows;
      let used = 0;
      let end = start;
      while (end < words.length - (rows - 1) * 2) {
        const next = used + widths[end] + space;
        if (rows > 1 && end - start >= 2 && next - target >= target - used) break;
        used = next;
        end++;
      }
      lines.push(words.slice(start, end).join(' '));
      widest = Math.max(widest, used - space);
      remaining -= used;
      start = end;
    }
    const fontSize = Math.min(width * 0.21, (width * 0.94) / widest, height / (count * 1.46));
    if (fontSize > best.fontSize) best = { text: lines.join('\n'), fontSize };
  }
  return best;
}
