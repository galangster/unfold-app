import { TouchableOpacity, StyleSheet } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { useAutoHide } from '@/hooks/useAutoHide';
import Animated, { SlideInDown, SlideOutDown, useReducedMotion } from 'react-native-reanimated';
import { Duration, Ease } from '@/constants/animations';
import { FontFamily, FontSize } from '@/constants/fonts';
import { useTheme } from '@/lib/theme';
import { Radius } from '@/constants/radius';
import { Spacing, PressOpacity } from '@/constants/spacing';
import { Fixed } from '@/constants/colors';
import { Shadow } from '@/constants/shadows';

interface UndoToastProps {
  visible: boolean;
  message: string;
  onUndo: () => void;
  onDismiss: () => void;
  duration?: number;
  /** Takes its own place in the layout instead of floating over what is there. */
  inline?: boolean;
}

export function UndoToast({
  visible,
  message,
  onUndo,
  onDismiss,
  duration = 3000,
  inline = false,
}: UndoToastProps) {
  const { colors, isDark } = useTheme();
  const reducedMotion = useReducedMotion();

  useAutoHide(visible, duration, onDismiss);

  if (!visible) return null;

  return (
    <Animated.View
      entering={reducedMotion ? undefined : SlideInDown.duration(Duration.slow).easing(Ease.out)}
      exiting={reducedMotion ? undefined : SlideOutDown.duration(Duration.fast).easing(Ease.out)}
      style={[
        styles.container,
        inline ? styles.inline : styles.floating,
        {
          backgroundColor: isDark ? Fixed.toolbarDark : colors.backgroundElevated,
          borderWidth: isDark ? 0 : StyleSheet.hairlineWidth,
          borderColor: isDark ? 'transparent' : colors.border,
          shadowColor: Fixed.black,
        },
      ]}
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
    >
      <Text style={[styles.message, { color: isDark ? Fixed.white : colors.text }]} numberOfLines={1}>
        {message}
      </Text>
      <TouchableOpacity
        onPress={onUndo}
        activeOpacity={PressOpacity.default}
        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        accessibilityRole="button"
        accessibilityLabel="Undo"
      >
        <Text style={[styles.undoText, { color: colors.accent }]}>Undo</Text>
      </TouchableOpacity>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: Radius.card,
    paddingVertical: Spacing['3.5'],
    paddingHorizontal: Spacing[5],
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  floating: {
    position: 'absolute',
    bottom: 100,
    left: 24,
    right: 24,
    ...Shadow.lg,
    zIndex: 200,
  },
  inline: {
    marginHorizontal: Spacing['4'],
    marginVertical: Spacing['3'],
  },
  message: {
    fontFamily: FontFamily.ui,
    fontSize: FontSize.sm,
    flex: 1,
    marginRight: Spacing['4'],
  },
  undoText: {
    fontFamily: FontFamily.uiMedium,
    fontSize: FontSize.sm,
  },
});
