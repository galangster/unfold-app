/** Text softens as it passes under the header instead of being cut mid-line. */
import { StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { alpha } from '@/components/ui';
import { Spacing } from '@/constants/spacing';
import { useTheme } from '@/lib/theme';

export function MessageListTopFade() {
  const { colors } = useTheme();
  return (
    <LinearGradient
      pointerEvents="none"
      colors={[colors.background, alpha(colors.background, 0)]}
      style={styles.fade}
    />
  );
}

const styles = StyleSheet.create({
  fade: { position: 'absolute', top: 0, left: 0, right: 0, height: Spacing['6'] },
});
