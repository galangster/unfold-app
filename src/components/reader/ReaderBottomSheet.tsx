import { ReactNode, useCallback } from 'react';
import {
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Typography } from '@/constants/typography';
import { IconSize, Spacing, PressOpacity, IconWeight, Size, Stroke, Page } from '@/constants/spacing';
import { useTheme } from '@/lib/theme';
import { AppText as Text } from '@/components/ui/AppText';
import { PressScale } from '@/components/ui/PressScale';
import { XIcon } from '@/components/icons';
import { SheetHandle } from '@/components/ui/SheetHandle';
import { SheetFrame } from '@/components/ui/SheetFrame';
import { useSheetDrag, useSheetMotion } from '@/components/ui/useSheetMotion';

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
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const reducedMotion = useReducedMotion();
  const motion = useSheetMotion({ visible, reducedMotion });
  const { slideOut } = motion;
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

  return (
    // UI automation can't target the backdrop on iOS: the surface is modal for
    // VoiceOver, which hides everything behind it. Flows dismiss by swiping
    // reader-bottom-sheet-grabber down; swiping the surface only scrolls it.
    <SheetFrame
      visible={visible}
      motion={motion}
      onDismiss={closeSheet}
      maxHeight={maxHeight}
      dimsPage={dimsPage}
      accessibilityLabel={accessibilityLabel}
      testID="reader-bottom-sheet-surface"
      backdropTestID="reader-bottom-sheet-backdrop"
      style={styles.surface}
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
            <XIcon size={IconSize.lg} color={colors.textMuted} weight={IconWeight.base} />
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
    </SheetFrame>
  );
}

const styles = StyleSheet.create({
  surface: {
    overflow: 'hidden',
  },
  dragRegion: {
    paddingHorizontal: Page.gutter,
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
    width: Size.touch,
    height: Size.touch,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: -Spacing['3'],
  },
  content: {
    paddingHorizontal: Page.gutter,
    paddingBottom: Spacing['5'],
  },
  footer: {
    borderTopWidth: Stroke.hair,
    paddingHorizontal: Page.gutter,
    paddingVertical: Spacing['4'],
  },
});
