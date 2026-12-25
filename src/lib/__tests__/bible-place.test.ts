import { followRoute, goToVerse, nearestVerse, NOWHERE, type ReaderPlace } from '@/lib/bible-place';

const open = (before: ReaderPlace, number: number, verse?: number, saved: number | null = null) => followRoute(before, {
  number, routeVerse: verse === undefined ? undefined : String(verse), verse: verse ?? null, savedVerse: () => saved,
});
const turn = (before: ReaderPlace, number: number) => open({ ...before, turningTo: number }, number, 1);

describe('where the Bible reader opens', () => {
  it('opens at the verse the route names, with light on it', () => {
    expect(open(NOWHERE, 1000, 16, 4)).toMatchObject({ jumps: 1, target: { verse: 16, found: true } });
  });

  it('opens where the reader stopped when the route names no verse', () => {
    expect(open(NOWHERE, 1000, undefined, 4).target).toMatchObject({ verse: 4, found: false });
    expect(open(NOWHERE, 1000).target).toBeNull();
  });

  it('keeps the same pager and goes to no verse when a page is turned', () => {
    const before = open(NOWHERE, 1000, 16);
    expect(turn(before, 1001)).toMatchObject({ number: 1001, jumps: before.jumps, target: null, turningTo: null });
  });

  it('keeps the same pager while quick flicks run ahead of the route', () => {
    const before = open(NOWHERE, 1000, 16);
    const onTheWay = open({ ...before, turningTo: 1002 }, 1001, 1);
    expect(onTheWay).toMatchObject({ number: 1001, jumps: before.jumps, target: null, turningTo: 1002 });
    expect(open(onTheWay, 1002, 1)).toMatchObject({ number: 1002, jumps: before.jumps, target: null, turningTo: null });
  });

  it('does not take a later visit for the page turn that came before it', () => {
    const away = open(turn(open(NOWHERE, 1000), 1001), 5);
    expect(open(away, 1001, 9).target).toMatchObject({ verse: 9 });
  });

  it('forgets a verse picked in the navigator once the route names another', () => {
    const picked = goToVerse(open(NOWHERE, 1000, 1), 16);
    expect(picked.target).toMatchObject({ verse: 16, found: true });
    expect(open(picked, 1000, 36).target).toMatchObject({ verse: 36 });
    expect(turn(turn(picked, 1001), 1000).target).toBeNull();
  });

  it('goes to the same verse again when it is picked again', () => {
    const once = goToVerse(open(NOWHERE, 1000), 16);
    expect(goToVerse(once, 16).target?.key).not.toBe(once.target?.key);
  });
});

describe('nearestVerse', () => {
  const verses = [1, 2, 3, 5].map((verse) => ({ verse }));
  it.each([[3, 3], [4, 3], [99, 5], [0, 1]])('lands verse %i on %i', (wanted, landed) => {
    expect(nearestVerse(verses, wanted)).toBe(landed);
  });
  it('keeps the verse until the chapter is known', () => { expect(nearestVerse([], 7)).toBe(7); });
});
