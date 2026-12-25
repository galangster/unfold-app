import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSequence, withTiming } from 'react-native-reanimated';
import { Glowing, LightMove } from '@/constants/light';
import { Radius } from '@/constants/radius';
import { Stroke } from '@/constants/spacing';
import { Tint } from '@/constants/tint';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { useTheme } from '@/lib/theme';
import { alpha } from '@/components/ui/utils/alpha';
import { LightPool } from './LightPool';
import { useLight } from './useLight';

const TIP = 72;
/** How much of its light the tip keeps between two steps. */
const RESTS = 0.45;

/** How far along a set of steps is, 0 to 1: a line with light at its front, which flares as it moves. */
export function LitProgress({ value }: { value: number }) {
  const { colors } = useTheme();
  const { light, mode } = useLight();
  const { reducedMotion } = useAccessibleAnimation();
  const [width, setWidth] = useState(0);
  const at = useSharedValue(value);
  const glow = useSharedValue(RESTS);

  const drawn = useRef(value);

  useEffect(() => {
    if (drawn.current === value) return;
    drawn.current = value;
    if (reducedMotion) {
      at.value = value;
      return;
    }
    at.value = withTiming(value, LightMove.travel);
    glow.value = withSequence(withTiming(1, LightMove.gather), withDelay(LightMove.travel.duration / 2, withTiming(RESTS, LightMove.ring)));
  }, [at, glow, reducedMotion, value]);

  // Unseen until the line is measured. Its first frame is drawn with these first values, and would be a full line.
  const measured = width > 0 ? 1 : 0;
  const line = useAnimatedStyle(() => ({ opacity: measured, transform: [{ translateX: (at.value - 1) * width }] }));
  const tip = useAnimatedStyle(() => ({ opacity: glow.value * measured, transform: [{ translateX: at.value * width - TIP / 2 }] }));

  return (
    <View pointerEvents="none" style={styles.row} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      {width > 0 ? (
        <Animated.View style={[styles.tip, tip]}>
          <LightPool width={TIP} color={light} strength={Glowing.mark[mode]} />
        </Animated.View>
      ) : null}
      <View style={[styles.track, { backgroundColor: alpha(colors.text, Tint.soft) }]}>
        {width > 0 ? <Animated.View style={[styles.line, { backgroundColor: colors.accent }, line]} /> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { height: Stroke.strong },
  track: { ...StyleSheet.absoluteFill, borderRadius: Radius.full, overflow: 'hidden' },
  line: { width: '100%', height: Stroke.strong, borderRadius: Radius.full },
  tip: { position: 'absolute', left: 0, top: (Stroke.strong - TIP) / 2 },
});
