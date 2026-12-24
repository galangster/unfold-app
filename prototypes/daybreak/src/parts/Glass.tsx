import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import type { ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { RADIUS, TOUCH } from '../space';
import { GLOW, type Theme } from '../theme';

const real = Platform.OS === 'ios' && isLiquidGlassAvailable();

/** A round tool, 56 across. Apple's own glass where the phone has it, and it answers a finger by itself. */
export function Glass({ label, onPress, theme, small, children }: { small?: boolean; label: string; onPress: () => void; theme: Theme; children: ReactNode }) {
  const tap = <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={6} style={styles.tap}>{children}</Pressable>;
  if (real) return <GlassView isInteractive glassEffectStyle="regular" colorScheme={theme.dark ? 'dark' : 'light'} style={[styles.round, small && styles.small]}>{tap}</GlassView>;
  return <View style={[styles.round, small && styles.small, { backgroundColor: theme.glass, borderWidth: StyleSheet.hairlineWidth, borderColor: theme.line, boxShadow: GLOW.tool }]}>{tap}</View>;
}

const styles = StyleSheet.create({ round: { width: TOUCH.tool, height: TOUCH.tool, borderRadius: RADIUS.full }, small: { width: TOUCH.least, height: TOUCH.least }, tap: { flex: 1, alignItems: 'center', justifyContent: 'center' } });
