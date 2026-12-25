import { useCallback, useEffect, useRef } from 'react';
import { startRevealSound, type RevealNote, type RevealSound } from '@/lib/reveal-sound';
import type { Reveal } from '@/lib/reveal-variant';

/** The sound of a day opening, while its screen is in front. */
export function useRevealSound(name: Reveal, active: boolean) {
  const sound = useRef<RevealSound | null>(null);
  const opened = useRef(false);
  useEffect(() => {
    // Back from another app while the day opens: its sound has been heard, and doesn't begin again.
    if (!active || opened.current) return;
    const started = startRevealSound(name);
    sound.current = started;
    return () => {
      sound.current = null;
      started.leave();
    };
  }, [active, name]);
  const hear = useCallback((note: RevealNote, at: number) => {
    if (note === 'open') opened.current = true;
    sound.current?.play(note, at);
  }, []);
  const share = useCallback((to: number) => sound.current?.follow(to), []);
  return { hear, share };
}
