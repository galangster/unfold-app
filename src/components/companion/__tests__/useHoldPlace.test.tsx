import React from 'react';
import { useHoldPlace } from '../useHoldPlace';

const renderer = require('react-test-renderer');
const { act } = renderer;

function setup() {
  let place!: ReturnType<typeof useHoldPlace>;
  function Harness() {
    place = useHoldPlace();
    return null;
  }
  act(() => { renderer.create(<Harness />); });
  return {
    // Row 0 is the one that grows, so holding it is following it.
    holds: (rowGrows = true) => place.positionFor(rowGrows)!.minIndexForVisible > 0,
    hold: () => act(() => place.hold()),
    settle: () => act(() => place.settle()),
    drag: () => act(() => place.onScrollBeginDrag()),
    at: (offset: number) => act(() => place.onOffset(offset)),
    follow: () => act(() => place.follow()),
  };
}

describe('useHoldPlace', () => {
  it('follows the reply until the reader scrolls back', () => {
    const list = setup();
    expect(list.holds()).toBe(false);
    list.drag();
    list.at(10);
    expect(list.holds()).toBe(false);
    list.at(200);
    expect(list.holds()).toBe(true);
    // Nothing can push the page while the reply has room, and the keyboard may change that room.
    expect(list.holds(false)).toBe(false);
  });

  it('follows again once the reader is back at the newest turn', () => {
    const list = setup();
    list.drag();
    list.at(200);
    list.at(0);
    expect(list.holds()).toBe(false);
  });

  it('lets go for the whole way when the app scrolls to the newest turn', () => {
    const list = setup();
    list.drag();
    list.at(900);
    list.follow();
    list.at(600);
    list.at(300);
    expect(list.holds()).toBe(false);
    list.drag();
    list.at(280);
    expect(list.holds()).toBe(true);
  });

  it('keeps the page still for a reply that outgrows it, until the reader goes to its end', () => {
    const list = setup();
    list.at(0);
    list.hold();
    list.at(0);
    expect(list.holds()).toBe(true);
    list.at(140);
    expect(list.holds()).toBe(true);
    list.drag();
    list.at(10);
    expect(list.holds()).toBe(false);
    // They follow along now, so the reply doesn't take the page from them again.
    list.hold();
    expect(list.holds()).toBe(false);
  });

  it('follows again after a reply that only just filled the page, and keeps the place in a longer one', () => {
    const short = setup();
    short.at(0);
    short.hold();
    short.settle();
    expect(short.holds()).toBe(false);

    const long = setup();
    long.hold();
    long.at(400);
    long.settle();
    long.at(410);
    expect(long.holds()).toBe(true);
  });

  it('leaves the reader where they scrolled to when a reply completes', () => {
    const list = setup();
    list.drag();
    list.at(300);
    list.settle();
    expect(list.holds()).toBe(true);
  });
});
