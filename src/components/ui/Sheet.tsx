/**
 * Unfold Design System — Sheet
 * Bottom sheet wrapper with consistent styling, animation, and gestures.
 * Handles backdrop, handle bar, slide animation, swipe-to-dismiss,
 * keyboard avoidance, and safe area insets.
 *
 * Motion comes from `useSheetMotion`. A sheet closes by sliding away and then
 * calling `onClose`. Content with its own Close or Cancel button takes `dismiss`
 * from the function form of `children` or `footer`, so that button closes the same way.
 */

import React, { useEffect, useRef, useCallback } from 'react';
import {
  View,
  ScrollView,
  StyleSheet,
} from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/lib/theme';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { Spacing, Stroke, Page } from '@/constants/spacing';
import { SheetHandle } from './SheetHandle';
import { SheetFrame } from './SheetFrame';
import { useSheetDrag, useSheetMotion } from './useSheetMotion';
import { Touch } from '@/lib/haptics';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface SheetProps {
  visible: boolean;
  onClose: () => void;
  /** `dismiss` closes the sheet and is not felt: whatever is pressed plays its own touch. */
  children: React.ReactNode | ((dismiss: () => void) => React.ReactNode);
  /** Content horizontal padding. Default: 24, the page margin */
  contentPadding?: number;
  /** Extra bottom padding beyond safe area. Default: 200 (for keyboard clearance) */
  bottomPadding?: number;
  /** Stays below the scrolling content, for an action that must always be in reach. */
  footer?: React.ReactNode | ((dismiss: () => void) => React.ReactNode);
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function Sheet({
  visible,
  onClose,
  children,
  contentPadding = Page.gutter,
  bottomPadding = 200,
  footer,
}: SheetProps) {
  const { colors } = useTheme();
  const { reducedMotion } = useAccessibleAnimation();
  const insets = useSafeAreaInsets();
  const sheetMotion = useSheetMotion({ visible, reducedMotion });
  const { slideOut } = sheetMotion;
  const dismissing = useRef(false);

  useEffect(() => {
    if (visible) dismissing.current = false;
  }, [visible]);

  /** What is in the sheet closes it with this. Its own button has answered the finger already. */
  const leave = useCallback(() => {
    if (dismissing.current) return;
    dismissing.current = true;
    slideOut(onClose);
  }, [onClose, slideOut]);
  /** Dragged away, or closed from outside. */
  const dismissSheet = useCallback(() => {
    if (!dismissing.current) Touch.tap();
    leave();
  }, [leave]);

  const panGesture = useSheetDrag(sheetMotion, dismissSheet);

  return (
    <SheetFrame
      visible={visible}
      motion={sheetMotion}
      onDismiss={dismissSheet}
      avoidKeyboard
      style={{ paddingBottom: insets.bottom + bottomPadding }}
    >
      <GestureDetector gesture={panGesture}>
        <SheetHandle />
      </GestureDetector>

      {/* Content — scrolls when large text exceeds the sheet */}
      <ScrollView
        keyboardShouldPersistTaps="handled"
        style={{ flexShrink: 1 }}
        contentContainerStyle={[styles.content, { paddingHorizontal: contentPadding }]}
      >
        {typeof children === 'function' ? children(leave) : children}
      </ScrollView>
      {footer ? (
        <View style={[styles.footer, { borderTopColor: colors.border, paddingHorizontal: contentPadding }]}>
          {typeof footer === 'function' ? footer(leave) : footer}
        </View>
      ) : null}
    </SheetFrame>
  );
}

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------

const styles = StyleSheet.create({
  content: {
    paddingTop: Spacing['2'],
  },
  footer: {
    marginTop: Spacing['4'],
    paddingTop: Spacing['4'],
    borderTopWidth: Stroke.hair,
  },
});
