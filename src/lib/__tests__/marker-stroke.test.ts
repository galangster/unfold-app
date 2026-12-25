import { MARKER_LEAN, MARKER_ROOM, markerStroke } from '@/lib/marker-stroke';

const numbers = (path: string) => (path.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);

describe('markerStroke', () => {
  it('draws the same line of the same mark the same way each time', () => {
    const size = { width: 300, height: 30 };
    expect(markerStroke({ ...size, seed: 16 })).toEqual(markerStroke({ ...size, seed: 16 }));
    expect(markerStroke({ ...size, seed: 16 }).outline).not.toBe(markerStroke({ ...size, seed: 17 }).outline);
  });

  it.each([[4, 26], [9, 30], [60, 26], [340, 32], [660, 52]])('stays inside its box at %i by %i', (width, height) => {
    for (let seed = 0; seed < 60; seed += 1) {
      const points = numbers(markerStroke({ width, height, seed }).outline);
      expect(points.every(Number.isFinite)).toBe(true);
      const across = points.filter((_, index) => index % 2 === 0);
      const down = points.filter((_, index) => index % 2 === 1);
      expect(Math.min(...across, ...down)).toBeGreaterThanOrEqual(0);
      if (width > MARKER_ROOM * 2) expect(Math.max(...across)).toBeLessThanOrEqual(width);
      expect(Math.max(...down)).toBeLessThanOrEqual(height);
    }
  });

  it('leans both ends the way a slanted tip does', () => {
    const [startX] = numbers(markerStroke({ width: 300, height: 38, seed: 3 }).outline);
    expect(startX).toBeGreaterThan(MARKER_ROOM + (38 - MARKER_ROOM * 2) * MARKER_LEAN);
  });
});
