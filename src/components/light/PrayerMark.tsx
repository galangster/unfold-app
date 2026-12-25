import { memo, useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { useDerivedValue, useSharedValue, withTiming } from 'react-native-reanimated';
import { Flow, Lamps } from '@/constants/light';
import { Size } from '@/constants/spacing';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { lampSeed } from '@/lib/prayer-wall';
import { LightField } from './LightField';
import { prayerMarkEffect } from './prayer-wall-shader';

const STILL = (Flow.still / 1000) * Flow.pace;

/**
 * A prayer's lamp the size of a word, or the window it became. It stands still,
 * since someone writes or reads beside it. Only one that is new takes its light
 * before their eyes (`fresh`), and one that is answered turns into its window.
 */
export const PrayerMark = memo(function PrayerMark({ seed, answered, prayed = false, fresh = false }: { /** The prayer's own id. */ seed: string; answered: boolean; prayed?: boolean; fresh?: boolean }) {
  const { reducedMotion } = useAccessibleAnimation();
  const lit = useSharedValue(fresh && !reducedMotion ? 0 : 1);
  const open = useSharedValue(answered ? 1 : 0);
  const seconds = useSharedValue(STILL);
  const own = lampSeed(seed);
  useEffect(() => {
    lit.value = reducedMotion ? 1 : withTiming(1, Lamps.kindles);
  }, [lit, reducedMotion]);
  useEffect(() => {
    const to = answered ? 1 : 0;
    open.value = reducedMotion ? to : withTiming(to, Lamps.turns);
  }, [answered, open, reducedMotion]);
  const uniforms = useDerivedValue(() => ({ u_lit: lit.value, u_window: open.value, u_heat: prayed ? 1 : 0, u_seed: own, u_zoom: 1 }));
  return (
    <View style={styles.mark}>
      <LightField effect={prayerMarkEffect()} width={Size.touch} height={Size.touch} seconds={seconds} uniforms={uniforms} />
    </View>
  );
});

const styles = StyleSheet.create({ mark: { width: Size.touch, height: Size.touch } });
