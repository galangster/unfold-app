/**
 * Unfold Design System — sheet motion
 * The entrance, exit and drag-to-dismiss every bottom sheet shares. Sheets keep
 * their own layout; this owns how the surface moves.
 *
 * Reduced motion snaps the surface instead of sliding it.
 */

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import type { LayoutChangeEvent } from 'react-native';
import { Gesture } from 'react-native-gesture-handler';
import { runOnJS, useAnimatedStyle, useSharedValue, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';
import {
  SHEET_CLEARANCE,
  SHEET_GONE_AFTER_MS,
  SHEET_LATEST_START_MS,
  SHEET_RETURN,
  SHEET_RUBBER_BAND,
  SHEET_SLIDE_IN,
  SHEET_WAITING,
  sheetLeave,
  shouldDismissSheet,
} from './sheet-motion';

export { SHEET_DISMISS_MS, SHEET_SLIDE_IN } from './sheet-motion';

interface SheetMotionOptions {
  visible: boolean;
  reducedMotion: boolean;
  /** Pass 0 when the sheet plays its own entrance. */
  enterFrom?: 0;
}

/**
 * The slide starts once the modal is on screen and the surface has its height.
 * A slide begun with the render is half over by the time iOS shows the modal,
 * so the sheet would appear partway up.
 */
export function useSheetMotion({ visible, reducedMotion, enterFrom }: SheetMotionOptions) {
  const ownEntrance = enterFrom === 0;
  const translateY = useSharedValue(ownEntrance ? 0 : SHEET_WAITING);
  // How far the surface has to go to clear the screen.
  const travel = useSharedValue(SHEET_WAITING);
  /** The speed of the drag that closes the sheet, until the slide out takes it over. */
  const thrown = useSharedValue(0);
  const height = useRef(0);
  const onScreen = useRef(false);
  const started = useRef(false);
  const leaving = useRef(false);
  /** Counts openings, so that the end of one never closes the next. */
  const opening = useRef(0);

  const slideIn = useCallback(() => {
    if (started.current) return;
    started.current = true;
    if (reducedMotion) {
      translateY.value = 0;
      return;
    }
    // Not read back from `travel`, which may still be on its way to the UI thread.
    translateY.value = height.current > 0 ? height.current + SHEET_CLEARANCE : SHEET_WAITING;
    translateY.value = withTiming(0, SHEET_SLIDE_IN);
  }, [reducedMotion, translateY]);

  /** Give this to the surface: it slides exactly its own height. */
  const onSheetLayout = useCallback(
    (event: LayoutChangeEvent) => {
      height.current = event.nativeEvent.layout.height;
      travel.value = height.current + SHEET_CLEARANCE;
      if (visible && onScreen.current && height.current > 0) slideIn();
    },
    [slideIn, travel, visible],
  );

  /** Give this to the modal around the surface. */
  const onShow = useCallback(() => {
    // Told late, after the sheet was closed again.
    if (!visible) return;
    onScreen.current = true;
    if (height.current > 0) slideIn();
  }, [slideIn, visible]);

  // The height is kept: a sheet opened again while iOS still puts the last one
  // away is the same surface, which reports no new layout.
  useLayoutEffect(() => {
    if (!visible) return;
    leaving.current = false;
    onScreen.current = false;
    opening.current += 1;
    thrown.value = 0;
    if (ownEntrance) {
      started.current = true;
      translateY.value = 0;
      return;
    }
    started.current = false;
    translateY.value = SHEET_WAITING;
  }, [visible, ownEntrance, thrown, translateY]);

  useEffect(() => {
    if (!visible || started.current) return;
    const latest = setTimeout(slideIn, SHEET_LATEST_START_MS);
    return () => clearTimeout(latest);
  }, [visible, slideIn]);

  /** Move the surface off screen, then run `after` (usually `onClose`). A second call on the way out does nothing. */
  const slideOut = useCallback(
    (after: () => void) => {
      if (leaving.current) return;
      const goes = started.current && !reducedMotion;
      started.current = true;
      leaving.current = true;
      if (!goes) {
        translateY.value = travel.value;
        after();
        return;
      }
      const left = opening.current;
      const leave = sheetLeave(translateY.value, travel.value, thrown.value);
      thrown.value = 0;
      translateY.value = withTiming(travel.value, leave);
      setTimeout(() => {
        if (left !== opening.current) return;
        leaving.current = false;
        after();
      }, leave.duration + SHEET_GONE_AFTER_MS);
    },
    [reducedMotion, thrown, translateY, travel],
  );

  const sheetMotionStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }],
  }));

  /** For `SheetScrim`: full while the sheet is up, gone once it is off screen. */
  const scrimStyle = useAnimatedStyle(() => ({
    opacity: 1 - Math.min(1, Math.max(0, translateY.value / travel.value)),
  }));

  return { translateY, thrown, reducedMotion, slideOut, sheetMotionStyle, scrimStyle, onSheetLayout, onShow };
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
  { translateY, thrown, reducedMotion }: Pick<ReturnType<typeof useSheetMotion>, 'translateY' | 'reducedMotion'> & { thrown?: SharedValue<number> },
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
            if (thrown) thrown.value = event.velocityY;
            runOnJS(onDismiss)();
            return;
          }
          translateY.value = reducedMotion ? 0 : withSpring(0, { ...SHEET_RETURN, velocity: event.velocityY });
        });
    },
    [grabbedAt, onDismiss, reducedMotion, thrown, translateY, verticalOnly],
  );
}
