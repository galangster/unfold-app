import { Arrive, Leave } from '@/lib/arrive';
import { StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { TimeLeft } from '@/components/light/TimeLeft';
import { PressFade } from '@/components/ui/PressFade';
import { useAutoHide } from '@/hooks/useAutoHide';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { useTheme } from '@/lib/theme';
import { Corner } from '@/constants/radius';
import { Spacing, Stroke, Layer, Reach } from '@/constants/spacing';
import { Fixed } from '@/constants/colors';
import { elevated } from '@/constants/shadows';
import { Type } from '@/constants/typography';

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

  // Deleting again while the toast is up changes its words: the time to undo starts over.
  useAutoHide(visible, duration, onDismiss, message);

  if (!visible) return null;

  return (
    <Animated.View
      entering={reducedMotion ? undefined : Arrive.notice()}
      exiting={reducedMotion ? undefined : Leave.notice()}
      style={[
        styles.container,
        inline ? styles.inline : styles.floating,
        {
          backgroundColor: isDark ? Fixed.toolbarDark : colors.backgroundElevated,
          borderWidth: Stroke.hair,
          borderColor: colors.border,
          ...elevated('lg', isDark),
        },
      ]}
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
    >
      <Text style={[styles.message, { color: isDark ? Fixed.white : colors.text }]} numberOfLines={1}>
        {message}
      </Text>
      <PressFade
        onPress={onUndo}
        hitSlop={Reach.close}
        accessibilityRole="button"
        accessibilityLabel="Undo"
      >
        <Text style={[styles.undoText, { color: colors.accent }]}>Undo</Text>
      </PressFade>
      <View pointerEvents="none" style={styles.foot}>
        <TimeLeft key={message} duration={duration} color={colors.accent} />
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: Corner.toastSmall,
    paddingVertical: Spacing['3.5'],
    paddingHorizontal: Spacing[5],
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  // The line follows the toast's own corners; the toast keeps its shadow.
  foot: {
    ...StyleSheet.absoluteFill,
    borderRadius: Corner.toastSmall,
    overflow: 'hidden',
  },
  floating: {
    position: 'absolute',
    bottom: 100,
    left: 24,
    right: 24,
    zIndex: Layer.toast,
  },
  inline: {
    marginHorizontal: Spacing['4'],
    marginVertical: Spacing['3'],
  },
  message: {
    ...Type.line.text.sm,
    flex: 1,
    marginRight: Spacing['4'],
  },
  undoText: {
    ...Type.line.medium.sm,
  },
});
