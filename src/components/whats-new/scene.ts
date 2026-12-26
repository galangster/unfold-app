import { useEffect } from 'react';
import { ringOutFirstRun, soundPage } from '@/lib/first-run-sound';

/** The part of the window a chapter's scene has to itself, in points. */
export interface SceneArea { x: number; y: number; width: number; height: number }

/** Words that take the place of a chapter's own for a while: a verse, or what the companion answers. */
export interface SceneWords { title: string; line: string }

export interface SceneProps {
  area: SceneArea;
  /** Puts these in the place of the chapter's words. `null` brings those back. */
  onSay: (words: SceneWords | null) => void;
}

/** A little longer than a sound needs, so the phone is surely free (ms). */
const SPARE = 100;
/** Only one sound of the app can hold the phone's sound at a time. The last one lets go of it here. */
let freeAt = 0;
export const soundFreeIn = (after: number) => { freeAt = Date.now() + after + SPARE; };
/** Begins once the last scene's sound has let go. Asked for sooner, it would be refused and never come. */
export function onceSoundIsFree(begin: () => void): () => void {
  const begins = setTimeout(begin, Math.max(0, freeAt - Date.now()));
  return () => clearTimeout(begins);
}

/** One of the soft sounds of the first run, for as long as this scene is there. */
export function useSceneSound(page: string) {
  useEffect(() => {
    const leave = onceSoundIsFree(() => soundPage(page));
    return () => {
      leave();
      ringOutFirstRun();
    };
  }, [page]);
}
