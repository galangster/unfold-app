/**
 * Unfold Design System — SheetScrim
 * The dark layer between a bottom sheet and the page behind it. It follows the
 * sheet: it darkens as the sheet rises and clears as the sheet is dragged away.
 */

import React from 'react';
import { StyleSheet } from 'react-native';
import Animated from 'react-native-reanimated';
import { Fixed } from '@/constants/colors';
import type { useSheetMotion } from './useSheetMotion';

export function SheetScrim({ motion }: { motion: Pick<ReturnType<typeof useSheetMotion>, 'scrimStyle'> }) {
  return <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.scrim, motion.scrimStyle]} />;
}

const styles = StyleSheet.create({
  scrim: {
    backgroundColor: Fixed.scrim,
  },
});
