import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { AppText as Text } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { StartSeriesAction } from '@/components/home/StartSeriesAction';
import { CheckIcon } from '@/components/icons';
import { FontFamily, FontSize, Leading } from '@/constants/fonts';
import { IconSize, Spacing } from '@/constants/spacing';
import { finishedSeriesSummary } from '@/lib/finished-series';
import { useUnfoldStore, type Devotional } from '@/lib/store';
import { useTheme } from '@/lib/theme';

/**
 * The top of a finished series' page: when it ended, what the reader kept from
 * it, and what comes next. An unfinished series shows its reading here instead.
 */
export function FinishedSeries({ devotional, onOpenDay }: { devotional: Devotional; onOpenDay: (dayNumber: number) => void }) {
  const router = useRouter();
  const { colors } = useTheme();
  const highlights = useUnfoldStore((s) => s.highlights);
  const bookmarks = useUnfoldStore((s) => s.bookmarks);
  const journalEntries = useUnfoldStore((s) => s.journalEntries);
  const devotionals = useUnfoldStore((s) => s.devotionals);
  const currentDevotionalId = useUnfoldStore((s) => s.currentDevotionalId);
  const { finished, kept, firstDay } = finishedSeriesSummary(devotional, { highlights, bookmarks, journalEntries });
  const current = currentDevotionalId === devotional.id ? undefined : devotionals.find((d) => d.id === currentDevotionalId);

  return (
    <View testID="finished-series" style={styles.container}>
      <View style={styles.statusRow}>
        <CheckIcon size={IconSize.lg} color={colors.accent} />
        <Text style={[styles.status, { color: colors.text }]}>{finished}</Text>
      </View>
      {kept ? <Text style={[styles.kept, { color: colors.text }]}>{kept}</Text> : null}
      {current ? (
        <Button
          variant="secondary"
          size="lg"
          shape="pill"
          label="Continue your current series"
          accessibilityHint={`Opens Today, with ${current.title}`}
          onPress={() => router.navigate('/(tabs)/(today)')}
          style={styles.next}
        />
      ) : <StartSeriesAction variant="button" />}
      <Button
        variant="ghost"
        size="lg"
        label={`Read again from Day ${firstDay}`}
        onPress={() => onOpenDay(firstDay)}
        style={styles.again}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { marginBottom: Spacing['8'] },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing['2'] },
  status: { flexShrink: 1, fontFamily: FontFamily.display, fontSize: FontSize['2xl'], lineHeight: Leading[30] },
  kept: { marginTop: Spacing['2'], fontFamily: FontFamily.body, fontSize: FontSize.base, lineHeight: Leading[24] },
  next: { marginTop: Spacing['6'] },
  again: { marginTop: Spacing['2'] },
});
