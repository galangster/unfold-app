import { StyleSheet, View } from 'react-native';
import { ReaderText } from '@/components/reading/ReaderText';
import { Button } from '@/components/ui/Button';
import { Radius } from '@/constants/radius';
import { FontFamily, FontSize, Leading } from '@/constants/fonts';
import { Spacing } from '@/constants/spacing';
import { Typography } from '@/constants/typography';
import { returningProgressLabel, type ReturningSeries } from '@/lib/returning-reader';
import { useTheme } from '@/lib/theme';

/** The series a returning reader left, with how far they got. */
export function ReturningSeriesSummary({ series }: { series: ReturningSeries }) {
  const { colors } = useTheme();
  const progress = series.totalDays > 0 ? Math.min(series.readDays / series.totalDays, 1) : 0;
  const label = returningProgressLabel(series);
  return (
    <View accessible accessibilityLabel={`${series.title}, ${label}`} style={styles.summary}>
      <ReaderText style={[styles.title, { color: colors.text }]}>{series.title}</ReaderText>
      <View style={[styles.track, { backgroundColor: colors.border }]}>
        <View style={[styles.fill, { backgroundColor: colors.accent, width: `${progress * 100}%` }]} />
      </View>
      <ReaderText style={[styles.label, { color: colors.textMuted }]}>{label}</ReaderText>
    </View>
  );
}

/** Carry on first, a new start second. */
export function ReturningReaderActions({
  freshLabel,
  busy,
  onContinue,
  onFresh,
}: {
  freshLabel: string;
  busy: boolean;
  onContinue: () => void;
  onFresh: () => void;
}) {
  return (
    <View style={styles.actions}>
      <Button size="hero" fullWidth label="Continue your series" disabled={busy} onPress={onContinue} />
      <Button variant="ghost" size="lg" fullWidth label={freshLabel} disabled={busy} onPress={onFresh} />
    </View>
  );
}

const styles = StyleSheet.create({
  summary: { alignSelf: 'stretch', alignItems: 'center', gap: Spacing[3] },
  title: { ...Typography.displayMd, textAlign: 'center' },
  track: { width: 128, height: 3, borderRadius: Radius.full, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: Radius.full },
  label: { fontFamily: FontFamily.body, fontSize: FontSize.sm, lineHeight: Leading[20], textAlign: 'center' },
  actions: { gap: Spacing[2] },
});
