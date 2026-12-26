/** Words soften as they pass under the header or down to the field, instead of being cut mid-line. */
import { StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { alpha } from '@/components/ui';
import { Spacing } from '@/constants/spacing';
import { useTheme } from '@/lib/theme';

export function MessageListFade({ edge }: { edge: 'top' | 'bottom' }) {
  const { colors } = useTheme();
  const clear = alpha(colors.background, 0);
  return (
    <LinearGradient
      pointerEvents="none"
      colors={edge === 'top' ? [colors.background, clear] : [clear, colors.background]}
      style={[styles.fade, styles[edge]]}
    />
  );
}

const styles = StyleSheet.create({
  fade: { position: 'absolute', left: 0, right: 0 },
  top: { top: 0, height: Spacing['6'] },
  bottom: { bottom: 0, height: Spacing['4'] },
});
