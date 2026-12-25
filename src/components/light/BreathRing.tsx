import { memo } from 'react';
import { useDerivedValue, type SharedValue } from 'react-native-reanimated';
import { breathEffect } from './breath-lines';
import { LightField } from './LightField';

/** A breath as a ring of woven light, for `useBreath`. `breath` opens it, from 0 breathed out to 1 full, and `on` lights it. */
export const BreathRing = memo(function BreathRing({ size, breath, on, seconds }: {
  size: number;
  breath: SharedValue<number>;
  on: SharedValue<number>;
  seconds: SharedValue<number>;
}) {
  const uniforms = useDerivedValue(() => ({ u_breath: breath.value, u_on: on.value }));
  return <LightField effect={breathEffect()} width={size} height={size} seconds={seconds} uniforms={uniforms} />;
});
