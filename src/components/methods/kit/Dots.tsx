import { StyleSheet, View } from 'react-native';
import { Radius } from '@/constants/radius';
import { Spacing } from '@/constants/spacing';
import { Tint, Veil } from '@/constants/tint';
import { useTheme } from '@/lib/theme';

/** How far along something is, as a few small lights in a row. VoiceOver hears it from the page itself. */
export function Dots({ count, lit }: { count: number; lit: number }) {
  const { colors } = useTheme();
  return (
    <View style={styles.row} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none">
      {Array.from({ length: count }, (_, index) => (
        <View key={index} style={[styles.dot, { backgroundColor: colors.accent, opacity: index < lit ? Veil.nearly : Tint.ring }]} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'center', gap: Spacing['2.5'] },
  dot: { width: Spacing['1.5'], height: Spacing['1.5'], borderRadius: Radius.full },
});
