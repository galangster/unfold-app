import { StyleSheet, View } from 'react-native';
import type { CaretRightIcon } from '@/components/icons';
import { AppText as Text } from '@/components/ui/AppText';
import { Toggle } from '@/components/ui/Toggle';
import { Size, Spacing, Stroke } from '@/constants/spacing';
import { Type } from '@/constants/typography';
import { useTheme } from '@/lib/theme';
import { SettingsIcon } from './SettingsRow';

/** One row of a grouped settings card that turns something on or off. */
export function SettingsToggleRow({ icon, label, detail, hint, value, onValueChange, disabled, last = false, testID }: {
  icon: typeof CaretRightIcon;
  label: string;
  detail: string;
  /** What the switch does, for VoiceOver. The detail is read by itself. */
  hint: string;
  value: boolean;
  onValueChange: (next: boolean) => void;
  disabled?: boolean;
  last?: boolean;
  testID?: string;
}) {
  const { colors } = useTheme();
  return (
    <View style={[styles.row, { borderBottomWidth: last ? 0 : Stroke.line, borderBottomColor: colors.border }]}>
      <SettingsIcon icon={icon} />
      <View style={styles.copy}>
        <Text style={[styles.title, { color: colors.text }]}>{label}</Text>
        <Text style={[styles.detail, { color: colors.textMuted }]}>{detail}</Text>
      </View>
      <Toggle
        testID={testID}
        accessibilityLabel={label}
        accessibilityHint={hint}
        disabled={disabled}
        value={value}
        onValueChange={onValueChange}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', padding: Spacing['4'], gap: Spacing['3.5'], minHeight: Size.rowLarge },
  copy: { flex: 1 },
  title: { ...Type.line.text.subhead },
  detail: { ...Type.block.text.footnote, marginTop: Spacing['0.5'] },
});
