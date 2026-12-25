import { StyleSheet, View, type ViewProps } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { Radius } from '@/constants/radius';
import { Spacing, Stroke } from '@/constants/spacing';
import { Type } from '@/constants/typography';
import { useTheme } from '@/lib/theme';

interface CountLineProps extends ViewProps {
  label: string;
  count: number;
  /** The largest count of the list, which fills its line. */
  most: number;
  /** This one is chosen. */
  isOn?: boolean;
}

/** How often something comes, as a number and as a line. */
export function CountLine({ label, count, most, isOn = false, style, ...rest }: CountLineProps) {
  const { colors } = useTheme();
  return (
    <View style={[styles.box, style]} {...rest}>
      <View style={styles.words}>
        <Text maxFontSizeMultiplier={0} style={[styles.label, { color: isOn ? colors.accent : colors.text }]}>{label}</Text>
        <Text maxFontSizeMultiplier={0} style={[styles.label, { color: colors.textMuted }]}>{count.toLocaleString('en-US')}</Text>
      </View>
      <View style={[styles.track, { backgroundColor: colors.border }]}>
        <View style={[styles.share, { backgroundColor: colors.accent, width: `${(count / most) * 100}%` }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: Spacing['1.5'] },
  words: { flexDirection: 'row', justifyContent: 'space-between', gap: Spacing['4'] },
  label: { ...Type.block.text.sm, flexShrink: 1 },
  track: { height: Stroke.ring, borderRadius: Radius.full, overflow: 'hidden' },
  share: { height: '100%', borderRadius: Radius.full },
});
