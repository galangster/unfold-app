import { PATH_SOUNDS } from '@/lib/path-sound-assets';
import { startSceneSound } from '@/lib/scene-sound';
import type { YearDay } from './church-year';

const NEAR: number = require('../../assets/audio/year/near.m4a');
const FAR: number = require('../../assets/audio/year/far.m4a');
const GREAT: number = require('../../assets/audio/year/great.m4a');

export interface YearSound {
  /** A day came to the top. Only the great ones have a note. */
  day(day: YearDay): void;
  near(): void;
  far(): void;
  stop(): void;
}

/** The sound of the year as a circle: more of the chord is there the higher the day at the top, from `first` on. */
export function startYearSound(first: number): YearSound {
  const notes = PATH_SOUNDS.steps;
  let height = first;
  let gone = false;
  const begin = (arrives: number) => {
    const made = startSceneSound({ quiet: PATH_SOUNDS.quiet, full: PATH_SOUNDS.full, first: arrives, ready: [NEAR, FAR, GREAT, ...notes.slice(0, 7)] });
    made.bed(1 - height * 0.8, height * 0.8);
    return made;
  };
  let sound = begin(PATH_SOUNDS.arrive);
  /** Starts it again after another app, a call or a recording took the sound away. */
  const strike = (note: number | null) => {
    // Only with a note, so a phone that wants no sound isn't asked again for every day that passes.
    if (gone || note === null) return;
    if (sound.over) sound = begin(note);
    else sound.strike(note);
  };
  return {
    day(day) {
      height = day.height;
      strike(day.feast ? (height === 1 ? GREAT : notes[Math.round(height * 7)]) : null);
      sound.bed(1 - height * 0.8, height * 0.8);
    },
    near: () => strike(NEAR),
    far: () => strike(FAR),
    stop() {
      gone = true;
      sound.stop();
    },
  };
}
