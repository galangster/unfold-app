import { PIECE, PIECE_DAYS, ROAD_BREADTH, dayY, piecesNear, planDayRoad, roadPieces, roadX, scrollToDay, wordsX } from '../day-road';

const plan = (days: number, unwritten = 0, room = 640, scale = 1) => planDayRoad({ days, unwritten, room, scale });

describe('planDayRoad', () => {
  it('stands the days one row apart, day 1 lowest and the sun over the last', () => {
    const road = plan(14);
    expect(dayY(road, 1)).toBe(road.first);
    expect(dayY(road, 13) - dayY(road, 14)).toBe(road.row);
    // The rows are laid out from `end` down, so each light has to be in the middle of its row.
    expect(dayY(road, 14)).toBe(road.end + road.row / 2);
    expect(road.sun).toBeLessThan(road.end);
    expect(road.first).toBeLessThan(road.height);
  });

  it('fills the page when the series is short, with day 1 near the foot', () => {
    const road = plan(3, 0, 900);
    expect(road.height).toBe(900);
    expect(road.height - road.first).toBe(plan(14).height - plan(14).first);
  });

  it('keeps one stretch for unwritten days, however many there are', () => {
    const few = plan(5, 2);
    const many = plan(5, 360);
    expect(few.rest).toBeGreaterThanOrEqual(few.row);
    expect(few.seeds).toBe(2);
    expect(many.rest).toBeLessThanOrEqual(many.row * 2);
    expect(many.rest / many.seeds).toBeGreaterThanOrEqual(7);
    expect(dayY(many, 5)).toBe(many.end + many.rest + many.row / 2);
    expect(plan(5).rest).toBe(0);
  });

  it('puts words beside the road at their own height', () => {
    const road = plan(14);
    for (const day of [1, 6, 14]) {
      expect(wordsX(road, dayY(road, day)) - roadX((day - 1) * road.row)).toBeCloseTo(38);
    }
  });

  it('gives larger text more room', () => {
    expect(plan(5, 0, 640, 1.8).row).toBeGreaterThan(plan(5).row);
  });
});

describe('scrollToDay', () => {
  it('never scrolls past either end, and shows the day', () => {
    const road = plan(30);
    expect(scrollToDay(road, 30, 640)).toBe(0);
    expect(scrollToDay(road, 1, 640)).toBe(road.height - 640);
    for (const day of [1, 8, 15, 30]) {
      const at = dayY(road, day) - scrollToDay(road, day, 640);
      expect(at).toBeGreaterThan(0);
      expect(at).toBeLessThan(640);
    }
  });
});

describe('roadPieces', () => {
  it.each([[3, 0, 1], [14, 0, 1], [30, 60, 1], [90, 0, 1.8]])('covers a road of %i days without gaps, and knows every day in each piece', (days, unwritten, scale) => {
    const road = plan(days, unwritten, 640, scale);
    const pieces = roadPieces(road);
    expect(pieces.reduce((sum, piece) => sum + piece.height, 0)).toBe(road.height);
    for (const piece of pieces) {
      for (let day = 1; day <= days; day += 1) {
        // Half a row each way is the part of the road a day's light is drawn in.
        const touches = dayY(road, day) + road.row / 2 > piece.top && dayY(road, day) - road.row / 2 < piece.top + piece.height;
        if (touches) {
          expect(day).toBeGreaterThanOrEqual(piece.from);
          expect(day).toBeLessThan(piece.from + PIECE_DAYS);
        }
      }
    }
  });

  it('draws what is on the page and a little more, never the whole of a long road', () => {
    const road = plan(120);
    const count = roadPieces(road).length;
    const [first, last] = piecesNear(3000, 640, count);
    expect(first * PIECE).toBeLessThanOrEqual(3000);
    expect((last + 1) * PIECE).toBeGreaterThanOrEqual(3640);
    expect(last - first).toBeLessThan(4);
    expect(piecesNear(-200, 640, count)[0]).toBe(0);
    expect(piecesNear(road.height, 640, count)[1]).toBe(count - 1);
  });
});

it('keeps the road and its light inside a narrow piece', () => {
  for (let up = -200; up < 8000; up += 10) {
    expect(roadX(up)).toBeGreaterThan(24);
    expect(roadX(up)).toBeLessThan(ROAD_BREADTH - 100);
  }
});
