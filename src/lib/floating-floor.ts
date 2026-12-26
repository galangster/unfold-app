import { useCallback, useEffect, useRef } from 'react';
import type { LayoutChangeEvent } from 'react-native';
import { create } from 'zustand';

/**
 * What already stands at the foot of the page, by height: a note set aside, and
 * the bar of a reading that is being heard.
 * Whatever floats next goes above it (`useFloatingPlace`).
 * The music player keeps its own height in `ambient-sound-chrome`, whose
 * `useAmbientPlayerScrollPadding` makes room for both at the end of a page too.
 */
type Standing = 'note' | 'voice';

export const useFloatingFloor = create<Record<Standing, number>>(() => ({ note: 0, voice: 0 }));

/** Each one that stands there. For a moment there can be two of the same, when a second set of tabs comes over the first. */
const standing: Record<Standing, Map<object, number>> = { note: new Map(), voice: new Map() };
const tell = (who: Standing): void => useFloatingFloor.setState({ [who]: Math.max(0, ...standing[who].values()) });

/** Gives the `onLayout` of something at the foot of the page, and forgets it once it is gone. */
export function useStandsAtFoot(who: Standing, shown = true): (event: LayoutChangeEvent) => void {
  const me = useRef({}).current;
  useEffect(() => {
    if (!shown) return;
    return () => {
      standing[who].delete(me);
      tell(who);
    };
  }, [me, shown, who]);
  return useCallback((event) => {
    standing[who].set(me, event.nativeEvent.layout.height);
    tell(who);
  }, [me, who]);
}

/** Something that needs the whole page is open in it, such as the Bible's place picker. */
export const useFootCovered = create<{ covered: boolean }>(() => ({ covered: false }));

export function useCoversFoot(covers: boolean): void {
  useEffect(() => {
    if (!covers) return;
    useFootCovered.setState({ covered: true });
    return () => useFootCovered.setState({ covered: false });
  }, [covers]);
}
