import { useEffect } from 'react';
import { StyleSheet, useWindowDimensions } from 'react-native';
import Animated, { cancelAnimation, useAnimatedStyle, useDerivedValue, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { LightField } from '@/components/light/LightField';
import { calmly, share } from '@/components/light/sunrise';
import { useFlow } from '@/components/light/useFlow';
import { Ease } from '@/constants/animations';
import { Dawning } from '@/constants/light';
import type { Morning } from '@/lib/reveal-variant';
import { morningEffect } from './morning-lines';

/** The lines go while the words are between these shares of the page up. */
const GOING = [0.25, 0.95] as const;

/**
 * The curtain of a new day: lines that never stop flowing, with day behind the
 * lower edge. The light comes into them once. As the words are lifted the lines
 * stay, fill with light, and give way to the page behind them. `still` holds
 * them where they are. Put it first inside what is lifted.
 */
export function MorningLines({ name, lift, enough, still }: {
  name: Morning;
  /** How far the curtain has moved, in points; up is negative. */
  lift: SharedValue<number>;
  /** The lift that opens it, also negative. */
  enough: number;
  still: boolean;
}) {
  const { width, height } = useWindowDimensions();
  const seconds = useFlow(still);
  const told = useSharedValue(still ? 1 : 0);
  useEffect(() => {
    if (still) {
      told.value = 1;
      return;
    }
    told.value = withTiming(1, { duration: Dawning.comes, easing: Ease.loop });
    return () => cancelAnimation(told);
  }, [still, told]);
  const uniforms = useDerivedValue(() => ({ u_told: told.value, u_lift: 1 - share(lift.value, enough, 0) }));
  const staying = useAnimatedStyle(() => ({
    opacity: 1 - calmly(share(-lift.value, height * GOING[0], height * GOING[1])),
    transform: [{ translateY: -lift.value }],
  }));
  return (
    <Animated.View pointerEvents="none" style={[styles.place, staying]}>
      <LightField effect={morningEffect(name)} width={width} height={height} seconds={seconds} uniforms={uniforms} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  place: { position: 'absolute', left: 0, top: 0 },
});
