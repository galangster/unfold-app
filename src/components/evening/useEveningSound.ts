import { useEffect, useMemo, useRef } from 'react';
import { useAppForegrounded } from '@/hooks/useAppForegrounded';
import { startEveningSound, type Beds, type EveningSound } from '@/lib/evening-sound';

/** The sound of the evening while its page is in front. After goodnight it doesn't begin again. */
export function useEveningSound(): Omit<EveningSound, 'leave' | 'beds'> {
  const sound = useRef<EveningSound | null>(null);
  const over = useRef(false);
  const left = useRef<Beds | undefined>(undefined);
  const foregrounded = useAppForegrounded();
  useEffect(() => {
    if (!foregrounded || over.current) return;
    const started = startEveningSound(left.current);
    sound.current = started;
    return () => {
      sound.current = null;
      left.current = started.beds;
      started.leave();
    };
  }, [foregrounded]);
  return useMemo(() => ({
    take: () => sound.current?.take(),
    go: (order: number) => sound.current?.go(order),
    kept: (order: number) => sound.current?.kept(order),
    verse: () => sound.current?.verse(),
    night: () => {
      over.current = true;
      sound.current?.night();
    },
  }), []);
}
