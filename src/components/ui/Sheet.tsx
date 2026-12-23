/**
 * Unfold Design System — Sheet
 * Bottom sheet wrapper with consistent styling, animation, and gestures.
 * Handles backdrop, handle bar, slide animation, swipe-to-dismiss,
 * keyboard avoidance, and safe area insets.
 *
 * Motion comes from `useSheetMotion`. A sheet closes by sliding away and then
 * calling `onClose`. Content with its own Close or Cancel button takes `dismiss`
 * from the function form of `children`, so that button closes the same way.
 */

import React, { useEffect, useRef, useCallback } from 'react';
import {
  View,
  TouchableOpacity,
  Modal,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
} from 'react-native';
import { GestureHandlerRootView, GestureDetector } from 'react-native-gesture-handler';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ADAPTIVE_SHEET_MEASURE, adaptiveSafeGutterStyle } from '@/lib/adaptive-layout';
import * as Haptics from 'expo-haptics';
import { useTheme } from '@/lib/theme';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { elevated } from '@/constants/shadows';
import { Spacing, PressOpacity } from '@/constants/spacing';
import { Radius } from '@/constants/radius';
import { SheetHandle } from './SheetHandle';
import { SheetScrim } from './SheetScrim';
import { useSheetDrag, useSheetMotion } from './useSheetMotion';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface SheetProps {
  visible: boolean;
  onClose: () => void;
  children: React.ReactNode | ((dismiss: () => void) => React.ReactNode);
  /** Content horizontal padding. Default: 24, the page margin */
  contentPadding?: number;
  /** Extra bottom padding beyond safe area. Default: 200 (for keyboard clearance) */
  bottomPadding?: number;
  /** Stays below the scrolling content, for an action that must always be in reach. */
  footer?: React.ReactNode;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function Sheet({
  visible,
  onClose,
  children,
  contentPadding = Spacing['6'],
  bottomPadding = 200,
  footer,
}: SheetProps) {
  const { colors, isDark } = useTheme();
  const { reducedMotion } = useAccessibleAnimation();
  const insets = useSafeAreaInsets();
  const sheetMotion = useSheetMotion({ visible, reducedMotion });
  const { slideOut, sheetMotionStyle } = sheetMotion;
  const dismissing = useRef(false);

  useEffect(() => {
    if (visible) dismissing.current = false;
  }, [visible]);

  const dismissSheet = useCallback(() => {
    if (dismissing.current) return;
    dismissing.current = true;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    slideOut(onClose);
  }, [onClose, slideOut]);

  const panGesture = useSheetDrag(sheetMotion, dismissSheet);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={dismissSheet}
    >
      <GestureHandlerRootView style={styles.modalContainer}>
        <KeyboardAvoidingView
          style={styles.modalContainer}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          {/* Backdrop — tap to dismiss */}
          <SheetScrim motion={sheetMotion} />
          <TouchableOpacity
            style={styles.dismissArea}
            activeOpacity={PressOpacity.none}
            onPress={dismissSheet}
            accessible={false}
          />

          {/* Sheet surface */}
          <View
            pointerEvents="box-none"
            style={[adaptiveSafeGutterStyle(insets.left, insets.right), styles.sheetGutter]}
          >
          <Animated.View
            onLayout={sheetMotion.onSheetLayout}
            style={[
              styles.sheet, elevated('sheet', isDark),
              sheetMotionStyle,
              {
                width: '100%',
                maxWidth: ADAPTIVE_SHEET_MEASURE,
                alignSelf: 'center',
                backgroundColor: colors.backgroundElevated,
                paddingBottom: insets.bottom + bottomPadding,
                flexShrink: 1,
                maxHeight: '100%',
              },
            ]}
            accessibilityViewIsModal
            onAccessibilityEscape={dismissSheet}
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
              {typeof children === 'function' ? children(dismissSheet) : children}
            </ScrollView>
            {footer ? (
              <View style={[styles.footer, { borderTopColor: colors.border, paddingHorizontal: contentPadding }]}>
                {footer}
              </View>
            ) : null}
          </Animated.View>
          </View>
        </KeyboardAvoidingView>
      </GestureHandlerRootView>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------

const styles = StyleSheet.create({
  modalContainer: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  dismissArea: {
    flex: 1,
  },
  sheetGutter: {
    width: '100%',
    maxHeight: '90%',
  },
  sheet: {
    borderTopLeftRadius: Radius['2xl'],
    borderTopRightRadius: Radius['2xl'],
  },
  content: {
    paddingTop: Spacing['2'],
  },
  footer: {
    marginTop: Spacing['4'],
    paddingTop: Spacing['4'],
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
