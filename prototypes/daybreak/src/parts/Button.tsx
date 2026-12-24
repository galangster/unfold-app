import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { feel } from '../feel';
import { OUT, PRESS } from '../motion';
import type { Theme } from '../theme';
import { face } from '../type';

type Props = { label: string; hint?: string; name?: string; onPress: () => void; theme: Theme; gold?: boolean; style?: StyleProp<ViewStyle>; disabled?: boolean; still?: boolean; pill?: boolean; narrow?: boolean; onHold?: (down: boolean) => void };

/** Presses on a spring, so a quick second touch carries on from where the first left it. On gold, light gathers where the finger is. */
export function Button({ label, name, hint, onPress, theme, gold, style, disabled, still, pill, narrow, onHold }: Props) {
  const down = useSharedValue(0);
  const glow = useSharedValue(0);
  const at = useSharedValue({ x: 100, y: 27 });
  const s = useAnimatedStyle(() => ({ transform: [{ scale: still ? 1 : 1 - (1 - PRESS.scale) * down.value }] }));
  const touch = useAnimatedStyle(() => ({ opacity: glow.value, transform: [{ translateX: at.value.x - 1 }, { translateY: at.value.y - 1 }] }));
  return (
    <Animated.View style={[s, style]}>
      <Pressable accessibilityRole="button" accessibilityLabel={name ?? label} accessibilityHint={hint} disabled={disabled} onPress={onPress} hitSlop={4}
        onPressIn={(e) => {
          at.value = { x: e.nativeEvent.locationX ?? 100, y: e.nativeEvent.locationY ?? 27 };
          down.value = withSpring(1, PRESS.spring);
          glow.value = withTiming(1, { duration: PRESS.in, easing: OUT });
          if (gold) feel.press();
          onHold?.(true);
        }}
        onPressOut={() => {
          down.value = withSpring(0, PRESS.spring);
          glow.value = withTiming(0, { duration: PRESS.out });
          onHold?.(false);
        }}
        style={gold ? [styles.gold, { backgroundColor: theme.gold[1], boxShadow: theme.goldEdge }, narrow && { minWidth: 176 }] : [styles.quiet, pill && [styles.pill, { borderColor: theme.ring }]]}>
        {gold ? (
          <View pointerEvents="none" style={styles.face}>
            <LinearGradient colors={theme.gold} style={styles.shine} />
            <Animated.View style={[styles.touch, touch]} />
          </View>
        ) : null}
        <Text pointerEvents="none" maxFontSizeMultiplier={1.5} style={gold ? [styles.goldText, { color: theme.onFill }] : [styles.quietText, { color: theme.ink }]}>{label}</Text>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  gold: { minHeight: 54, minWidth: 200, borderRadius: 999, paddingHorizontal: 28, alignItems: 'center', justifyContent: 'center' },
  face: { position: 'absolute', left: 0, right: 0, top: 1, bottom: 0, borderRadius: 999, overflow: 'hidden' },
  shine: { flex: 1 },
  touch: { position: 'absolute', left: 0, top: 0, width: 2, height: 2, borderRadius: 1, backgroundColor: 'rgba(255,252,238,.5)', boxShadow: '0 0 34px 26px rgba(255,250,230,.6)' },
  goldText: face('uiBold', 17),
  quiet: { minHeight: 44, minWidth: 44, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
  pill: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 22 },
  quietText: face('uiMedium', 17),
});
