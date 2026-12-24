import { useEffect, useState } from 'react';
import { StyleSheet, View, type StyleProp, type TextStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { AppText as Text } from '@/components/ui/AppText';
import { LightMove } from '@/constants/light';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';

/** How far the numbers travel, as a share of their height. */
const TRAVEL = 0.6;

/**
 * A count that climbs into place when it changes: the old number leaves upward
 * as the new one follows it in. The first number shown is simply there.
 */
export function RollingNumber({ value, style, maxFontSizeMultiplier }: {
  value: number;
  style?: StyleProp<TextStyle>;
  maxFontSizeMultiplier?: number;
}) {
  const { reducedMotion } = useAccessibleAnimation();
  const [shown, setShown] = useState<{ now: number; before: number | null }>({ now: value, before: null });
  if (shown.now !== value) setShown({ now: value, before: shown.now });
  const { before } = shown;
  const at = useSharedValue(1);
  const height = useSharedValue(0);

  useEffect(() => {
    if (before === null || reducedMotion) return;
    at.value = 0;
    at.value = withTiming(1, LightMove.kindle);
  }, [at, before, reducedMotion, value]);

  const coming = useAnimatedStyle(() => ({
    opacity: at.value,
    transform: [{ translateY: (1 - at.value) * height.value * TRAVEL }],
  }));
  const going = useAnimatedStyle(() => ({
    opacity: 1 - at.value,
    transform: [{ translateY: -at.value * height.value * TRAVEL }],
  }));

  return (
    <View onLayout={(event) => { height.value = event.nativeEvent.layout.height; }}>
      <Animated.View style={coming}>
        <Text style={style} maxFontSizeMultiplier={maxFontSizeMultiplier}>{value}</Text>
      </Animated.View>
      {before === null || reducedMotion ? null : (
        <Animated.View
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[StyleSheet.absoluteFill, styles.old, going]}
        >
          <Text style={style} maxFontSizeMultiplier={maxFontSizeMultiplier}>{before}</Text>
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({ old: { alignItems: 'flex-end' } });
