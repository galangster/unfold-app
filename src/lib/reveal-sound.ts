import { REVEAL_SCORES, REVEAL_SOUNDS } from '@/lib/reveal-sound-assets';
import type { Reveal } from '@/lib/reveal-variant';
import { SCENE_FADES, startSceneSound } from '@/lib/scene-sound';

/** What can be heard on the way. `at` counts the steps from 1. */
export type RevealNote = 'touch' | 'drop' | 'back' | 'knock' | 'step' | 'open';

export interface RevealSound {
  play(note: RevealNote, at: number): void;
  /** The light has come this far: 0 to 1. More of the chord comes in with it. */
  follow(share: number): void;
  /** The screen is going. A day that has begun to open is heard to its end. */
  leave(): void;
}

/** The openings are ten and a half seconds long, with their room (ms). */
const OPENING_LASTS = 11000;

/** The sound of one day opening. */
export function startRevealSound(name: Reveal): RevealSound {
  const score = REVEAL_SCORES[name];
  const sound = startSceneSound({
    quiet: score.quiet,
    full: score.full,
    first: name === 'word' ? undefined : REVEAL_SOUNDS.arrive,
    ready: [
      score.open,
      REVEAL_SOUNDS.touch,
      ...score.steps,
      ...(name === 'door' ? [REVEAL_SOUNDS.knock] : []),
      ...(name === 'still' ? REVEAL_SOUNDS.drops : []),
    ],
  });
  let opened = false;
  let drops = 0;
  sound.bed(1, 0);

  return {
    play(note, at) {
      if (note === 'step') sound.strike(score.steps[Math.min(at, score.steps.length) - 1]);
      else if (note === 'drop') {
        drops += 1;
        sound.strike(REVEAL_SOUNDS.drops[drops % REVEAL_SOUNDS.drops.length]);
      } else if (note === 'open') {
        opened = true;
        sound.bed(0, 0);
        sound.strike(score.open);
      } else sound.strike(REVEAL_SOUNDS[note]);
    },
    follow(share) {
      if (!opened) sound.bed(1 - share, share);
    },
    leave() {
      sound.bed(0, 0);
      sound.leave(opened ? OPENING_LASTS : SCENE_FADES);
    },
  };
}
