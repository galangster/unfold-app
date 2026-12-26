import { StyleSheet, View } from 'react-native';
import { PrayerMark } from '@/components/light/PrayerMark';
import { ReaderText } from '@/components/reading/ReaderText';
import { PressFade } from '@/components/ui/PressFade';
import { Size, Spacing } from '@/constants/spacing';
import { Type, Typography } from '@/constants/typography';
import { howAnswered, prayerDate } from '@/lib/prayers';
import type { PrayerRequest } from '@/lib/store';
import { useTheme } from '@/lib/theme';

/** The lamp's own light reaches this far past it, so the row begins where the words of the page do. */
const GLOW = Spacing['2.5'];

/** A prayer among the words of a day: its lamp, or the window it became. It opens the prayer itself. */
export function PrayerRow({ prayer, prayed, fresh, now, onPress }: {
  prayer: PrayerRequest;
  /** Prayed today: its lamp burns brighter. */
  prayed: boolean;
  /** Written just now, so its lamp takes its light. */
  fresh?: boolean;
  now: Date;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const how = howAnswered(prayer);
  const answered = prayer.isAnswered ? ['Answered', prayerDate(prayer.answeredAt, now)].filter(Boolean).join(' ') : '';
  return (
    <PressFade
      testID="prayer-row"
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[prayer.text, answered, how].filter(Boolean).join('. ')}
      accessibilityHint="Opens the prayer"
      style={styles.row}
    >
      <PrayerMark seed={prayer.id} answered={prayer.isAnswered} prayed={prayed} fresh={fresh} />
      <View style={styles.words}>
        <ReaderText maxFontSizeMultiplier={0} style={[styles.text, { color: colors.text }]}>{prayer.text}</ReaderText>
        {how ? <ReaderText maxFontSizeMultiplier={0} style={[styles.how, { color: colors.textMuted }]}>{how}</ReaderText> : null}
        {answered ? <ReaderText maxFontSizeMultiplier={0} style={[styles.answered, { color: colors.accent }]}>{answered}</ReaderText> : null}
      </View>
    </PressFade>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: Size.touch, flexDirection: 'row', alignItems: 'flex-start', marginLeft: -GLOW, marginBottom: Spacing['1'] },
  words: { flex: 1, gap: Spacing['1'], paddingVertical: Spacing['2.5'] },
  text: { ...Type.read.text.subhead },
  how: { ...Type.read.text.sm },
  answered: { ...Typography.cardMeta },
});
