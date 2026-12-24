import { LinearGradient } from 'expo-linear-gradient';
import { PixelRatio, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { useEffect } from 'react';
import Animated, { useAnimatedStyle, useDerivedValue, useSharedValue, withDelay, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { feel } from '../feel';
import { OUT, PRESS } from '../motion';
import type { SkyHandle } from '../sky/Sky';
import { RADIUS, SPACE, TOUCH } from '../space';
import { GLOW, SPARK, type Theme } from '../theme';
import { face, SIZE } from '../type';

const DOTS = PixelRatio.get();

type Props = { label: string; name?: string; onPress: () => void; theme: Theme; gold?: boolean; style?: StyleProp<ViewStyle>; still?: boolean; pill?: boolean; narrow?: boolean; onHold?: (down: boolean) => void; /** Gold catches the sun: the sky, and the button's middle across the screen. */ sky?: SkyHandle; mid?: number; /** Whether it has come into view. */ here?: boolean };

/** Presses on a spring, so a quick second touch carries on from where the first left it. On gold, light gathers where the finger is and leaves as a ring, and a glint keeps to the side the sun is on. */
export function Button({ label, name, onPress, theme, gold, style, still, pill, narrow, onHold, sky, mid = 0, here = true }: Props) {
  const down = useSharedValue(0);
  const glow = useSharedValue(0);
  const at = useSharedValue({ x: 100, y: 27 });
  const s = useAnimatedStyle(() => ({ transform: [{ scale: still ? 1 : 1 - (1 - PRESS.scale) * down.value }] }));
  const touch = useAnimatedStyle(() => ({ opacity: glow.value, transform: [{ translateX: at.value.x - 1 }, { translateY: at.value.y - 1 }] }));
  const ring = useSharedValue(1);
  const breath = useSharedValue(0);
  // Gold draws one breath when it comes, and then is still.
  useEffect(() => { if (gold && here && !still) breath.value = withDelay(PRESS.breath, withSequence(withTiming(1, { duration: PRESS.breath }), withTiming(0, { duration: PRESS.breath * 1.6 }))); }, [breath, gold, here, still]);
  const leaving = useAnimatedStyle(() => ({ opacity: (1 - ring.value) * 0.9, transform: [{ scaleX: 1 + 0.16 * ring.value }, { scaleY: 1 + 0.5 * ring.value }] }));
  const warm = useAnimatedStyle(() => ({ opacity: Math.max(breath.value * 0.8, glow.value) }));
  // To the nearest dot, so a sun that has all but stopped moves nothing.
  const drawn = gold ? sky?.drawn : undefined;
  const slide = useDerivedValue(() => (drawn ? Math.round(Math.max(-76, Math.min(76, (drawn.value.x - mid) * 0.5)) * DOTS) / DOTS : 0), [drawn, mid]);
  const glint = useAnimatedStyle(() => ({ transform: [{ translateX: slide.value }] }));
  return (
    <Animated.View style={[s, style]}>
      {gold ? <><Animated.View pointerEvents="none" style={[styles.halo, { boxShadow: GLOW.button(theme) }, warm]} /><Animated.View pointerEvents="none" style={[styles.halo, styles.ring, { borderColor: theme.lamp[0] }, leaving]} /></> : null}
      <Pressable accessibilityRole="button" accessibilityLabel={name ?? label} onPress={onPress} hitSlop={4}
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
          if (gold && !still) { ring.value = 0; ring.value = withTiming(1, { duration: PRESS.ring, easing: OUT }); }
          onHold?.(false);
        }}
        style={gold ? [styles.gold, { backgroundColor: theme.gold[1], boxShadow: theme.goldFall }, narrow && { minWidth: 176 }] : [styles.quiet, pill && [styles.pill, { borderColor: theme.ring }]]}>
        {gold ? (
          <View pointerEvents="none" style={styles.face}>
            <LinearGradient colors={theme.gold} style={styles.shine} />
            <Animated.View style={[styles.glint, glint]} />
            <Animated.View style={[styles.touch, touch]} />
            <View style={[styles.halo, { boxShadow: theme.goldEdge }]} />
          </View>
        ) : null}
        <Text pointerEvents="none" maxFontSizeMultiplier={1.5} style={gold ? [styles.goldText, { color: theme.onFill }] : [styles.quietText, { color: theme.ink }]}>{label}</Text>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  gold: { minHeight: TOUCH.button, minWidth: 200, borderRadius: RADIUS.full, paddingHorizontal: SPACE[7], alignItems: 'center', justifyContent: 'center' },
  face: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, borderRadius: RADIUS.full, overflow: 'hidden' },
  shine: { flex: 1 },
  halo: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, borderRadius: RADIUS.full },
  ring: { borderWidth: 2 },
  glint: { position: 'absolute', alignSelf: 'center', top: -SPACE[3], width: 120, height: 18, borderRadius: RADIUS.full, backgroundColor: SPARK.glint, boxShadow: GLOW.glint },
  touch: { position: 'absolute', left: 0, top: 0, width: 2, height: 2, borderRadius: RADIUS.full, backgroundColor: SPARK.touch, boxShadow: GLOW.touch },
  goldText: face('uiBold', SIZE.ui.button),
  quiet: { minHeight: TOUCH.least, minWidth: TOUCH.least, paddingHorizontal: SPACE[4], alignItems: 'center', justifyContent: 'center' },
  pill: { borderWidth: 1, borderRadius: RADIUS.full, paddingHorizontal: SPACE[6] },
  quietText: face('uiMedium', SIZE.ui.button),
});
