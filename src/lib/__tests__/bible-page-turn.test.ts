import { pageTurnDirection } from '@/lib/bible-page-turn';

const letGo = (gone: number, speed = 0, more: { canGoOn?: boolean; canGoBack?: boolean; dragged?: number } = {}) =>
  pageTurnDirection({ gone, dragged: gone, speed, threshold: 100, canGoOn: true, canGoBack: true, ...more });

describe('letting go of a page', () => {
  it('turns once it has been drawn far enough', () => {
    expect([letGo(120), letGo(-120), letGo(80), letGo(-80)]).toEqual([1, -1, 0, 0]);
  });
  it('turns on a short flick', () => {
    expect([letGo(20, 600), letGo(-20, -600)]).toEqual([1, -1]);
  });
  it('falls back when it is flicked the other way', () => {
    expect([letGo(200, -600), letGo(-200, 600)]).toEqual([0, 0]);
  });
  it('finishes a turn that was caught and helped along', () => {
    expect([letGo(-120, 300, { dragged: 60 }), letGo(120, 0, { dragged: 0 })]).toEqual([0, 0]);
  });
  it('goes on to the chapter after when a page caught on its way is flicked again', () => {
    expect(letGo(-120, 900, { dragged: 60 })).toBe(1);
    expect(letGo(120, -900, { dragged: -60 })).toBe(-1);
    expect(letGo(-120, 200, { dragged: 60 })).toBe(0);
    expect(letGo(-120, 900, { dragged: 60, canGoOn: false })).toBe(0);
  });

  it('stays at the first and last chapter', () => {
    expect([letGo(200, 600, { canGoOn: false }), letGo(-200, -600, { canGoBack: false })]).toEqual([0, 0]);
  });
});
