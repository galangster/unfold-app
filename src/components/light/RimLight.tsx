import { StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { alpha } from '@/components/ui/utils/alpha';
import { Glowing } from '@/constants/light';
import { Stroke } from '@/constants/spacing';
import { useLight } from './useLight';

/** A thin line of light along the top edge of something raised, brightest in the middle. */
export function RimLight() {
  const { light, mode } = useLight();
  return (
    <LinearGradient
      pointerEvents="none"
      colors={[alpha(light, 0), alpha(light, Glowing.sun[mode]), alpha(light, 0)]}
      start={START}
      end={END}
      style={styles.rim}
    />
  );
}

const START = { x: 0.1, y: 0 };
const END = { x: 0.9, y: 0 };

const styles = StyleSheet.create({
  rim: { position: 'absolute', top: 0, left: 0, right: 0, height: Stroke.line },
});
