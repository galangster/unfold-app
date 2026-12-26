/**
 * The sound of the land a new series is made in. The questions and the wait
 * are two screens with one land, so it is held by whichever is there and goes
 * on from one to the other.
 */
import { groundOf, type Land } from '@/lib/path-land';
import { GROUND_SOUNDS, PATH_SOUNDS } from '@/lib/path-sound-assets';
import { SCENE_FADES, startSceneSound, type SceneSound } from '@/lib/scene-sound';

/** Long enough for the next screen to take it over (ms). */
const HANDED_ON = 1500;
/** How long after the last screen has gone the phone is free for another sound (ms). */
export const PATH_LETS_GO = HANDED_ON + SCENE_FADES;
/** `open` is eleven and a half seconds long, with its room (ms). */
const OPENING_LASTS = 12000;

let sound: SceneSound | null = null;
let holding = 0;
let share = 0;
let opened = false;
let going: ReturnType<typeof setTimeout> | null = null;

/** Starts it, also after a recording or another app took the sound away. */
function begin(first?: number): void {
  if (!holding || (sound && !sound.over)) return;
  sound = startSceneSound({
    quiet: PATH_SOUNDS.quiet,
    full: PATH_SOUNDS.full,
    first,
    ready: [...PATH_SOUNDS.steps.slice(0, 6), PATH_SOUNDS.give, PATH_SOUNDS.write, PATH_SOUNDS.open],
  });
  if (!opened) sound.bed(1 - share, share);
}

export const pathSounds = {
  /** A screen with the land on it is here. */
  hold(): void {
    holding += 1;
    if (going) clearTimeout(going);
    going = null;
    if (sound && !sound.over) return;
    opened = false;
    share = 0;
    begin(PATH_SOUNDS.arrive);
  },
  /** That screen has gone. */
  letGo(): void {
    holding = Math.max(0, holding - 1);
    if (holding || going) return;
    going = setTimeout(() => {
      going = null;
      sound?.bed(0, 0);
      sound?.leave(opened ? OPENING_LASTS : SCENE_FADES);
      sound = null;
    }, HANDED_ON);
  },
  /** This much of the chord is there: 0 to 1. */
  follow(next: number): void {
    share = next;
    opened = false;
    begin();
    sound?.bed(1 - share, share);
  },
  /** The bed goes quiet. Notes can still be heard. */
  rest(): void {
    sound?.bed(0, 0);
  },
  /** The light reached the nth place on the way, from 0. */
  step(place: number): void {
    sound?.strike(PATH_SOUNDS.steps[Math.min(Math.max(place, 0), PATH_SOUNDS.steps.length - 1)]);
  },
  /** A screen's own sound that may be next, so that it comes with its touch. */
  ready(source: number): void {
    sound?.ready(source);
  },
  /** Something of a screen's own, in the same key: a door on its way open. */
  strike(source: number): void {
    sound?.strike(source);
  },
  /** A land comes. */
  land(land: Land): void {
    sound?.strike(GROUND_SOUNDS[groundOf(land)]);
  },
  /** What someone wrote goes into the light. */
  give(): void {
    sound?.strike(PATH_SOUNDS.give);
  },
  /** The series is asked for. */
  write(): void {
    sound?.strike(PATH_SOUNDS.write);
  },
  /** The sun comes up. */
  open(): void {
    opened = true;
    if (sound && !sound.over) {
      sound.bed(0, 0);
      sound.strike(PATH_SOUNDS.open);
    } else begin(PATH_SOUNDS.open);
  },
};
