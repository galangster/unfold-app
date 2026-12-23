import { View, StyleSheet } from 'react-native';
import { ReaderText as Text } from './ReaderText';
import { BookOpenIcon } from '@/components/icons';
import { FontFamily, FontSize, Leading, Tracking } from '@/constants/fonts';
import { Spacing, IconWeight } from '@/constants/spacing';
import { Typography } from '@/constants/typography';
import { useTheme } from '@/lib/theme';
import { Button } from '@/components/ui/Button';

interface ScripturePracticeEntryProps {
  reference: string;
  onBegin: () => void;
}

export function ScripturePracticeEntry({ reference, onBegin }: ScripturePracticeEntryProps) {
  const { colors } = useTheme();
  const passage = reference.trim() || 'the assigned passage';

  return (
    <View
      style={styles.wrap}
      testID="scripture-practice-entry"
      accessibilityRole="summary"
    >
      <Text accessibilityRole="header" style={[styles.kicker, { color: colors.accent }]}>
        Begin with Scripture
      </Text>
      <Text style={[styles.body, { color: colors.textMuted }]}>
        {`If you have a Bible, read ${passage} there first. You can also read in Unfold. This practice is optional, and your notes stay on this device.`}
      </Text>
      <Button
        size="lg"
        shape="pill"
        haptic={false}
        fullWidth
        icon={<BookOpenIcon weight={IconWeight.base} />}
        label="Begin with Scripture"
        accessibilityLabel={`Begin with Scripture. Read ${passage} first.`}
        onPress={onBegin}
        testID="scripture-practice-begin"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginTop: Spacing['6'],
    marginBottom: Spacing['2'],
    gap: Spacing['3'],
  },
  kicker: {
    fontFamily: FontFamily.display,
    fontSize: FontSize['2xl'],
    lineHeight: Leading[30],
    letterSpacing: Tracking.snug,
  },
  body: {
    ...Typography.bodyMd,
    lineHeight: Leading[24],
  },
});
