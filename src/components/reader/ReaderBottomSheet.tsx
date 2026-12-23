import { ReactNode, useCallback } from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Radius } from '@/constants/radius';
import { Typography } from '@/constants/typography';
import { IconSize, Spacing, PressOpacity } from '@/constants/spacing';
import { useTheme } from '@/lib/theme';
import { AppText as Text } from '@/components/ui/AppText';
import { PressScale } from '@/components/ui/PressScale';
import { XIcon } from '@/components/icons';
import { SheetHandle } from '@/components/ui/SheetHandle';
import { SheetScrim } from '@/components/ui/SheetScrim';
import { useSheetDrag, useSheetMotion } from '@/components/ui/useSheetMotion';
import { adaptiveSheetPlacement, resolveAdaptiveLayout } from '@/lib/adaptive-layout';
import { Fixed } from '@/constants/colors';
import { elevated } from '@/constants/shadows';

export interface ReaderBottomSheetProps {
  visible: boolean;
  title?: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  maxHeightRatio?: number;
  /** `false` leaves the page behind in its own colors, for a sheet that changes how the page looks. */
  dimsPage?: boolean;
  bottomInset?: number;
  testID?: string;
  accessibilityLabel?: string;
}

export function ReaderBottomSheet({
  visible,
  title,
  onClose,
  children,
  footer,
  maxHeightRatio = 0.62,
  dimsPage = true,
  bottomInset = 0,
  testID,
  accessibilityLabel = 'Reader preferences',
}: ReaderBottomSheetProps) {
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const { height: windowHeight, width: windowWidth, fontScale } = useWindowDimensions();
  const sheetPlacement = adaptiveSheetPlacement(
    resolveAdaptiveLayout({
      width: windowWidth,
      height: windowHeight,
      fontScale,
      insetLeft: insets.left,
      insetRight: insets.right,
    }),
  );
  const reducedMotion = useReducedMotion();
  const motion = useSheetMotion({ visible, reducedMotion });
  const { slideOut, sheetMotionStyle } = motion;
  const closeSheet = useCallback(() => slideOut(onClose), [onClose, slideOut]);
  const panGesture = useSheetDrag(motion, closeSheet, { verticalOnly: true });

  if (!visible) return null;

  // Sheet is anchored flush to the screen bottom; the caller's bottomInset is
  // folded into the content padding (with the home-indicator inset) so the last
  // row clears the bottom edge instead of the whole sheet floating above it.
  const contentBottomPadding = insets.bottom + bottomInset + Spacing['5'];
  const maxHeight = Math.min(
    Math.max(0, windowHeight - insets.top),
    Math.max(320, Math.round(windowHeight * maxHeightRatio)),
  );
  const sheetBackground = colors.backgroundElevated;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={closeSheet}
    >
      <GestureHandlerRootView style={styles.root}>
        {/* Tap-to-dismiss backdrop.
            NOTE FOR UI AUTOMATION: this testID cannot be targeted on iOS. The
            surface below sets accessibilityViewIsModal, which by design hides
            every sibling — including this backdrop — from the accessibility
            tree, so neither FlowDeck's --by-id nor Maestro's `id:` can resolve
            it. That is correct modal behaviour, not a defect: VoiceOver users
            dismiss via onAccessibilityEscape (two-finger scrub). Flows should
            dismiss by swiping reader-bottom-sheet-grabber down — swiping the
            surface itself just scrolls the sheet's ScrollView. */}
        {dimsPage ? <SheetScrim motion={motion} /> : null}
        <TouchableOpacity
          testID="reader-bottom-sheet-backdrop"
          style={styles.backdrop}
          activeOpacity={PressOpacity.none}
          onPress={closeSheet}
          accessibilityRole="button"
          accessibilityLabel="Close reader preferences"
        />

        <Animated.View
          testID="reader-bottom-sheet-surface"
          onLayout={motion.onSheetLayout}
          accessibilityLabel={accessibilityLabel}
          accessibilityViewIsModal
          onAccessibilityEscape={closeSheet}
          style={[
            styles.surface, elevated('sheet', isDark),
            sheetMotionStyle,
            {
              maxHeight,
              left: sheetPlacement.left,
              width: sheetPlacement.width,
              bottom: 0,
              backgroundColor: sheetBackground,
              borderColor: colors.border,
              shadowColor: Fixed.black,
            },
          ]}
        >
          <GestureDetector gesture={panGesture}>
            <SheetHandle
              testID="reader-bottom-sheet-grabber"
              style={styles.dragRegion}
              accessibilityRole="button"
              accessibilityLabel="Swipe down to close reader preferences"
            />
          </GestureDetector>

          {title ? (
            <View style={styles.header}>
              <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>{title}</Text>
              <PressScale
                testID="reader-bottom-sheet-close"
                activeOpacity={PressOpacity.default}
                onPress={closeSheet}
                accessibilityRole="button"
                accessibilityLabel="Close"
                style={styles.closeButton}
              >
                <XIcon size={IconSize.lg} color={colors.textMuted} weight="light" />
              </PressScale>
            </View>
          ) : null}

          <ScrollView
            testID={testID}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={[styles.content, { paddingBottom: contentBottomPadding }]}
            bounces
            alwaysBounceVertical
          >
            {children}
          </ScrollView>

          {footer ? <View style={[styles.footer, { borderTopColor: colors.border }]}>{footer}</View> : null}
        </Animated.View>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
  },
  surface: {
    position: 'absolute',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopLeftRadius: Radius['2xl'],
    borderTopRightRadius: Radius['2xl'],
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
    overflow: 'hidden',
  },
  dragRegion: {
    paddingHorizontal: Spacing['6'],
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing['3'],
    paddingHorizontal: Spacing['6'],
    marginBottom: Spacing['2'],
  },
  title: { ...Typography.sheetTitle, flexShrink: 1 },
  // The icon lines up with the edge of the content below it.
  closeButton: {
    width: Spacing[11],
    height: Spacing[11],
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: -Spacing['3'],
  },
  content: {
    paddingHorizontal: Spacing['6'],
    paddingBottom: Spacing['5'],
  },
  footer: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: Spacing['6'],
    paddingVertical: Spacing['4'],
  },
});
