import { actionsRestOpen, shouldSwipeAway } from '../swipe-motion';

describe('shouldSwipeAway', () => {
  it('leaves after a long slow drag either way', () => {
    expect(shouldSwipeAway(90, 0)).toBe(true);
    expect(shouldSwipeAway(-90, 0)).toBe(true);
    expect(shouldSwipeAway(60, 0)).toBe(false);
  });

  it('leaves after a short flick in the direction of the drag', () => {
    expect(shouldSwipeAway(30, 900)).toBe(true);
    expect(shouldSwipeAway(-30, -900)).toBe(true);
  });

  it('stays when the flick goes back, or barely moved', () => {
    expect(shouldSwipeAway(120, -900)).toBe(false);
    expect(shouldSwipeAway(8, 900)).toBe(false);
  });
});

describe('actionsRestOpen', () => {
  it('goes to the nearer side after a slow drag', () => {
    expect(actionsRestOpen(-60, 0, 40)).toBe(true);
    expect(actionsRestOpen(-20, 0, 40)).toBe(false);
  });

  it('follows a flick even when the row is past the other side', () => {
    expect(actionsRestOpen(-20, -900, 40)).toBe(true);
    expect(actionsRestOpen(-60, 900, 40)).toBe(false);
  });
});
