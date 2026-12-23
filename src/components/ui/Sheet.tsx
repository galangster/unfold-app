/**
 * Unfold Design System — Sheet
 * Bottom sheet wrapper with consistent styling, animation, and gestures.
 * Handles backdrop, handle bar, slide animation, swipe-to-dismiss,
 * keyboard avoidance, and safe area insets.
 *
 * ANIMATION STORYBOARD
 *
 *    0ms   Modal mounts, sheet at translateY = OFFSCREEN (500)
 *   16ms   Sheet slides up (340ms, ease-out cubic)
 *  340ms   Sheet settled at rest position
 *
 *  DISMISS (swipe > 80px or tap backdrop):
 *    0ms   Sheet slides down (150ms)
 *  150ms   onClose() fires, Modal unmounts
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
import Animated, { useSharedValue, useAnimatedStyle, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ADAPTIVE_SHEET_MEASURE, adaptiveSafeGutterStyle } from '@/lib/adaptive-layout';
import * as Haptics from 'expo-haptics';
import { useTheme } from '@/lib/theme';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { Shadow } from '@/constants/shadows';
import { Spacing, PressOpacity } from '@/constants/spacing';
import { Radius } from '@/constants/radius';
import { SheetHandle } from './SheetHandle';
import { SHEET_DISMISS_MS, SHEET_SLIDE_IN, useSheetDrag, useSheetMotion } from './useSheetMotion';
import { Fixed } from '@/constants/colors';

// ---------------------------------------------------------------------------
// Animation config
// ---------------------------------------------------------------------------

const SCRIM_OPACITY = 0.4;

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface SheetProps {
  visible: boolean;
  onClose: () => void;
  children: React.ReactNode;
  /** Content horizontal padding. Default: 28 */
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
  contentPadding = 28,
  bottomPadding = 200,
  footer,
}: SheetProps) {
  const { colors } = useTheme();
  const { reducedMotion } = useAccessibleAnimation();
  const insets = useSafeAreaInsets();
  const sheetMotion = useSheetMotion({ visible, reducedMotion });
  const { slideOut, sheetMotionStyle } = sheetMotion;
  const backdropOpacity = useSharedValue(0);
  const dismissing = useRef(false);

  // Fade the scrim in with the surface. Reduced motion snaps both.
  useEffect(() => {
    if (visible) {
      dismissing.current = false;
      if (reducedMotion) {
        backdropOpacity.value = SCRIM_OPACITY;
        return;
      }
      backdropOpacity.value = 0;
      backdropOpacity.value = withTiming(SCRIM_OPACITY, SHEET_SLIDE_IN);
    }
  }, [visible, backdropOpacity, reducedMotion]);

  const dismissSheet = useCallback(() => {
    if (dismissing.current) return;
    dismissing.current = true;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    backdropOpacity.value = reducedMotion ? 0 : withTiming(0, { duration: SHEET_DISMISS_MS });
    slideOut(onClose);
  }, [onClose, slideOut, backdropOpacity, reducedMotion]);

  const panGesture = useSheetDrag(sheetMotion, dismissSheet);

  const backdropAnimatedStyle = useAnimatedStyle(() => ({
    opacity: backdropOpacity.value,
  }));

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
          <Animated.View style={[styles.dismissArea, styles.scrim, backdropAnimatedStyle]}>
            <TouchableOpacity
              style={styles.dismissArea}
              activeOpacity={PressOpacity.none}
              onPress={dismissSheet}
              accessible={false}
            />
          </Animated.View>

          {/* Sheet surface */}
          <View
            pointerEvents="box-none"
            style={[adaptiveSafeGutterStyle(insets.left, insets.right), styles.sheetGutter]}
          >
          <Animated.View
            style={[
              styles.sheet,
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
              {children}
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
  scrim: {
    // Behind the sheet as well as above it, so a sheet narrower than the window leaves nothing undimmed beside it.
    ...StyleSheet.absoluteFill,
    backgroundColor: Fixed.black,
  },
  sheetGutter: {
    width: '100%',
    maxHeight: '90%',
  },
  sheet: {
    borderTopLeftRadius: Radius['2xl'],
    borderTopRightRadius: Radius['2xl'],
    ...Shadow.sheet,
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
