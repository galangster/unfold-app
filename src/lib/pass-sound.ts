import { SCENE_FADES, startSceneSound, type SceneSound } from '@/lib/scene-sound';

/** The sounds of a verse going into a light, and of the light going to someone. */
const SOUNDS = {
  begin: require('../../assets/audio/pass/begin.m4a'),
  lift: require('../../assets/audio/pass/lift.m4a'),
  gone: require('../../assets/audio/pass/gone.m4a'),
} as const;

/** How long a light that went still sounds, with its room (ms). */
const RINGS = 9000;
let sound: SceneSound | null = null;

function play(name: keyof typeof SOUNDS) {
  if (sound && !sound.over) sound.strike(SOUNDS[name]);
  // The phone's share sheet took the last one away.
  else sound = startSceneSound({ quiet: null, full: null, first: SOUNDS[name], ready: Object.values(SOUNDS) });
}

export const passSound = {
  begin: () => play('begin'),
  lift: () => play('lift'),
  gone: () => play('gone'),
  /** The page has closed. A light that went rings out under the next one. */
  leave(ringing: boolean): void {
    sound?.leave(ringing ? RINGS : SCENE_FADES);
    sound = null;
  },
};
