import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { SeriesPlate } from '@/components/light/SeriesPlate';
import { ReaderText } from '@/components/reading/ReaderText';
import { Button } from '@/components/ui/Button';
import { Radius } from '@/constants/radius';
import { Spacing } from '@/constants/spacing';
import { Type, Typography } from '@/constants/typography';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { Arrive } from '@/lib/arrive';
import { returningProgressLabel, type ReturningSeries } from '@/lib/returning-reader';
import { plateBox } from '@/lib/series-plate';
import { skyFigureFor } from '@/lib/sky-figures';
import { smartQuotes } from '@/lib/smart-quotes';
import { useTheme } from '@/lib/theme';

/** Their own book, with the days they read going up from it, the reading that waits and how far they got. */
export function ReturningSeriesSummary({ series, room }: { series: ReturningSeries; room: { width: number; height: number } }) {
  const { colors } = useTheme();
  const { reducedMotion } = useAccessibleAnimation();
  const progress = series.totalDays > 0 ? Math.min(series.readDays / series.totalDays, 1) : 0;
  const label = returningProgressLabel(series);
  const figure = skyFigureFor(series.id, series.createdAt);
  const kept = useMemo(() => Array.from({ length: series.totalDays }, (_, day) => day < series.readDays), [series.readDays, series.totalDays]);
  const { box, height } = useMemo(() => plateBox(room.width, room.height), [room.height, room.width]);
  return (
    <View
      accessible
      accessibilityLabel={`${series.title}, ${label}${series.next ? `. Next is Day ${series.next.dayNumber}, ${series.next.title}` : ''}`}
      style={styles.summary}
    >
      <Animated.View entering={reducedMotion ? undefined : Arrive.tell()}>
        <SeriesPlate seed={series.id} figure={figure} kept={kept} box={box} height={height} />
      </Animated.View>
      <View style={styles.place}>
        <View>
          <ReaderText numberOfLines={2} style={[styles.title, { color: colors.text }]}>{smartQuotes(series.title)}</ReaderText>
          {series.next ? (
            <ReaderText style={[styles.label, styles.next, { color: colors.textMuted }]}>{`Day ${series.next.dayNumber} is next: ${series.next.title}`}</ReaderText>
          ) : null}
        </View>
        <View style={[styles.track, { backgroundColor: colors.border }]}>
          <View style={[styles.fill, { backgroundColor: colors.accent, width: `${progress * 100}%` }]} />
        </View>
        <ReaderText style={[styles.label, { color: colors.textMuted }]}>{label}</ReaderText>
      </View>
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
      <Button size="hero" lit fullWidth label="Continue" disabled={busy} onPress={onContinue} />
      <Button variant="ghost" size="lg" fullWidth label={freshLabel} disabled={busy} onPress={onFresh} />
    </View>
  );
}

const styles = StyleSheet.create({
  summary: { alignSelf: 'stretch', alignItems: 'center', gap: Spacing[6] },
  place: { alignItems: 'center', gap: Spacing[3] },
  title: { ...Typography.displayMd, textAlign: 'center' },
  track: { width: 128, height: 3, borderRadius: Radius.full, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: Radius.full },
  next: { marginTop: Spacing[2] },
  label: { ...Type.block.text.sm, textAlign: 'center' },
  actions: { gap: Spacing[2] },
});
