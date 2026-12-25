import { useCallback, useEffect } from 'react';
import type { LayoutChangeEvent } from 'react-native';
import { create } from 'zustand';

/**
 * What already stands at the foot of the page, by height: a note set aside and
 * the narration player. Whatever floats next goes above them (`useFloatingPlace`).
 * The music player keeps its own height in `ambient-sound-chrome`, whose
 * `useAmbientPlayerScrollPadding` makes room for the note at the end of a page too.
 */
type Standing = 'note' | 'narration';

export const useFloatingFloor = create<Record<Standing, number>>(() => ({ note: 0, narration: 0 }));

/** Gives the `onLayout` of something at the foot of the page, and forgets it once it is gone. */
export function useStandsAtFoot(who: Standing, shown = true): (event: LayoutChangeEvent) => void {
  useEffect(() => {
    if (!shown) return;
    return () => useFloatingFloor.setState({ [who]: 0 });
  }, [shown, who]);
  return useCallback((event) => useFloatingFloor.setState({ [who]: event.nativeEvent.layout.height }), [who]);
}
