import type { Box } from './reveal-touch';

/** A line of the title as it was set. */
export interface TitleLine {
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Part of a line: from the end of `before` to the end of `upTo`. */
export interface LineCut {
  line: number;
  before: string;
  upTo: string;
}

const MOST = 4;
/** A word reaches a little past its measured ends. */
const AIR = 3;

/** The title in up to four pieces, none of them across two lines, with the words shared out evenly. */
export function cutTitle(lines: readonly { text: string }[]): LineCut[] {
  const words = lines.map((line) => line.text.trim().split(/\s+/).filter(Boolean));
  const longest = Math.max(1, ...words.map((line) => line.length));
  const cut = (most: number) => words.flatMap((line, index) => {
    const pieces: LineCut[] = [];
    for (let from = 0; from < line.length; from += most) {
      pieces.push({ line: index, before: line.slice(0, from).join(' '), upTo: line.slice(0, from + most).join(' ') });
    }
    return pieces;
  });
  for (let most = 1; most < longest; most += 1) {
    const pieces = cut(most);
    if (pieces.length <= MOST) return pieces;
  }
  // More lines than pieces: the title stays whole.
  return words.length <= MOST ? cut(longest) : [];
}

/** Where the pieces stand. `widthOf` is how wide the start of a line is. Null until every one it needs is known. */
export function pieceBoxes(lines: readonly TitleLine[], cuts: readonly LineCut[], widthOf: (cut: { line: number; text: string }) => number | undefined): Box[] | null {
  const boxes: Box[] = [];
  for (const { line, before, upTo } of cuts) {
    const { x, y, width, height, text } = lines[line];
    const from = before ? widthOf({ line, text: before }) : 0;
    const to = upTo.length >= text.trim().length ? width : widthOf({ line, text: upTo });
    if (from === undefined || to === undefined) return null;
    boxes.push([x + from + (before ? AIR : -AIR), y, x + to + AIR, y + height]);
  }
  return boxes;
}
