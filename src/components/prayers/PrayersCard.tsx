import { StyleSheet, View } from 'react-native';
import { PrayerMark } from '@/components/light/PrayerMark';
import { TouchLight, useTouchLight } from '@/components/light/TouchLight';
import { CaretRightIcon } from '@/components/icons';
import { AppText as Text } from '@/components/ui/AppText';
import { PressFade } from '@/components/ui/PressFade';
import { alpha } from '@/components/ui/utils/alpha';
import { Corner } from '@/constants/radius';
import { IconSize, IconWeight, Size, Spacing, Stroke } from '@/constants/spacing';
import { Tint } from '@/constants/tint';
import { Type, Typography } from '@/constants/typography';
import type { Prayer } from '@/lib/prayers';
import { useTheme } from '@/lib/theme';

/** The way from the journal to the wall of prayers. The newest that waits burns on it. */
export function PrayersCard({ prayers, onPress }: { /** All of them, those that wait first. */ prayers: readonly Prayer[]; onPress: () => void }) {
  const { colors } = useTheme();
  const { state: touchState, touch } = useTouchLight();
  const first = prayers[0];
  if (!first) return null;
  const waiting = prayers.filter(({ isAnswered }) => !isAnswered).length;
  const answered = prayers.length - waiting;
  const counts = [waiting ? `${waiting} waiting` : '', answered ? `${answered} answered` : ''].filter(Boolean).join(' · ');
  return (
    <PressFade
      {...touch}
      testID="prayers-card"
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Prayers. ${counts}`}
      style={[styles.card, { backgroundColor: alpha(colors.accent, Tint.whisper), borderColor: alpha(colors.accent, Tint.wash) }]}
    >
      <TouchLight state={touchState} radius={Corner.cardNested} />
      <PrayerMark seed={first.id} answered={first.isAnswered} />
      <View pointerEvents="none" style={styles.words}>
        <Text style={[styles.title, { color: colors.text }]}>Prayers</Text>
        <Text style={[styles.counts, { color: colors.textMuted }]}>{counts}</Text>
      </View>
      <CaretRightIcon size={IconSize.md} color={colors.textMuted} weight={IconWeight.base} />
    </PressFade>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: Spacing['3'], minHeight: Size.action, borderRadius: Corner.cardNested, borderWidth: Stroke.line, paddingVertical: Spacing['3'], paddingHorizontal: Spacing['4'] },
  words: { flex: 1, gap: Spacing['0.5'] },
  title: { ...Type.block.title.lg },
  counts: { ...Typography.cardMeta },
});
