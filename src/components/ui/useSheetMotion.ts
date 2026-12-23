/**
 * Unfold Design System — sheet motion
 * The entrance, exit and drag-to-dismiss every bottom sheet shares. Sheets keep
 * their own layout; this owns how the surface moves.
 *
 * Reduced motion snaps the surface instead of sliding it.
 */

import { useCallback, useEffect, useMemo } from 'react';
import type { LayoutChangeEvent } from 'react-native';
import { Gesture } from 'react-native-gesture-handler';
import { runOnJS, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { Ease } from '@/constants/animations';
import {
  SHEET_DISMISS_MS,
  SHEET_OFFSCREEN,
  SHEET_RETURN,
  SHEET_RUBBER_BAND,
  SHEET_SLIDE_IN,
  shouldDismissSheet,
} from './sheet-motion';

export { SHEET_DISMISS_MS, SHEET_OFFSCREEN, SHEET_SLIDE_IN } from './sheet-motion';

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
  // How far the surface has to go to clear the screen. A tall sheet needs more than the default.
  const travel = useSharedValue(SHEET_OFFSCREEN);

  /** Give this to the surface, so that a sheet taller than the default leaves the screen whole. */
  const onSheetLayout = useCallback(
    (event: LayoutChangeEvent) => {
      travel.value = Math.max(SHEET_OFFSCREEN, event.nativeEvent.layout.height);
    },
    [travel],
  );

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
        translateY.value = travel.value;
        after();
        return;
      }
      translateY.value = withTiming(travel.value, { duration: SHEET_DISMISS_MS, easing: Ease.out });
      setTimeout(after, SHEET_DISMISS_MS);
    },
    [reducedMotion, translateY, travel],
  );

  const sheetMotionStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }],
  }));

  /** For `SheetScrim`: full while the sheet is up, gone once it is off screen. */
  const scrimStyle = useAnimatedStyle(() => ({
    opacity: 1 - Math.min(1, Math.max(0, translateY.value / travel.value)),
  }));

  return { translateY, reducedMotion, slideOut, sheetMotionStyle, scrimStyle, onSheetLayout };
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
 * dismiss distance or speed; call `slideOut` from it. A flick back up always
 * keeps the sheet, and the surface returns at the speed the finger left it.
 */
export function useSheetDrag(
  { translateY, reducedMotion }: Pick<ReturnType<typeof useSheetMotion>, 'translateY' | 'reducedMotion'>,
  onDismiss: () => void,
  { verticalOnly = false }: SheetDragOptions = {},
) {
  // Where the surface was when the finger landed, so catching it mid-slide does not jump.
  const grabbedAt = useSharedValue(0);

  return useMemo(
    () => {
      const pan = Gesture.Pan();
      if (verticalOnly) pan.activeOffsetY([-8, 8]).failOffsetX([-28, 28]);
      return pan
        .onStart(() => {
          grabbedAt.value = translateY.value;
        })
        .onUpdate((event) => {
          const next = grabbedAt.value + event.translationY;
          translateY.value = next > 0 ? next : next * SHEET_RUBBER_BAND;
        })
        .onEnd((event) => {
          if (shouldDismissSheet(event.translationY, event.velocityY)) {
            runOnJS(onDismiss)();
            return;
          }
          translateY.value = reducedMotion ? 0 : withSpring(0, { ...SHEET_RETURN, velocity: event.velocityY });
        });
    },
    [grabbedAt, onDismiss, reducedMotion, translateY, verticalOnly],
  );
}
