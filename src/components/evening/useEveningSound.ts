import { useEffect, useMemo, useRef } from 'react';
import { useIsFocused } from 'expo-router';
import { useAppForegrounded } from '@/hooks/useAppForegrounded';
import { startEveningSound, VERSE_BEDS, type Beds, type EveningSound } from '@/lib/evening-sound';

/** The sound of the evening while its page is in front. Goodnight is heard to its end, and after it nothing begins again. */
export function useEveningSound(): Omit<EveningSound, 'leave' | 'beds'> {
  const sound = useRef<EveningSound | null>(null);
  const over = useRef(false);
  const left = useRef<Beds | undefined>(undefined);
  const foregrounded = useAppForegrounded();
  // Another page can stand over this one, and the app can come back to that.
  const focused = useIsFocused();
  const inFront = foregrounded && focused;
  useEffect(() => {
    if (!inFront || over.current) return;
    const started = startEveningSound(left.current);
    sound.current = started;
    return () => {
      sound.current = null;
      left.current = started.beds;
      started.leave();
    };
  }, [inFront]);
  return useMemo(() => ({
    take: () => sound.current?.take(),
    go: (order: number) => sound.current?.go(order),
    kept: (order: number) => sound.current?.kept(order),
    verse: () => {
      // The verse can come while another page is over this one. Then the sound comes back to it.
      if (sound.current) sound.current.verse();
      else left.current = VERSE_BEDS;
    },
    night: () => {
      over.current = true;
      sound.current?.night();
    },
  }), []);
}
