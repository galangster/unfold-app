import { StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Fixed } from '@/constants/colors';
import { Sheen as Strength } from '@/constants/light';
import { Stroke } from '@/constants/spacing';
import { alpha } from '@/components/ui/utils/alpha';
import { useLight } from './useLight';

/** The light has gone above the words. */
const FADE = [0, 0.32] as const;

/** Light from above on a filled control: a soft fall over its top third and a lit upper rim. */
export function Sheen({ radius }: { radius: number }) {
  const { mode } = useLight();
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.clip, { borderRadius: radius }]}>
      <LinearGradient
        colors={[alpha(Fixed.white, Strength.top[mode]), alpha(Fixed.white, 0)]}
        locations={FADE}
        style={StyleSheet.absoluteFill}
      />
      <LinearGradient
        colors={[alpha(Fixed.white, 0), alpha(Fixed.white, Strength.rim[mode]), alpha(Fixed.white, 0)]}
        start={START}
        end={END}
        style={styles.rim}
      />
    </View>
  );
}

const START = { x: 0, y: 0 };
const END = { x: 1, y: 0 };

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  rim: { position: 'absolute', top: 0, left: 0, right: 0, height: Stroke.line },
});
