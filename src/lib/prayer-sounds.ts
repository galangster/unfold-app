import { PRAYER_SOUNDS } from '@/lib/prayer-sound-assets';
import { startSceneSound, type SceneSound } from '@/lib/scene-sound';

export type PrayerNote = 'near' | 'lit' | 'amen' | 'answered' | 'kept';

/** What was struck last may ring to its end, with its room (ms). */
const RINGS = 9000;

export interface PrayerSound {
  /** `near` is a lamp being stood before, and the sound under it begins there. */
  play(note: PrayerNote): void;
  /** Someone is praying: the chord opens under the hand. */
  hold(on: boolean): void;
  /** Back to the wall, or away. The bed goes out and what rings may ring on. */
  leave(): void;
}

/** The sound of one visit to the wall. It starts with the first lamp that is touched, and begins again after a recording or a call took it away. */
export function prayerSound(): PrayerSound {
  let sound: SceneSound | null = null;
  const begin = (first?: PrayerNote): boolean => {
    if (sound && !sound.over) return false;
    sound = startSceneSound({
      quiet: PRAYER_SOUNDS.quiet,
      full: PRAYER_SOUNDS.full,
      first: first && PRAYER_SOUNDS[first],
      ready: [PRAYER_SOUNDS.amen, PRAYER_SOUNDS.answered, PRAYER_SOUNDS.near],
    });
    sound.bed(1, 0);
    return true;
  };
  return {
    play(note) {
      if (!begin(note)) sound?.strike(PRAYER_SOUNDS[note]);
    },
    hold(on) {
      begin();
      sound?.bed(on ? 0 : 1, on ? 1 : 0);
    },
    leave() {
      sound?.bed(0, 0);
      sound?.leave(RINGS);
      sound = null;
    },
  };
}
