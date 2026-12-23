/**
 * Unfold Design System — sheet motion
 * The entrance, exit and drag-to-dismiss every bottom sheet shares. Sheets keep
 * their own layout; this owns how the surface moves.
 *
 * Reduced motion snaps the surface instead of sliding it.
 */

import { useCallback, useEffect, useMemo } from 'react';
import { Gesture } from 'react-native-gesture-handler';
import { runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { Duration, Ease } from '@/constants/animations';

/** Far enough below the screen edge to hide the tallest sheet's leading edge. */
export const SHEET_OFFSCREEN = 500;
export const SHEET_SLIDE_IN = { duration: Duration.slow, easing: Ease.out };
export const SHEET_DISMISS_MS = Duration.fast;

const DISMISS_DISTANCE = 80;
const DISMISS_VELOCITY = 500;
/** Share of an upward drag the surface follows, so it feels held rather than stuck. */
const RUBBER_BAND = 0.2;

interface SheetMotionOptions {
  visible: boolean;
  reducedMotion: boolean;
  /** Where the surface starts. Pass 0 when the sheet plays its own entrance. */
  enterFrom?: number;
}

export function useSheetMotion({
  visible,
  reducedMotion,
  enterFrom = SHEET_OFFSCREEN,
}: SheetMotionOptions) {
  const translateY = useSharedValue(enterFrom);

  useEffect(() => {
    if (!visible) return;
    if (reducedMotion || enterFrom === 0) {
      translateY.value = 0;
      return;
    }
    translateY.value = enterFrom;
    translateY.value = withTiming(0, SHEET_SLIDE_IN);
  }, [visible, reducedMotion, enterFrom, translateY]);

  /** Move the surface off screen, then run `after` (usually `onClose`). */
  const slideOut = useCallback(
    (after: () => void) => {
      if (reducedMotion) {
        translateY.value = SHEET_OFFSCREEN;
        after();
        return;
      }
      translateY.value = withTiming(SHEET_OFFSCREEN, { duration: SHEET_DISMISS_MS });
      setTimeout(after, SHEET_DISMISS_MS);
    },
    [reducedMotion, translateY],
  );

  const sheetMotionStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }],
  }));

  return { translateY, reducedMotion, slideOut, sheetMotionStyle };
}

interface SheetDragOptions {
  /**
   * Wait for a clearly vertical drag. Use when the drag region sits beside
   * buttons or above a scroll view.
   */
  verticalOnly?: boolean;
}

/**
 * Drag the surface down to dismiss it. `onDismiss` runs once the drag passes the
 * dismiss distance or speed; call `slideOut` from it.
 */
export function useSheetDrag(
  { translateY, reducedMotion }: Pick<ReturnType<typeof useSheetMotion>, 'translateY' | 'reducedMotion'>,
  onDismiss: () => void,
  { verticalOnly = false }: SheetDragOptions = {},
) {
  return useMemo(
    () => {
      const pan = Gesture.Pan();
      if (verticalOnly) pan.activeOffsetY([-8, 8]).failOffsetX([-28, 28]);
      return pan
        .onUpdate((event) => {
          translateY.value =
            event.translationY > 0 ? event.translationY : event.translationY * RUBBER_BAND;
        })
        .onEnd((event) => {
          if (event.translationY > DISMISS_DISTANCE || event.velocityY > DISMISS_VELOCITY) {
            runOnJS(onDismiss)();
            return;
          }
          translateY.value = reducedMotion ? 0 : withTiming(0, SHEET_SLIDE_IN);
        });
    },
    [onDismiss, reducedMotion, translateY, verticalOnly],
  );
}
