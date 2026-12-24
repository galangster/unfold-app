import { StyleSheet, TouchableOpacity, View, type StyleProp, type ViewStyle } from 'react-native';
import { useRouter } from 'expo-router';
import { CaretRightIcon } from '@/components/icons';
import { getSettingsCardStyle } from '@/components/settings/SettingsSectionHeader';
import { AppText as Text } from '@/components/ui/AppText';
import { alpha } from '@/components/ui/utils/alpha';
import { FontFamily, FontSize, Leading } from '@/constants/fonts';
import { Radius } from '@/constants/radius';
import { IconSize, IconWeight, PressOpacity, Size, Spacing } from '@/constants/spacing';
import { Tint } from '@/constants/tint';
import { useWayBack } from '@/hooks/useWayBack';
import { Touch } from '@/lib/haptics';
import { useTheme } from '@/lib/theme';

/**
 * One quiet row that leads back to the day's reading from another tab. It
 * shows only while a reading waits, and leaves once the reader has read today.
 */
export function WayBackRow({ style }: { style?: StyleProp<ViewStyle> }) {
  const router = useRouter();
  const { colors } = useTheme();
  const wayBack = useWayBack();
  if (!wayBack) return null;

  return (
    <TouchableOpacity
      testID="way-back-row"
      activeOpacity={PressOpacity.default}
      onPress={() => {
        Touch.tap();
        // `navigate` returns to a reading that is already open instead of stacking another.
        router.navigate(wayBack.href);
      }}
      accessibilityRole="button"
      accessibilityLabel={`${wayBack.note}. ${wayBack.title}`}
      accessibilityHint={wayBack.action}
      style={[getSettingsCardStyle(colors), styles.row, style]}
    >
      <View style={[styles.halo, { backgroundColor: alpha(colors.accent, Tint.line) }]}>
        <View style={[styles.sun, { backgroundColor: colors.accent }]} />
      </View>
      <View style={styles.words}>
        <Text style={[styles.note, { color: colors.textMuted }]}>{wayBack.note}</Text>
        <Text style={[styles.title, { color: colors.text }]} numberOfLines={2}>{wayBack.title}</Text>
      </View>
      <CaretRightIcon size={IconSize.md} color={colors.textMuted} weight={IconWeight.base} />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: Size.action,
    gap: Spacing['3'],
    // The settings card's gap to the next card. Here the page sets it.
    marginBottom: 0,
    paddingVertical: Spacing['3'],
    paddingHorizontal: Spacing['4'],
  },
  halo: {
    width: Spacing['6'],
    height: Spacing['6'],
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sun: {
    width: Spacing['2.5'],
    height: Spacing['2.5'],
    borderRadius: Radius.full,
  },
  words: { flex: 1, gap: Spacing['0.5'] },
  note: {
    fontFamily: FontFamily.ui,
    fontSize: FontSize.footnote,
    lineHeight: Leading[18],
  },
  title: {
    fontFamily: FontFamily.display,
    fontSize: FontSize.lg,
    lineHeight: Leading[24],
  },
});
