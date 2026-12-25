import { clearOfFoot, edgeSpeed, firstInView, holdsFrom, versesBetween } from '../bible-chosen-verses';

// Ten verses of 100 points on a page 600 high, with 60 for the header and 200 covered at the foot.
const verses = (...chosen: number[]) => chosen.map((verse) => ({ verse, top: (verse - 1) * 100, bottom: verse * 100 }));
const at = (y: number) => ({ y, height: 600, header: 60 });

describe('firstInView', () => {
  it('passes over a verse above the screen, and says how far down the next one stands', () => {
    expect(firstInView(verses(1, 5, 6), at(150))).toEqual({ verse: 5, stands: 250 });
  });

  it('finds none when all are above or below', () => {
    expect(firstInView(verses(1, 9), at(150))).toBeNull();
  });
});

describe('clearOfFoot', () => {
  it('leaves the page where it is when nothing is covered', () => {
    expect(clearOfFoot(verses(2), at(0), 200)).toBe(0);
  });

  it('lifts a covered verse just clear', () => {
    expect(clearOfFoot(verses(5), at(0), 200)).toBe(160);
  });

  it('lifts the last one on the screen, whatever is chosen above or below it', () => {
    expect(clearOfFoot(verses(1, 6, 10), at(150), 200)).toBe(260);
  });

  it('goes no further than the first one on the screen', () => {
    expect(clearOfFoot(verses(1, 3, 7), at(190), 200)).toBe(200);
    expect(clearOfFoot(verses(1, 2, 3, 4, 5, 6), at(0), 200)).toBe(0);
  });

  it('keeps the first one after the page came to rest a fraction past it', () => {
    expect(clearOfFoot(verses(3, 4, 5, 6, 7), at(200.4), 240)).toBe(200.4);
  });

  it('never goes to a verse below the screen, or one that only the header brings there', () => {
    expect(clearOfFoot(verses(8), at(0), 200)).toBe(0);
    expect(clearOfFoot(verses(6), { ...at(0), height: 540 }, 200)).toBe(0);
  });
});

describe('holding a verse and going on', () => {
  it('takes every verse between, in either direction', () => {
    expect([...versesBetween(3, 6)]).toEqual([3, 4, 5, 6]);
    expect([...versesBetween(6, 3)]).toEqual([3, 4, 5, 6]);
    expect([...versesBetween(4, 4)]).toEqual([4]);
  });

  it('reaches from the far end of the verses chosen already', () => {
    expect(holdsFrom(new Set(), 7)).toBe(7);
    expect(holdsFrom(new Set([4, 5]), 9)).toBe(4);
    expect(holdsFrom(new Set([4, 5]), 2)).toBe(5);
  });

  it('has the page go along only near the edges, faster the nearer', () => {
    expect(edgeSpeed(400, 100, 700)).toBe(0);
    expect(edgeSpeed(650, 100, 700)).toBeGreaterThan(0);
    expect(edgeSpeed(690, 100, 700)).toBeGreaterThan(edgeSpeed(650, 100, 700));
    expect(edgeSpeed(900, 100, 700)).toBe(720);
    expect(edgeSpeed(120, 100, 700)).toBeLessThan(0);
  });
});
