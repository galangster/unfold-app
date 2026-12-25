import { BIBLE_BOOKS } from '@/lib/bible-constants';
import { LAMP_WIDTH } from '@/lib/lamp';
import { besideLamp, booksGrid, hasRoomAbove, numbersGrid, pickAt, pickCell, pickName, pickPlace, stripMarks, type PickGrid, type PickRoom } from '@/lib/place-picker';

const PHONE: PickRoom = { width: 402, top: 56, bottom: 770 };
const SMALL_PHONE: PickRoom = { width: 375, top: 56, bottom: 640 };
const DUO: PickRoom = { width: 600, top: 56, bottom: 720 };
const ROOMS = [PHONE, SMALL_PHONE, DUO];

const middleOf = (grid: PickGrid, index: number) => {
  const cell = pickCell(grid, index);
  return [cell.x + cell.width / 2, cell.y + cell.height / 2] as const;
};

/** Every cell stands in the room, and a finger in its middle finds it. */
function expectWhole(grid: PickGrid, room: PickRoom) {
  for (let index = 0; index < grid.count; index += 1) {
    expect(pickAt(grid, ...middleOf(grid, index))).toBe(index);
    const cell = pickCell(grid, index);
    expect(cell.x).toBeGreaterThanOrEqual(0);
    expect(cell.x + cell.width).toBeLessThanOrEqual(room.width + 0.01);
    expect(cell.y).toBeGreaterThanOrEqual(room.top - 0.01);
    expect(cell.y + cell.height).toBeLessThanOrEqual(room.bottom + 0.01);
  }
}

describe('place picker', () => {
  it.each(ROOMS)('shows all 66 books at once in %j', (room) => {
    const grid = booksGrid(room, 8);
    expectWhole(grid, room);
    expect(grid.cellHeight).toBeGreaterThan(33);
  });

  it('begins the New Testament on a row of its own, and finds nothing between the two', () => {
    const grid = booksGrid(PHONE, 8);
    const malachi = pickCell(grid, 38);
    const matthew = pickCell(grid, 39);
    expect(matthew.x).toBe(grid.x);
    expect(matthew.y).toBeGreaterThan(malachi.y + malachi.height);
    expect(pickAt(grid, 20, (malachi.y + malachi.height + matthew.y) / 2)).toBe(-1);
    // The empty end of the Old Testament's last row is no book either.
    expect(pickAt(grid, 390, malachi.y + 5)).toBe(-1);
  });

  it.each(ROOMS)('shows every chapter and verse there is at once in %j', (room) => {
    const counts = new Set([...BIBLE_BOOKS.map((book) => book.chapterCount), 89, 176]);
    for (const count of counts) {
      for (const near of [null, { x: 0, y: 0 }, { x: room.width, y: 2000 }]) {
        expectWhole(numbersGrid({ id: 'x', count, room, edge: 12, near }), room);
      }
    }
  });

  it('opens a short list of chapters around the finger', () => {
    const grid = numbersGrid({ id: 'x', count: 5, room: PHONE, edge: 12, near: { x: 200, y: 500 } });
    expect(pickAt(grid, 200, 500)).toBeGreaterThanOrEqual(0);
  });

  it('leaves room for other books only where the rows stay tall enough to hit', () => {
    expect(hasRoomAbove(PHONE, 52)).toBe(true);
    expect(hasRoomAbove(SMALL_PHONE, 52)).toBe(false);
  });

  it.each([1, 2, 8, 21, 36, 89, 176])('puts numbers that never touch on a line of %i verses', (count) => {
    const marks = stripMarks(count, 322);
    const named = marks.filter((mark) => mark.named);
    expect(named[0]).toMatchObject({ verse: 1, x: 0 });
    expect(named[named.length - 1].verse).toBe(count);
    for (let index = 1; index < named.length; index += 1) expect(named[index].x - named[index - 1].x).toBeGreaterThanOrEqual(29.9);
    expect(marks[marks.length - 1].x).toBeLessThanOrEqual(322.01);
  });

  it.each([
    ['a phone', { left: 16, right: 386, lamp: 201 }],
    ['an open iPhone Duo', { left: 84, right: 855, lamp: 713 }],
    ['an iPad with Study beside the page', { left: 16, right: 581, lamp: 597 }],
  ])('keeps the place button clear of the lamp on %s', (_name, page) => {
    const pill = besideLamp(page);
    expect(pill.right).toBeLessThanOrEqual(page.right);
    expect(pill.width).toBeGreaterThanOrEqual(76);
    const start = pill.right - pill.width;
    expect(start >= page.lamp + LAMP_WIDTH / 2 || pill.right <= page.lamp - LAMP_WIDTH / 2).toBe(true);
  });

  it('writes the names out, save for the three that are too long', () => {
    expect(BIBLE_BOOKS.filter((book) => pickName(book.id) !== book.name).map((book) => pickName(book.id)))
      .toEqual(['Song of Sol.', '1 Thess.', '2 Thess.']);
    expect(pickPlace(19, 23)).toBe('Psalm 23');
  });
});
