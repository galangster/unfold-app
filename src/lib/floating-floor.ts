import { useCallback, useEffect } from 'react';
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

/** Gives the `onLayout` of something at the foot of the page, and forgets it once it is gone. */
export function useStandsAtFoot(who: Standing, shown = true): (event: LayoutChangeEvent) => void {
  useEffect(() => {
    if (!shown) return;
    return () => useFloatingFloor.setState({ [who]: 0 });
  }, [shown, who]);
  return useCallback((event) => useFloatingFloor.setState({ [who]: event.nativeEvent.layout.height }), [who]);
}
