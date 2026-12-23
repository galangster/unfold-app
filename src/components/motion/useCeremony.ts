import { useCallback, useEffect, useRef } from 'react';
import { cancelAnimation, useSharedValue, withTiming } from 'react-native-reanimated';
import { Ceremony, Ease, Passage } from '@/constants/animations';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';

export interface CeremonyBeat {
  /** Milliseconds from the start. */
  at: number;
  /** Usually a vibration, so it lands with what the reader sees. */
  play: () => void;
}

/** How far a part that starts at `start` and lasts `duration` has come, from 0 to 1, slowing as it lands. */
export function ceremonyPart(clock: number, start: number, duration: number): number {
  'worklet';
  const along = Math.min(1, Math.max(0, (clock - start) / duration));
  return 1 - Math.pow(1 - along, 3);
}

/**
 * One long moment told by one clock, so light, words and vibration can't drift
 * apart. Draw each part from `clock` with `ceremonyPart`. `complete` ends it at
 * once and is what a tap anywhere calls; beats not yet reached stay silent.
 *
 * Under Reduce Motion the whole of it is a short fade and only the first beat
 * plays. Parts that would move must hold still then; `InTurn` does.
 */
export function useCeremony(playing: boolean, beats: readonly CeremonyBeat[] = [], length: number = Ceremony.length) {
  const { reducedMotion } = useAccessibleAnimation();
  const clock = useSharedValue(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const latestBeats = useRef(beats);
  useEffect(() => {
    latestBeats.current = beats;
  }, [beats]);

  const silence = useCallback(() => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  }, []);

  useEffect(() => {
    if (!playing) {
      clock.value = 0;
      return;
    }
    if (reducedMotion) {
      clock.value = 0;
      clock.value = withTiming(length, Passage.still);
      latestBeats.current[0]?.play();
      return;
    }
    clock.value = 0;
    clock.value = withTiming(length, { duration: length, easing: Ease.steady });
    timers.current = latestBeats.current.map(({ at, play }) => setTimeout(play, at));
    return () => {
      silence();
      cancelAnimation(clock);
    };
  }, [clock, length, playing, reducedMotion, silence]);

  const complete = useCallback(() => {
    silence();
    clock.value = withTiming(length, Passage.still);
  }, [clock, length, silence]);

  return { clock, complete };
}
