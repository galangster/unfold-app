import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { alpha } from '@/components/ui/utils/alpha';
import { AmbientMusicEntry } from '@/components/ambient/AmbientMusicEntry';
import { Duration, Ease } from '@/constants/animations';
import { Radius } from '@/constants/radius';
import { Spacing } from '@/constants/spacing';
import { useSideRail } from '@/hooks/useSideRail';
import { isAmbientAudioEnabled } from '@/lib/ambient-audio-feature';
import { useTheme } from '@/lib/theme';

// Pressed controls settle inward on touch down and let go if the finger leaves.
const PRESSED_SCALE = 0.97;
/** A rail control that answers on touch down. Under reduced motion it tints without moving. */
export function RailPressable({ children, style, ...props }: Omit<PressableProps, 'style' | 'children'> & {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  const reducedMotion = useReducedMotion();
  const pressed = useSharedValue(0);
  const scale = useAnimatedStyle(() => ({
    transform: [{ scale: reducedMotion ? 1 : 1 - pressed.value * (1 - PRESSED_SCALE) }],
  }));
  const tint = useAnimatedStyle(() => ({ opacity: pressed.value }));
  const settle = (to: number) => {
    pressed.value = withTiming(to, { duration: Duration.instant, easing: Ease.out });
  };
  return (
    <Pressable {...props} onPressIn={() => settle(1)} onPressOut={() => settle(0)}>
      <Animated.View style={[style, scale]}>
        <Animated.View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, styles.pressTint, { backgroundColor: alpha(colors.text, 0.06) }, tint]}
        />
        {children}
      </Animated.View>
    </Pressable>
  );
}

/** One rounded group of rail buttons. `quiet` drops the card, so only the icons sit beside a reading. */
export function SideRailGroup({ children, quiet = false }: { children: ReactNode; quiet?: boolean }) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        sideRailGroupStyles.group,
        quiet ? sideRailGroupStyles.quiet : { backgroundColor: colors.backgroundElevated, borderColor: colors.border },
      ]}
    >
      {children}
    </View>
  );
}

/** Tools at the top of the rail, under the clock. Renders nothing where there is no rail. */
export function SideRailTools({ children }: { children: ReactNode }) {
  const rail = useSideRail();
  if (!rail) return null;
  return (
    <View
      testID="side-rail-tools"
      pointerEvents="box-none"
      style={[styles.tools, { top: rail.top, right: rail.right, width: rail.width }]}
    >
      {children}
    </View>
  );
}

/** Music and timer in the rail, for screens whose header holds them on other phones. */
export function SideRailAmbient() {
  if (!isAmbientAudioEnabled()) return null;
  return (
    <SideRailTools>
      <SideRailGroup>
        <AmbientMusicEntry placement="rail" />
      </SideRailGroup>
    </SideRailTools>
  );
}

/** One icon button in a rail group. */
export function SideRailButton({ icon, label, hint, testID, onPress }: {
  icon: ReactNode;
  label: string;
  hint?: string;
  testID?: string;
  onPress: () => void;
}) {
  return (
    <RailPressable
      onPress={onPress}
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityShowsLargeContentViewer
      accessibilityLargeContentTitle={label}
      style={styles.button}
    >
      {icon}
    </RailPressable>
  );
}

export const sideRailGroupStyles = StyleSheet.create({
  group: {
    alignSelf: 'stretch',
    borderRadius: Radius['2xl'],
    borderWidth: StyleSheet.hairlineWidth,
    padding: Spacing['0.5'],
  },
  quiet: { backgroundColor: 'transparent', borderColor: 'transparent' },
});

const styles = StyleSheet.create({
  tools: { position: 'absolute', zIndex: 20, gap: Spacing['2'] },
  pressTint: { borderRadius: Radius.xl },
  button: { minHeight: 44, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center' },
});
