import { createContext } from 'react';
import { create } from 'zustand';
import { Measure, Page, Size, Spacing } from '@/constants/spacing';
import { lampPlaces } from '@/lib/lamp';

/**
 * The tour of Today: a light goes from the lamp to three things on the page
 * and home again, and there the reader takes hold of it. This file is what it
 * points at and what it says. `components/tour/TodayTour` draws it.
 */

export type TourSpot = 'reading' | 'sky' | 'you' | 'places';
export type TourRect = { x: number; y: number; width: number; height: number };
/** Where something is, and the one point of it the light comes to rest on, if it has one. */
export type TourPlace = TourRect & { light?: { x: number; y: number } };
/** How the tour ends: at once, or with its light going out over the page. */
export type TourEnd = 'quick' | 'dawn';
/** What the reader is doing with the lamp. `near` is the place its light is by, or -1. */
export type TourLamp = { open: boolean; near: number; learned: boolean; chosen: boolean };
/** What stands where the reading is. */
export type TourReading = 'waits' | 'read' | 'written' | 'other';

/**
 * Which Today this is. A second set of tabs can lie over the first, each with
 * its own Today, and only the one in front has the tour.
 */
export const TourOwner = createContext<string | null>(null);

interface TodayTour {
  /** Today is in front and its tour is on. */
  running: boolean;
  /** The Today whose tour it is. */
  owner: string | null;
  /** The reader is done with it, and its light is still going out. */
  ending: boolean;
  /** What the light is on, for the veil under the lamp. */
  on: { spot: TourSpot; rect: TourPlace; words: TourRect; leaving: TourEnd | null; shows: boolean } | null;
  /** Asked for again in Settings. */
  again: boolean;
  lamp: TourLamp;
  spots: Partial<Record<TourSpot, TourPlace>>;
  /** Goes up each time the spots should say again where they are. */
  asked: number;
  reading: TourReading;
  hasStar: boolean;
  set: (next: Partial<Pick<TodayTour, 'again' | 'reading' | 'hasStar' | 'on' | 'ending'>>) => void;
  start: (owner: string) => void;
  /** Ends the tour of this Today. Another's goes on. */
  stop: (owner: string) => void;
  /** The lamp opened, closed, came near a place or went to one. */
  lampDid: (did: 'open' | 'close' | 'choose' | { near: number }) => void;
  ask: () => void;
  mark: (spot: TourSpot, rect: TourPlace | null) => void;
}

const AT_REST: TourLamp = { open: false, near: -1, learned: false, chosen: false };

const same = (a?: TourPlace, b?: TourPlace) => a?.x === b?.x && a?.y === b?.y && a?.width === b?.width && a?.height === b?.height
  && a?.light?.x === b?.light?.x && a?.light?.y === b?.light?.y;

export const useTodayTour = create<TodayTour>((set) => ({
  running: false,
  owner: null,
  ending: false,
  on: null,
  again: false,
  lamp: AT_REST,
  spots: {},
  asked: 0,
  reading: 'other',
  hasStar: false,
  // What the page says as it leaves comes after the tour has stopped, and starts nothing again.
  set: (next) => set((state) => {
    if (state.running) return next;
    const { on, ending, ...rest } = next;
    return { ...rest, ...(on === null && { on }), ...(ending === false && { ending }) };
  }),
  start: (owner) => set({ owner, running: true, ending: false, lamp: AT_REST, on: null, spots: {} }),
  // The lamp takes its own look from `on`, so nothing of the tour stays behind on the other pages.
  stop: (owner) => set((state) => (state.owner === owner ? { owner: null, running: false, ending: false, on: null } : state)),
  lampDid: (did) => set((state) => {
    if (!state.running) return state;
    const { lamp } = state;
    // Before the first word, the reader is only using the lamp. That teaches and ends nothing.
    const told = state.on !== null;
    if (did === 'open') return { lamp: { ...lamp, open: true, near: -1 } };
    if (did === 'close') return { lamp: { ...lamp, open: false, near: -1, learned: told } };
    if (did === 'choose') return { lamp: { ...lamp, open: false, chosen: told } };
    return { lamp: { ...lamp, near: did.near } };
  }),
  ask: () => set((state) => ({ asked: state.asked + 1 })),
  mark: (spot, rect) => set((state) => {
    if (same(state.spots[spot], rect ?? undefined)) return state;
    const spots = { ...state.spots };
    if (rect) spots[spot] = rect;
    else delete spots[spot];
    return { spots };
  }),
}));

/** What Today's card is showing, as the tour tells it. */
export function tourReading(cardType: string): TourReading {
  if (cardType === 'unread' || cardType === 'reveal-ready') return 'waits';
  if (cardType === 'complete-today' || cardType === 'tomorrow-locked') return 'read';
  if (cardType === 'preparing') return 'written';
  return 'other';
}

export type TourWords = { title: string; body: string };
export type TourStep = TourWords & { spot: TourSpot };

function readingWords(reading: TourReading, minutes?: number): TourWords {
  if (reading === 'waits') return { title: 'Start here each day', body: minutes ? `Today’s reading takes about ${minutes} minutes.` : 'Today’s reading is waiting for you.' };
  if (reading === 'read') return { title: 'Come back here tomorrow', body: 'Your next reading will be waiting in this place.' };
  if (reading === 'written') return { title: 'Your readings open here', body: 'The next one comes here as soon as it’s ready.' };
  return { title: 'Your readings open here', body: 'A new one each day, written for you.' };
}

const ORDER: readonly TourSpot[] = ['reading', 'sky', 'you', 'places'];

/** The step the reader is on. If its spot has just gone from the page, the next one there is, never the first again. */
export function stepAt(steps: readonly TourStep[], here: TourSpot | null): number {
  if (!here) return 0;
  const at = steps.findIndex((step) => ORDER.indexOf(step.spot) >= ORDER.indexOf(here));
  return at < 0 ? Math.max(0, steps.length - 1) : at;
}

/** The steps for what is on the page. What isn't there is left out. */
export function tourSteps({ spots, reading, hasStar, minutes, hasLamp, companion, spoken = false }: {
  spots: Partial<Record<TourSpot, TourRect>>;
  reading: TourReading;
  hasStar: boolean;
  minutes?: number;
  /** Otherwise the places stand in the side rail. */
  hasLamp: boolean;
  companion: string;
  /** A screen reader is on, where the lamp opens with a double tap. */
  spoken?: boolean;
}): TourStep[] {
  const places: TourWords = !hasLamp
    ? { title: 'Every place is one tap away', body: `Devotional, Bible, ${companion}, Journal and You are along this side.` }
    : spoken
      ? { title: 'One light leads everywhere', body: 'Double tap Places at the foot of the page, then choose where to go.' }
      : { title: 'Hold this light and slide', body: 'It leads to every place in the app. Try it.' };
  const steps: TourStep[] = [
    { spot: 'reading', ...readingWords(reading, minutes) },
    { spot: 'sky', ...(hasStar
      ? { title: 'Every star is a day you read', body: 'Touch one to go back to that day.' }
      : { title: 'Each day you read lights a star', body: 'Touch a star to go back to its day.' }) },
    { spot: 'you', title: 'Your library and settings', body: 'Tap here for past readings and reminders.' },
    { spot: 'places', ...places },
  ];
  return steps.filter((step) => spots[step.spot]);
}

/** What each place is for, in the lamp's order, said while its light is near. */
const PLACE_LINES = ['Your reading for today', 'Your series, day by day', 'Read, search and mark it', 'Ask anything, or just talk', 'Write, and look back', 'Your library and settings'];

/** The last step answers the reader's finger. Under a screen reader there is no sliding. */
export function lampWords(lamp: TourLamp, companion: string, spoken = false): TourWords | null {
  if (lamp.open && lamp.near >= 0) {
    return { title: PLACE_LINES[lamp.near] ?? '', body: `Let go to open ${['Today', 'Devotional', 'the Bible', companion, 'your journal', 'your profile'][lamp.near]}.` };
  }
  if (lamp.open) return spoken ? { title: 'Now choose a place', body: 'Double tap its name to go there.' } : { title: 'Now slide to a place', body: 'Or tap its name.' };
  if (lamp.learned) return { title: 'That’s the way around', body: spoken ? 'Double tap Places to go anywhere.' : 'Hold the light to go anywhere.' };
  return null;
}

/** From a spot to what is said about it. */
const GAP = Spacing['8'];
/** Under a spot, where the light round it reaches further. */
const GAP_UNDER = Spacing['12'];
/** A place's name and its sign, over the end of its road. */
const NAME_ROOM = Spacing['16'];

/**
 * Where words this tall stand: beside their spot on the side with more room,
 * over the lamp's names, or in the middle of the page beside the rail.
 */
export function placeWords({ spot, rect, tall, window, insets, lane, lampTop, textScale }: {
  spot: TourSpot;
  rect: TourRect;
  tall: number;
  window: { width: number; height: number };
  insets: { top: number; bottom: number };
  /** The page the lamp is on, on an open folding phone. */
  lane: { left: number; width: number };
  /** The top of the lamp. Null beside the rail. */
  lampTop: number | null;
  textScale: number;
}): TourRect {
  const middle = rect.x + rect.width / 2;
  const atRail = spot === 'places' && lampTop === null;
  // On an open folding phone the words stay on the page their spot is on.
  let from = 0;
  let to = window.width;
  if (atRail) {
    if (middle < window.width / 2) from = rect.x + rect.width;
    else to = rect.x;
  } else if (lane.width < window.width && middle < lane.left) to = lane.left;
  else if (lane.width < window.width && rect.width <= lane.width) { from = lane.left; to = lane.left + lane.width; }
  from += Page.gutter;
  to -= Page.gutter;
  const width = Math.min(Measure.action, to - from);
  const x = Math.max(from, Math.min((atRail ? (from + to) / 2 : middle) - width / 2, to - width));

  const top = insets.top + Spacing['4'];
  const bottom = lampTop === null ? window.height - insets.bottom - Spacing['4'] : lampTop - Spacing['4'];
  const within = (y: number) => ({ x, y: Math.max(top, Math.min(y, bottom - tall)), width, height: tall });
  if (atRail) return within((top + bottom - tall) / 2);
  if (spot === 'places' && lampTop !== null) {
    const light = lampTop + Size.touch / 2;
    return within(light - lampPlaces(lane.width, light - insets.top, textScale)[2].up - NAME_ROOM - GAP - tall);
  }
  const above = rect.y - GAP - top;
  const under = spot === 'reading' ? GAP_UNDER : GAP;
  const below = bottom - rect.y - rect.height - under;
  return within(above > below ? rect.y - GAP - tall : rect.y + rect.height + under);
}
