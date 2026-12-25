import { useEffect, useRef } from 'react';
import type { LandName } from '@/lib/day-lands';
import { playFinishSound, type FinishSound } from '@/lib/finish-sounds';

/** A tap to the end: the sun goes out and the star comes up, and the sound goes with them. */
export const SKIPPED_FADE = 1200;
/** The reader goes on: it does not follow them far into the next page. */
export const LEFT_FADE = 700;

/** The sound of the land at the end of a day. It begins with the scene, and not at all where the scene is over at once. */
export function useFinishSound(land: LandName, skipped: boolean) {
  const sound = useRef<FinishSound | null>(null);
  const first = useRef({ land, skipped });
  useEffect(() => {
    if (!first.current.skipped) sound.current = playFinishSound(first.current.land);
    return () => {
      sound.current?.fade(LEFT_FADE);
      sound.current = null;
    };
  }, []);
  useEffect(() => {
    if (skipped) sound.current?.fade(SKIPPED_FADE);
  }, [skipped]);
}
