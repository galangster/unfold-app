import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { OUT, PRESS } from '../motion';
import { F, type Theme } from '../theme';

type Props = { label: string; hint?: string; name?: string; onPress: () => void; theme: Theme; gold?: boolean; style?: StyleProp<ViewStyle>; children?: ReactNode; disabled?: boolean };

export function Button({ label, name, hint, onPress, theme, gold, style, disabled }: Props) {
  const down = useSharedValue(0);
  const s = useAnimatedStyle(() => ({ transform: [{ scale: 1 - (1 - PRESS.scale) * down.value }] }));
  return (
    <Animated.View style={[s, style]}>
      <Pressable accessibilityRole="button" accessibilityLabel={name ?? label} accessibilityHint={hint} disabled={disabled} onPress={onPress} hitSlop={4}
        onPressIn={() => { down.value = withTiming(1, { duration: PRESS.in, easing: OUT }); }}
        onPressOut={() => { down.value = withTiming(0, { duration: PRESS.out, easing: OUT }); }}
        style={gold ? [styles.gold, { backgroundColor: theme.gold[1], boxShadow: theme.goldEdge }] : styles.quiet}>
        {gold ? <LinearGradient pointerEvents="none" colors={theme.gold} style={styles.shine} /> : null}
        <Text maxFontSizeMultiplier={1.5} style={gold ? [styles.goldText, { color: theme.onFill }] : [styles.quietText, { color: theme.ink }]}>{label}</Text>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  gold: { minHeight: 54, minWidth: 200, borderRadius: 999, paddingHorizontal: 28, alignItems: 'center', justifyContent: 'center' },
  shine: { position: 'absolute', left: 0, right: 0, top: 1, bottom: 0, borderRadius: 999 },
  goldText: { fontFamily: F.uiBold, fontSize: 17 },
  quiet: { minHeight: 44, minWidth: 44, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
  quietText: { fontFamily: F.uiMedium, fontSize: 17 },
});
