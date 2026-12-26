/** Where the Bible reader stands, and which verse its page goes to. */

/** A verse to go to. A new `key` goes there again. */
export interface VerseTarget {
  key: string;
  verse: number;
  /** The reader asked for this verse, so light falls on it. */
  found: boolean;
  /** Someone sent it. It is not where the reader was reading, until they read on from it. */
  sent?: boolean;
}

export interface ReaderPlace {
  /** The chapter, by its number. */
  number: number;
  /** The verse the route named, as it was written there. */
  routeVerse: string | undefined;
  /** Goes up when the reader arrives some other way than by turning a page. */
  jumps: number;
  moves: number;
  target: VerseTarget | null;
  /** The chapters that page turns are on their way to, in order. Quick flicks run ahead of the route. */
  turning: readonly number[];
  /** The last light someone sent that opened here, by when it was touched. */
  arrived?: string;
}

const NO_TURNS: readonly number[] = [];

export const NOWHERE: ReaderPlace = { number: 0, routeVerse: undefined, jumps: 0, moves: 0, target: null, turning: NO_TURNS };

const goTo = (place: ReaderPlace, verse: number, found: boolean): ReaderPlace => {
  const moves = place.moves + 1;
  return { ...place, moves, target: { key: `${place.number}:${verse}:${moves}`, verse, found } };
};

/**
 * The route names another place. A chapter the reader turned to opens at its top, or
 * where they left it if the page is still beside this one. Any other way in goes to the
 * verse it names, or else to where the reader stopped last time.
 */
export function followRoute(before: ReaderPlace, route: {
  number: number;
  routeVerse: string | undefined;
  /** The verse in the route, or null when it names none. */
  verse: number | null;
  savedVerse: () => number | null;
  /** Someone sent this verse: when its light was touched. Light falls on it even if it is the first, and each time. */
  arrived?: string;
}): ReaderPlace {
  const { number, routeVerse } = route;
  const isNewChapter = before.number !== number;
  const isSent = route.arrived !== undefined && route.arrived !== before.arrived;
  const place: ReaderPlace = { ...before, number, routeVerse, turning: NO_TURNS, ...(isSent ? { arrived: route.arrived } : {}) };
  // A light someone sent opens at its verse, also when the page was turning there by itself.
  const turn = isSent ? -1 : before.turning.indexOf(number);
  if (isNewChapter && turn >= 0) return { ...place, target: null, turning: before.turning.slice(turn + 1) };
  // On and straight back again, seen as one change: the page never left.
  if (!isNewChapter && turn >= 0) return { ...place, target: before.target };
  if (isNewChapter) place.jumps += 1;
  const verse = route.verse ?? (isNewChapter ? route.savedVerse() : null);
  if (verse === null) return isNewChapter ? { ...place, target: null } : place;
  const there = goTo(place, verse, route.verse !== null && (route.verse > 1 || isSent));
  return isSent && there.target ? { ...there, target: { ...there.target, sent: true } } : there;
}

/** The reader picked a verse of the chapter that is already open, or its top. */
export function goToVerse(place: ReaderPlace, verse: number | undefined): ReaderPlace {
  return goTo(place, verse ?? 1, verse !== undefined);
}

/**
 * The verse to land on in this chapter. The two translations don't number every verse
 * alike, so one that isn't here gives way to the one before it.
 */
export function nearestVerse(verses: readonly { verse: number }[], wanted: number): number {
  let nearest = verses[0]?.verse ?? wanted;
  for (const { verse } of verses) if (verse <= wanted && verse > nearest) nearest = verse;
  return nearest;
}

/** The reader turned a page. The route comes after. */
export const turnsTo = (before: ReaderPlace, number: number): ReaderPlace => ({ ...before, turning: [...before.turning, number] });

/** Turns the route never showed one by one are over, so a later visit isn't taken for them. */
export const turnsOver = (before: ReaderPlace): ReaderPlace => (before.turning.length === 0 ? before : { ...before, turning: NO_TURNS });
