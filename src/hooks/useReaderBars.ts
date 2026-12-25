import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSharedValue, withTiming } from 'react-native-reanimated';
import type { ReaderChrome } from '@/components/bible/ChapterPage';
import { Move } from '@/constants/animations';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { nextBibleTabBarStateAfterActions } from '@/lib/bible-reader-visuals';
import { useUIState } from '@/lib/ui-state';

/**
 * The bars around a chapter. They leave as the reader goes on and return as they
 * turn back: the lamp sinks, and it is gone while verses are chosen. The scroll runs on
 * the UI thread and only crosses to JS when a bar leaves or returns.
 */
export function useReaderBars({ choosing, hasSideRail, fixed, inFront }: {
  choosing: boolean;
  hasSideRail: boolean;
  /** A screen reader can't reach a bar that has left, so they stay. */
  fixed: boolean;
  /** The reader's page is the one on screen. */
  inFront: boolean;
}) {
  const { reducedMotion } = useAccessibleAnimation();
  const setTabBarHidden = useUIState((state) => state.setTabBarHidden);
  const hidden = useSharedValue(false);
  const held = useSharedValue(false);
  const progress = useSharedValue(0);
  const offset = useSharedValue(0);
  const away = useSharedValue(0);
  const [isAway, setIsAway] = useState(false);
  const tabBarHiddenRef = useRef(false);
  // Whether scrolling had already sunk the lamp before verses were chosen.
  const wasScrolledAwayRef = useRef(false);
  const wasChoosingRef = useRef(false);
  // Read when a bar moves. Turning it on or off moves no bar.
  const reducedMotionRef = useRef(reducedMotion);
  useEffect(() => { reducedMotionRef.current = reducedMotion; }, [reducedMotion]);

  const applyTabBar = useCallback((next: boolean, mode?: 'slide' | 'instant') => {
    setTabBarHidden(next, mode);
    tabBarHiddenRef.current = next;
    hidden.value = next;
  }, [hidden, setTabBarHidden]);

  const onHidden = useCallback((next: boolean) => {
    // A scroll says where the lamp stands now, whatever it did before verses were chosen.
    wasScrolledAwayRef.current = false;
    applyTabBar(next);
    setIsAway(next);
    away.value = reducedMotionRef.current ? Number(next) : withTiming(Number(next), Move.settle);
  }, [applyTabBar, away]);

  /** Another chapter begins, so both bars are back. */
  const bringBack = useCallback(() => onHidden(false), [onHidden]);

  // Leaving the page raises what this reader put away, sunk or gone, also while verses are still chosen.
  // As a cleanup it comes before the next page takes the lamp away for itself.
  useEffect(() => {
    if (!inFront) return;
    return () => { if (tabBarHiddenRef.current) bringBack(); };
  }, [bringBack, inFront]);

  useEffect(() => {
    // A page that is not in front may still be rolling, and moves no bars.
    held.value = choosing || fixed || !inFront;
    const alreadyChoosing = wasChoosingRef.current;
    wasChoosingRef.current = choosing && inFront;
    if (!inFront) return;
    if (hasSideRail) {
      // The rail never leaves on scroll, so letting go of the verses always brings it back.
      wasScrolledAwayRef.current = false;
      applyTabBar(choosing, 'instant');
      return;
    }
    if (choosing && !alreadyChoosing) wasScrolledAwayRef.current = tabBarHiddenRef.current;
    // At once: the tray stands where the lamp was.
    const next = nextBibleTabBarStateAfterActions({
      showActions: choosing,
      wasScrollHiddenBeforeActions: wasScrolledAwayRef.current,
    });
    applyTabBar(next.hidden, next.mode);
  }, [applyTabBar, choosing, fixed, hasSideRail, held, inFront]);

  useEffect(() => {
    if (!fixed || !inFront) return;
    bringBack();
    // The tray still stands where the lamp was.
    if (choosing) applyTabBar(true, 'instant');
  }, [applyTabBar, bringBack, choosing, fixed, inFront]);

  const chrome = useMemo<ReaderChrome>(() => ({ hidden, held, offset, progress, onHidden }), [held, hidden, offset, onHidden, progress]);
  return { chrome, away, isAway, bringBack };
}
