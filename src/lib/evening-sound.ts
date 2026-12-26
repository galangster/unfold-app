import { EVENING_SOUNDS } from '@/lib/evening-sound-assets';
import { SCENE_FADES, startSceneSound } from '@/lib/scene-sound';

/** The evening gets quieter with every light, down to this much. */
const LOWEST = 0.55;
/** What is left of the night on a black page. */
const ASLEEP = 0.4;
/** `night` is fourteen seconds long, with its room (ms). */
const NIGHT_LASTS = 14500;
/** The night goes on this long on the black page, for someone who left the phone unlocked (ms). */
const STAYS = 10 * 60 * 1000;

export interface EveningSound {
  /** A finger takes a light. */
  take(): void;
  /** The nth light is let go, from 0. */
  go(order: number): void;
  /** And has reached its place. */
  kept(order: number): void;
  /** Every star draws its way. */
  verse(): void;
  night(): void;
  /** The page is gone. A goodnight is heard to its end. */
  leave(): void;
  /** How loud its two beds are to be. */
  readonly beds: Beds;
}
export interface Beds { quiet: number; full: number }

/** Under the verse the sky is at its fullest. */
export const VERSE_BEDS: Beds = { quiet: 0, full: 1 };

/** The sound of one evening. After an interruption it goes on `from` where it was, without arriving again. */
export function startEveningSound(from?: Beds): EveningSound {
  const sound = startSceneSound({
    quiet: EVENING_SOUNDS.quiet,
    full: EVENING_SOUNDS.full,
    first: from ? undefined : EVENING_SOUNDS.arrive,
    ready: [EVENING_SOUNDS.take, ...EVENING_SOUNDS.go, ...EVENING_SOUNDS.kept, EVENING_SOUNDS.verse, EVENING_SOUNDS.night],
  });
  let asleep = false;
  let ending: ReturnType<typeof setTimeout> | null = null;
  let beds: Beds = from ?? { quiet: 1, full: 0 };
  const bed = (quiet: number, full: number) => {
    beds = { quiet, full };
    sound.bed(quiet, full);
  };
  bed(beds.quiet, beds.full);
  return {
    get beds() { return beds; },
    take: () => sound.strike(EVENING_SOUNDS.take),
    go(order) {
      bed(1 - (1 - LOWEST) * ((order + 1) / EVENING_SOUNDS.go.length), 0);
      sound.strike(EVENING_SOUNDS.go[order]);
    },
    kept: (order) => sound.strike(EVENING_SOUNDS.kept[order]),
    verse() {
      bed(VERSE_BEDS.quiet, VERSE_BEDS.full);
      sound.strike(EVENING_SOUNDS.verse);
    },
    night() {
      asleep = true;
      bed(ASLEEP, 0);
      sound.strike(EVENING_SOUNDS.night);
      ending = setTimeout(() => sound.bed(0, 0), STAYS);
    },
    leave() {
      if (ending) clearTimeout(ending);
      sound.bed(0, 0);
      sound.leave(asleep ? NIGHT_LASTS : SCENE_FADES);
    },
  };
}
