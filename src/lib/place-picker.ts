/**
 * Where the books, chapters and verses of the place picker stand. A finger
 * slides over them without lifting, so their places are worked out here and not
 * measured: the light under the finger and the words can't disagree.
 */
import { BOOK_BY_ID, OT_BOOKS, citationBookName } from '@/lib/bible-constants';
import { LAMP_WIDTH } from '@/lib/lamp';

/**
 * Rows shorter than this are hard to hit. The books share one page all the same,
 * and so do the verses of a long chapter, on the smallest phones too: all of them
 * at once was chosen over a page that scrolls. A finger that lands beside its
 * place slides onto it, the title says where it is before it lifts, and a screen
 * reader reaches every one.
 */
const LOWEST_ROW = 36;
/** A finger covers more than this, so taller rows of books only add travel. */
const TALLEST_ROW = 46;
const TALLEST_ROW_WIDE = 54;
/** The Testaments stand apart by this share of a row. */
const BETWEEN = 0.45;
const WIDE = 560;

export interface PickRoom {
  width: number;
  /** Where the cells may begin and end. */
  top: number;
  bottom: number;
}

export interface PickGrid {
  /** Names the grid, so a touch that began on another one is known. */
  id: string;
  count: number;
  columns: number;
  x: number;
  y: number;
  cellWidth: number;
  cellHeight: number;
  /** The first cell of the New Testament, which starts a row of its own. */
  breakAt: number;
}

export interface PickCell { x: number; y: number; width: number; height: number }

/** The place a cell stands in, counted from the corner of the picker. */
export function pickCell(grid: PickGrid, index: number): PickCell {
  'worklet';
  const after = grid.breakAt > 0 && index >= grid.breakAt;
  const place = after ? index - grid.breakAt : index;
  const rowsBefore = after ? Math.ceil(grid.breakAt / grid.columns) + BETWEEN : 0;
  return {
    x: grid.x + (place % grid.columns) * grid.cellWidth,
    y: grid.y + (rowsBefore + Math.floor(place / grid.columns)) * grid.cellHeight,
    width: grid.cellWidth,
    height: grid.cellHeight,
  };
}

/** Where the line between the Testaments stands. */
export const testamentLine = (grid: PickGrid): number => pickCell(grid, grid.breakAt).y - (grid.cellHeight * BETWEEN) / 2;

/** The cell under a finger, or -1. */
export function pickAt(grid: PickGrid, x: number, y: number): number {
  'worklet';
  const column = Math.floor((x - grid.x) / grid.cellWidth);
  if (column < 0 || column >= grid.columns) return -1;
  const row = (y - grid.y) / grid.cellHeight;
  if (row < 0) return -1;
  const first = grid.breakAt > 0 ? Math.ceil(grid.breakAt / grid.columns) : 0;
  const later = first > 0 && row >= first;
  if (later && row < first + BETWEEN) return -1;
  const index = later
    ? grid.breakAt + Math.floor(row - first - BETWEEN) * grid.columns + column
    : Math.floor(row) * grid.columns + column;
  return index < (later || grid.breakAt === 0 ? grid.count : grid.breakAt) ? index : -1;
}

/** Whether every book still fits on the page, in rows a finger can hit, with this much less room. */
export function hasRoomAbove(room: PickRoom, height: number): boolean {
  return (room.bottom - room.top - height) / bookRows(room) >= LOWEST_ROW;
}

const bookColumns = (room: PickRoom) => (room.width > WIDE ? 5 : 4);
const bookRows = (room: PickRoom) => {
  const columns = bookColumns(room);
  return Math.ceil(OT_BOOKS.length / columns) + BETWEEN + Math.ceil((66 - OT_BOOKS.length) / columns);
};

/** All 66 books on one page, with nothing to scroll. */
export function booksGrid(room: PickRoom, edge: number): PickGrid {
  const rows = bookRows(room);
  const cellHeight = Math.min(room.width > WIDE ? TALLEST_ROW_WIDE : TALLEST_ROW, (room.bottom - room.top) / rows);
  const columns = bookColumns(room);
  return {
    id: 'books',
    count: 66,
    columns,
    x: edge,
    y: room.top + (room.bottom - room.top - rows * cellHeight) / 2,
    cellWidth: (room.width - edge * 2) / columns,
    cellHeight,
    breakAt: OT_BOOKS.length,
  };
}

/** Chapters or verses. The grid opens around `near`, so the finger has the least way to go. */
export function numbersGrid({ id, count, room, edge, near }: {
  id: string;
  count: number;
  room: PickRoom;
  edge: number;
  near: { x: number; y: number } | null;
}): PickGrid {
  const wide = room.width > WIDE;
  const columns = count <= 4 ? Math.max(1, count) : count <= 30 ? 5 : count <= 66 ? 6 : count <= 100 ? 8 : wide ? 12 : 9;
  const rows = Math.ceil(count / columns);
  const cellWidth = Math.min((room.width - edge * 2) / columns, count <= 30 ? 70 : 62);
  const height = room.bottom - room.top;
  const cellHeight = Math.min(58, Math.max(LOWEST_ROW, cellWidth), height / rows);
  const width = cellWidth * columns;
  const within = (at: number, from: number, to: number) => Math.max(from, Math.min(to, at));
  const middle = { x: room.width / 2, y: room.top + height / 2 };
  const { x, y } = near ?? middle;
  return {
    id,
    count,
    columns,
    // A wide grid fills the page, and one that fills it stands in its middle.
    x: within((count <= 30 ? x : middle.x) - width / 2, edge, room.width - edge - width),
    y: within(y - (rows * cellHeight) / 2, room.top, room.bottom - rows * cellHeight),
    cellWidth,
    cellHeight,
    breakAt: 0,
  };
}

/** The three names too long for a quarter of a phone. */
const SHORT: Record<number, string> = { 22: 'Song of Sol.', 52: '1 Thess.', 53: '2 Thess.' };

/** A book as the picker and its button write it: whole, save for three. */
export function pickName(bookId: number): string {
  return SHORT[bookId] ?? BOOK_BY_ID[bookId]?.name ?? '';
}

/** "Psalm 23", "Song of Sol. 2" */
export const pickPlace = (bookId: number, chapter: number) => `${citationBookName(pickName(bookId))} ${chapter}`;

/** Room a number on the verse line needs, and a dot. */
const NUMBER_NEEDS = 30;
const DOT_NEEDS = 6;

/** What stands on a line of all the verses: the first and the last, round numbers between, and dots where they fit. */
export function stripMarks(count: number, width: number): { verse: number; x: number; named: boolean }[] {
  if (count < 1) return [];
  const step = count > 1 ? width / (count - 1) : 0;
  const every = [1, 2, 5, 10, 20, 25, 50].find((by) => step * by >= NUMBER_NEEDS) ?? count;
  const named = (verse: number) => verse === 1 || verse === count
    || (verse % every === 0 && step * (verse - 1) >= NUMBER_NEEDS && step * (count - verse) >= NUMBER_NEEDS);
  const near = (verse: number) => {
    const reach = Math.ceil((NUMBER_NEEDS / 2) / (step || 1)) - 1;
    for (let by = 1; by <= reach; by += 1) if (named(verse - by) || named(verse + by)) return true;
    return false;
  };
  const marks: { verse: number; x: number; named: boolean }[] = [];
  for (let verse = 1; verse <= count; verse += 1) {
    if (named(verse)) marks.push({ verse, x: step * (verse - 1), named: true });
    else if (step >= DOT_NEEDS && !near(verse)) marks.push({ verse, x: step * (verse - 1), named: false });
  }
  return marks;
}

/** The place button is of use from this width on: a short name and a number. */
const LEAST_BUTTON = 76;

/** Room for the place button at the right of the page, clear of where the lamp answers a finger. */
export function besideLamp({ left, right, lamp }: { left: number; right: number; lamp: number }): { right: number; width: number } {
  const start = lamp + LAMP_WIDTH / 2;
  if (right - start >= LEAST_BUTTON) return { right, width: right - start };
  // The page ends about where the lamp stands, so the button is on its other side.
  const end = Math.min(right, lamp - LAMP_WIDTH / 2);
  return { right: end, width: end - left };
}
