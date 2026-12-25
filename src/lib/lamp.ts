/**
 * The lamp: one light at the foot of the page, with a road from it to every
 * place in the app. This file is where the roads go, which one a finger means
 * and how the light follows it. `lamp-shader.ts` draws it.
 *
 * Lengths are in points. A place is given from the lamp: `x` to the right of
 * it, `up` above it.
 */

export type LampPlace = { x: number; up: number };

/** The lamp's middle, above the safe area. */
export const LAMP_RISE = 36;
/** How much of the page above the lamp its light and its roads are drawn on. */
export const LAMP_REACH = 440;
/** How far it sinks, to the foot of the page, while someone reads. */
export const LAMP_SINK = 36;
/** The lamp answers a finger across this much of the foot of the page, its middle in the middle. */
export const LAMP_WIDTH = 112;
/** Around the lamp itself, where letting go chooses nothing. */
export const LAMP_HOLD = 34;
/** A finger that has gone this far is sliding, not tapping. */
export const LAMP_SLIDE = 10;
/** How much of a press the lamp shows while a pointer rests on it. */
export const LAMP_WARM = 0.5;
/** How far past a name a pointer still means it. Beyond that it rests on the page, where a click closes the lamp. */
export const LAMP_PAST = 72;
/** The widest the roads open, so a thumb can reach both sides on a large window. */
const LAMP_SPAN = 153;

/** Where the places stand, as a share of the widest road, and how high (points). In the order of `VISIBLE_TAB_GROUPS`, left to right. */
const PLACES = [
  { share: -0.97, up: 112 },
  { share: -0.78, up: 200 },
  { share: -0.34, up: 268 },
  { share: 0.34, up: 268 },
  { share: 0.78, up: 200 },
  { share: 0.97, up: 112 },
] as const;

/** How wide the reader's own picture is inside the rings of You, where the sign is drawn at its own size. */
export const FACE = 20;
/** How much larger than that the lamp draws its signs. The shader and the picture in it both use this. */
export const LAMP_SIGN = 1.32;
/** The middle of a sign, under the end of its road. */
export const SIGN_DROP = 13;

/** Room a name at the side needs to its middle, so a long one stays on the page. */
const NAME_HALF = 44;

/** Where each place stands around a lamp in the middle of a lane this wide. Taller names need more room between the rows. */
export function lampPlaces(laneWidth: number, laneHeight: number, textScale = 1): LampPlace[] {
  const reach = Math.max(90, Math.min(LAMP_SPAN, laneWidth / 2 - NAME_HALF * Math.min(1.3, textScale)));
  const tall = Math.min(1 + (textScale - 1) * 0.5, Math.max(0.7, (laneHeight - 120) / 300));
  return PLACES.map(({ share, up }) => ({ x: reach * share, up: up * tall }));
}

/** The most room a name and its sign have together. */
const PLACE_ROOM = { width: 124, height: 88 };
/** From the end of a road down to the foot of its sign. */
export const PLACE_FOOT = 32;
/**
 * How much room a place has for its name and sign, from `PLACE_FOOT` up. It
 * ends where the place beside it or above it begins, so none takes another's taps.
 */
export function placeRoom(places: readonly LampPlace[], index: number): { width: number; height: number } {
  const own = places[index];
  let { width, height } = PLACE_ROOM;
  for (const other of places) {
    const above = other.up - own.up;
    if (above > 0) height = Math.min(height, above);
    else if (other !== own && above === 0) width = Math.min(width, Math.abs(other.x - own.x) - 4);
  }
  return { width, height };
}

/** How soon a road opens out to the side. The shader draws with the same number, so the light stays on its road. */
export const ROAD_BEND = 1.6;
/** How far to the side a road has gone at `s` of its height. It leaves the lamp going straight up, then opens out. */
export function roadBend(s: number): number {
  'worklet';
  return s * s * (ROAD_BEND - (ROAD_BEND - 1) * s);
}

/** The place a finger means, by its direction from the lamp alone, so a short slide is enough. -1 is none. */
export function placeUnder(x: number, up: number, places: readonly LampPlace[], before: number): number {
  'worklet';
  const far = Math.sqrt(x * x + up * up);
  // Coming back to the lamp, or going below it, lets go of the place.
  if (far < (before < 0 ? LAMP_HOLD : LAMP_HOLD - 6) || up < -0.5 * Math.abs(x)) return -1;
  const angle = Math.atan2(x, Math.max(up, 0.001));
  let best = -1;
  let least = 100;
  for (let i = 0; i < places.length; i += 1) {
    const off = Math.abs(angle - Math.atan2(places[i].x, places[i].up));
    // The place already held keeps hold a little past the middle, so it never flickers between two.
    const pull = i === before ? off - 0.07 : off;
    if (pull < least) { least = pull; best = i; }
  }
  return best;
}

/** The place a pointer means. It has no finger down, so it lets go once it is well past the names. */
export function placeOver(x: number, up: number, places: readonly LampPlace[], before: number): number {
  'worklet';
  const index = placeUnder(x, up, places, before);
  if (index < 0) return -1;
  const { x: toX, up: toUp } = places[index];
  return Math.sqrt(x * x + up * up) > Math.sqrt(toX * toX + toUp * toUp) + LAMP_PAST ? -1 : index;
}

/**
 * Where a finger is, for choosing. A short flick is read from where it landed,
 * so it doesn't matter how squarely the lamp was hit. By the time it nears the
 * names it is read from the lamp, and means the name it is over.
 */
export function fingerFrom(x: number, up: number, landedX: number, landedUp: number): LampPlace {
  'worklet';
  const gone = Math.sqrt((x - landedX) * (x - landedX) + (up - landedUp) * (up - landedUp));
  const still = Math.min(1, Math.max(0, (170 - gone) / 100));
  return { x: x - landedX * still, up: up - landedUp * still };
}

/** Where the light goes: along the road to the place, as far as the finger has gone. */
export function lightOn(place: LampPlace, far: number): LampPlace {
  'worklet';
  const length = Math.sqrt(place.x * place.x + place.up * place.up);
  const s = Math.min(0.8, Math.max(0, far / length));
  return { x: place.x * roadBend(s), up: place.up * s };
}
