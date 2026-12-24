import { StyleSheet } from 'react-native';
import { Glowing } from '@/constants/light';
import { Breathing } from './Breathing';
import { LightPool } from './LightPool';
import { useLight } from './useLight';

/** How much wider the light is than the mark. */
const SPREAD = 2.6;

/** Breathing light behind a round mark. Put it first inside the mark. */
export function MarkGlow({ size }: { /** The mark's width. */ size: number }) {
  const { light, mode } = useLight();
  const pool = size * SPREAD;
  return (
    <Breathing style={[styles.glow, { left: (size - pool) / 2, top: (size - pool) / 2 }]}>
      <LightPool width={pool} color={light} strength={Glowing.mark[mode]} />
    </Breathing>
  );
}

const styles = StyleSheet.create({ glow: { position: 'absolute' } });
