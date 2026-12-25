import { StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { alpha } from '@/components/ui/utils/alpha';
import { RevealGradient, type RevealGradientProps } from './RevealGradient';
import { Tint, Veil } from '@/constants/tint';

export function RevealGradientSurface(props: RevealGradientProps) {
  return (
    <View pointerEvents="none" accessible={false} accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill}>
      <RevealGradient {...props} />
      <LinearGradient style={StyleSheet.absoluteFill}
        colors={[alpha(props.background, Tint.soft), alpha(props.background, Veil.half), alpha(props.background, Veil.half), alpha(props.background, Tint.firm)]}
        locations={[0, 0.3, 0.66, 1]} />
    </View>
  );
}
