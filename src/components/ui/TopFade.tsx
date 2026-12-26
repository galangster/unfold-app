import { StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import { Spacing } from '@/constants/spacing';
import { useTheme } from '@/lib/theme';
import { alpha } from './utils/alpha';

/** How far down it reaches, and how far the page has to be scrolled for all of it. */
const REACH = Spacing['12'];
const COMES_BY = Spacing['6'];

/**
 * A page that scrolls softens as it goes under the clock, where a drawing
 * would otherwise be cut in a straight line. At rest there is none of it.
 * Goes after the scroll view. `top` is where that begins in the box they share.
 */
export function TopFade({ scrollY, top = 0 }: { scrollY: SharedValue<number>; top?: number }) {
  const { colors } = useTheme();
  const coming = useAnimatedStyle(() => ({ opacity: Math.min(1, Math.max(0, scrollY.value / COMES_BY)) }));
  return (
    <Animated.View pointerEvents="none" testID="top-fade" style={[styles.fade, { top }, coming]}>
      <LinearGradient colors={[colors.background, alpha(colors.background, 0)]} style={StyleSheet.absoluteFill} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fade: { position: 'absolute', left: 0, right: 0, height: REACH },
});
