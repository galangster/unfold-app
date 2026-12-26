import { heldAt, restsAt } from '../shape-slide';

describe('sliding the companion between shapes', () => {
  it('follows the finger, and stops at the first and the last shape', () => {
    expect(heldAt(2, 0, 8)).toBe(2);
    expect(heldAt(2, -55, 8)).toBe(2.5);
    expect(heldAt(2, 900, 8)).toBe(0);
    expect(heldAt(2, -2000, 8)).toBe(7);
  });

  it('settles into the nearest shape when let go slowly', () => {
    expect(restsAt(2, -40, 0, 8)).toBe(2);
    expect(restsAt(2, -70, 0, 8)).toBe(3);
  });

  it('goes on to the next shape after a flick, and never skips one', () => {
    expect(restsAt(2, -30, -600, 8)).toBe(3);
    expect(restsAt(2, -30, -9000, 8)).toBe(3);
    expect(restsAt(2, 30, 600, 8)).toBe(1);
    expect(restsAt(7, -30, -9000, 8)).toBe(7);
  });
});
