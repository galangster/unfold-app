/**
 * Unfold Design System — SheetFrame
 * What every bottom sheet is made of, whatever it holds: the modal, the scrim,
 * the tap-away area, keyboard avoidance, the width on wide displays, the surface,
 * and the way out for VoiceOver.
 *
 * `Sheet` adds a handle, a scrolling body and standard padding. A sheet with its
 * own header or its own body height uses this directly, with `useSheetMotion`.
 */

import React from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  StyleSheet,
  TouchableOpacity,
  View,
  type DimensionValue,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated from 'react-native-reanimated';
import { Corner } from '@/constants/radius';
import { elevated } from '@/constants/shadows';
import { PressOpacity } from '@/constants/spacing';
import { useSheetPlacement } from '@/hooks/useSheetPlacement';
import { useIsCovered } from '@/lib/covered';
import { useTheme } from '@/lib/theme';
import { SheetLight } from '@/components/light/SheetLight';
import { SheetScrim } from './SheetScrim';
import type { useSheetMotion } from './useSheetMotion';

interface SheetFrameProps {
  visible: boolean;
  motion: Pick<ReturnType<typeof useSheetMotion>, 'scrimStyle' | 'sheetMotionStyle' | 'onSheetLayout' | 'onShow'>;
  /** Slides the sheet away. Runs for the Android back button and the VoiceOver escape gesture. */
  onDismiss: () => void;
  /** A tap above the sheet. Same as `onDismiss` unless given; null when a stray tap must not close it. */
  onBackdropPress?: (() => void) | null;
  /** The tallest the surface may be: points, or a share of the space the sheet has. */
  maxHeight?: DimensionValue;
  /** `false` leaves the page behind in its own colors, for a sheet that changes how the page looks. */
  dimsPage?: boolean;
  /** Lifts the sheet above the keyboard. */
  avoidKeyboard?: boolean;
  /** Space kept clear above the sheet, such as the status bar. */
  topInset?: number;
  /** Reports the height the sheet has, which shrinks while the keyboard is open. */
  onSpaceLayout?: (event: LayoutChangeEvent) => void;
  accessibilityLabel?: string;
  testID?: string;
  backdropTestID?: string;
  /** Padding, a fixed height or a different background. Not the edges, width or shadow. */
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}

export function SheetFrame({
  visible,
  motion,
  onDismiss,
  onBackdropPress = onDismiss,
  maxHeight = '90%',
  dimsPage = true,
  avoidKeyboard = false,
  topInset = 0,
  onSpaceLayout,
  accessibilityLabel,
  testID,
  backdropTestID,
  style,
  children,
}: SheetFrameProps) {
  const { colors, isDark } = useTheme();
  const placement = useSheetPlacement();
  const covered = useIsCovered();

  return (
    <Modal visible={visible && !covered} transparent animationType="none" statusBarTranslucent onShow={motion.onShow} onRequestClose={onDismiss}>
      <GestureHandlerRootView style={styles.fill}>
        {dimsPage ? <SheetScrim motion={motion} /> : null}
        <KeyboardAvoidingView
          enabled={avoidKeyboard}
          style={styles.fill}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={[styles.space, { marginTop: topInset }]} onLayout={onSpaceLayout}>
            {/* VoiceOver skips this: the surface is modal, and has its own way out. */}
            <TouchableOpacity
              testID={backdropTestID}
              accessible={false}
              activeOpacity={PressOpacity.none}
              onPress={onBackdropPress ?? undefined}
              style={StyleSheet.absoluteFill}
            />
            <Animated.View
              testID={testID}
              accessibilityLabel={accessibilityLabel}
              accessibilityViewIsModal
              onAccessibilityEscape={onDismiss}
              onLayout={motion.onSheetLayout}
              style={[
                styles.surface,
                elevated('sheet', isDark),
                {
                  left: placement.left,
                  width: placement.width,
                  maxHeight,
                  backgroundColor: colors.backgroundElevated,
                },
                // Without the dark layer, a line marks where the sheet begins.
                !dimsPage && { borderWidth: StyleSheet.hairlineWidth, borderBottomWidth: 0, borderColor: colors.border },
                style,
                motion.sheetMotionStyle,
              ]}
            >
              {dimsPage ? <SheetLight width={placement.width} /> : null}
              {children}
            </Animated.View>
          </View>
        </KeyboardAvoidingView>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  space: { flex: 1, justifyContent: 'flex-end' },
  surface: {
    flexShrink: 1,
    borderTopLeftRadius: Corner.sheet,
    borderTopRightRadius: Corner.sheet,
  },
});
