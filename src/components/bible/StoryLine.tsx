import { StyleSheet, View } from 'react-native';
import { CaretRightIcon } from '@/components/icons';
import { AppText as Text } from '@/components/ui/AppText';
import { PressFade } from '@/components/ui/PressFade';
import { Radius } from '@/constants/radius';
import { IconSize, IconWeight, Size, Spacing } from '@/constants/spacing';
import { TextCap, Type } from '@/constants/typography';
import { useTheme } from '@/lib/theme';

/** What the reader already has with the chosen verses, in one line of the verse tray. */
export function StoryLine({ line, onOpen }: { line: string; onOpen: () => void }) {
  const { colors } = useTheme();
  return (
    <PressFade accessibilityRole="button" accessibilityHint="Shows what you have read and written here" onPress={onOpen} style={styles.row} testID="bible-verse-story">
      <View style={[styles.ember, { backgroundColor: colors.accent }]} />
      <Text numberOfLines={1} maxFontSizeMultiplier={TextCap.control} style={[styles.line, { color: colors.accent }]}>{line}</Text>
      <CaretRightIcon size={IconSize.sm} color={colors.accent} weight={IconWeight.small} />
    </PressFade>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing['2'], minHeight: Size.touch, marginTop: -Spacing['2'] },
  ember: { width: Spacing['1.5'], height: Spacing['1.5'], borderRadius: Radius.full },
  line: { ...Type.line.text.sm, flexShrink: 1 },
});
