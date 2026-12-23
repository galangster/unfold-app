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
    holds: () => place.maintainVisibleContentPosition,
    drag: () => act(() => place.onScrollBeginDrag()),
    at: (offset: number) => act(() => place.onOffset(offset)),
    follow: () => act(() => place.follow()),
  };
}

describe('useHoldPlace', () => {
  it('follows the reply until the reader scrolls back', () => {
    const list = setup();
    expect(list.holds()).toBeUndefined();
    list.drag();
    list.at(10);
    expect(list.holds()).toBeUndefined();
    list.at(200);
    // Row 0 is the one that grows, so it is not the row to hold.
    expect(list.holds()).toEqual({ minIndexForVisible: 1 });
  });

  it('follows again once the reader is back at the newest turn', () => {
    const list = setup();
    list.drag();
    list.at(200);
    list.at(0);
    expect(list.holds()).toBeUndefined();
  });

  it('lets go for the whole way when the app scrolls to the newest turn', () => {
    const list = setup();
    list.drag();
    list.at(900);
    list.follow();
    list.at(600);
    list.at(300);
    expect(list.holds()).toBeUndefined();
    list.drag();
    list.at(280);
    expect(list.holds()).toBeDefined();
  });
});
