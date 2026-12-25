import { DAYS_IN_RING } from '@/lib/church-year';
import type { RingPlace } from '@/lib/church-year-ring';

const TURN = Math.PI * 2;
/** A great day this close draws the ring to itself. */
const DRAWS = 3;
/** How long a throw carries on (s), and how far it may go (days). */
const THROW = { lasts: 0.14, most: 30 } as const;

/** The ring is held no closer to its middle than this (share of its radius), so a thumb across the middle can't whip it round. */
const HELD = 0.7;

/** Days for a move, or a speed, by how far around the middle it goes. `x` and `y` are the finger's place from the middle. */
export function turnedBy(x: number, y: number, movedX: number, movedY: number, radius: number): number {
  'worklet';
  const away = Math.max(Math.hypot(x, y), 1);
  const around = (x * movedY - y * movedX) / away;
  return (-around / Math.max(away, radius * HELD) / TURN) * DAYS_IN_RING;
}

/** How wide a day is at the ring's line. */
export function dayWidth(radius: number): number {
  'worklet';
  return (radius * TURN) / DAYS_IN_RING;
}

/** Where a throw would come to rest, in days from where it was let go. `x` and `y` are from the ring's middle. */
export function thrown(x: number, y: number, speedX: number, speedY: number, near: boolean, radius: number): number {
  'worklet';
  const perSecond = near ? -speedX / dayWidth(radius) : turnedBy(x, y, speedX, speedY, radius);
  return Math.max(-THROW.most, Math.min(THROW.most, perSecond * THROW.lasts));
}

/** The day to rest on: the nearest one, or a great day close by. Never past the ends of the ring. */
export function restingDay(at: number, great: readonly number[], from: number, to: number): number {
  'worklet';
  const day = Math.max(from, Math.min(to, Math.round(at)));
  let rest = day;
  let least = DRAWS + 1;
  for (let i = 0; i < great.length; i += 1) {
    const away = Math.abs(great[i] - day);
    if (away < least) { rest = great[i]; least = away; }
  }
  return rest;
}

/** The day under a touch on the whole ring. */
export function touchedDay(x: number, y: number, at: number, from: number, to: number): number {
  'worklet';
  const day = Math.round(at + (Math.atan2(x, -y) / TURN) * DAYS_IN_RING);
  if (day > to) return day - DAYS_IN_RING;
  return day < from ? day + DAYS_IN_RING : day;
}

/** The ring on its way between its three places. Its size goes by even shares, so it comes as fast at the end as at the start. */
export function ringBetween(whole: RingPlace, ask: RingPlace, day: RingPlace, near: number, aside: number): RingPlace {
  'worklet';
  const between = (a: number, b: number, share: number) => a + (b - a) * share;
  return {
    radius: Math.exp(between(Math.log(between(whole.radius, ask.radius, aside)), Math.log(day.radius), near)),
    top: between(between(whole.top, ask.top, aside), day.top, near),
    length: between(between(whole.length, ask.length, aside), day.length, near),
  };
}
