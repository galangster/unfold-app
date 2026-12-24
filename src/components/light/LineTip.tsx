import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { cancelAnimation, useAnimatedStyle, useSharedValue, withSequence, withTiming, type SharedValue } from 'react-native-reanimated';
import { Glowing, LightMove } from '@/constants/light';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { LightPool } from './LightPool';
import { useLight } from './useLight';

const TIP = 44;

/** The light at the front of a line as it moves on. `at` is the line's own fill, 0 to 1. */
export function LineTip({ at, share, active }: { at: SharedValue<number>; share: number; active: boolean }) {
  const { light, mode } = useLight();
  const { reducedMotion } = useAccessibleAnimation();
  const [width, setWidth] = useState(0);
  const shown = useSharedValue(0);
  const last = useRef<number | null>(null);

  useEffect(() => {
    if (!active || last.current === share) return;
    // The first share is where the line begins, unless the line is still on its way there.
    const forward = share > (last.current ?? at.value);
    last.current = share;
    if (!forward || reducedMotion) return;
    shown.value = withSequence(withTiming(1, LightMove.gather), withTiming(0, LightMove.ring));
    return () => {
      cancelAnimation(shown);
      shown.value = 0;
    };
  }, [active, at, reducedMotion, share, shown]);

  const style = useAnimatedStyle(() => ({
    opacity: shown.value,
    transform: [{ translateX: at.value * width - TIP / 2 }],
  }));
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      <Animated.View style={[styles.tip, style]}>
        <LightPool width={TIP} color={light} strength={Glowing.sun[mode]} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({ tip: { position: 'absolute', left: 0, top: '50%', marginTop: -TIP / 2 } });
