import { REVEAL_SOUNDS } from '@/lib/reveal-sound-assets';
import { SCENE_FADES, startSceneSound } from '@/lib/scene-sound';
import type { Welcome } from '@/lib/welcome-back';
import { WELCOME_SCORES } from '@/lib/welcome-sound-assets';

export interface WelcomeSound {
  /** `at` counts the steps from 1. */
  play(note: 'touch' | 'step' | 'open', at: number): void;
  /** How far the light has come, 0 to 1. More of the chord comes in with it. */
  follow(share: number): void;
  /** Today is there. What has begun is heard to its end, unless the reader skipped. */
  leave(skipped: boolean): void;
}

/** The openings are ten and a half seconds long, with their room (ms). */
const OPENING_LASTS = 11000;

/** The sound of one welcome. */
export function startWelcomeSound(welcome: Welcome): WelcomeSound {
  const score = WELCOME_SCORES[welcome];
  const sound = startSceneSound({
    quiet: score.quiet,
    full: score.full,
    first: REVEAL_SOUNDS.arrive,
    ready: [score.open, REVEAL_SOUNDS.touch, ...score.steps],
  });
  let opened = false;
  sound.bed(1, 0);
  return {
    play(note, at) {
      if (note === 'step') sound.strike(score.steps[Math.min(at, score.steps.length) - 1]);
      else if (note === 'touch') sound.strike(REVEAL_SOUNDS.touch);
      else {
        opened = true;
        sound.bed(0, 0);
        sound.strike(score.open);
      }
    },
    follow(share) {
      if (!opened) sound.bed(1 - share, share);
    },
    leave(skipped) {
      sound.bed(0, 0);
      sound.leave(opened && !skipped ? OPENING_LASTS : SCENE_FADES);
    },
  };
}
