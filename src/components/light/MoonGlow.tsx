import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Glowing } from '@/constants/light';
import { Radius } from '@/constants/radius';
import { Breathing } from './Breathing';
import { LightPool } from './LightPool';
import { useLight } from './useLight';

/** The moon with its own soft light. The mark goes inside. */
export function MoonGlow({ size, still, children }: { size: number; /** Something covers it. */ still?: boolean; children: ReactNode }) {
  const { light, mode } = useLight();
  const pool = size * 2.4;
  return (
    <View style={[styles.box, { width: size, height: size }]}>
      <Breathing still={still} style={[styles.glow, { left: (size - pool) / 2, top: (size - pool) / 2 }]}>
        <LightPool width={pool} color={light} strength={Glowing.mark[mode]} />
      </Breathing>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignItems: 'center', justifyContent: 'center', borderRadius: Radius.full },
  glow: { position: 'absolute' },
});
