import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { SeriesBookCover } from '@/components/bookshelf/SeriesBookCover';
import { LightPool } from '@/components/light/LightPool';
import { useLight } from '@/components/light/useLight';
import { ReaderText } from '@/components/reading/ReaderText';
import { Button } from '@/components/ui/Button';
import { Glowing } from '@/constants/light';
import { Radius } from '@/constants/radius';
import { FontFamily, FontSize, Leading } from '@/constants/fonts';
import { Spacing } from '@/constants/spacing';
import { Typography } from '@/constants/typography';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { Arrive } from '@/lib/arrive';
import { BOOK_COVER_ASPECT } from '@/lib/book-opening';
import { returningProgressLabel, type ReturningSeries } from '@/lib/returning-reader';
import { useTheme } from '@/lib/theme';

/** How far the light behind it reaches, in book widths. */
const POOL = 3;
/** Narrower covers leave out the date, which would be too small to read. */
const FULL_COVER_FROM = 160;

/** Their own book, standing in the light, with the reading that waits and how far they got. */
export function ReturningSeriesSummary({ series, bookWidth }: { series: ReturningSeries; bookWidth: number }) {
  const { colors } = useTheme();
  const { light, mode } = useLight();
  const { reducedMotion } = useAccessibleAnimation();
  const progress = series.totalDays > 0 ? Math.min(series.readDays / series.totalDays, 1) : 0;
  const label = returningProgressLabel(series);
  const pool = bookWidth * POOL;
  const bookHeight = bookWidth * BOOK_COVER_ASPECT;
  return (
    <View
      accessible
      accessibilityLabel={`${series.title}, ${label}${series.next ? `. Next is Day ${series.next.dayNumber}, ${series.next.title}` : ''}`}
      style={styles.summary}
    >
      <View style={{ width: bookWidth, height: bookHeight }}>
        <Animated.View
          entering={reducedMotion ? undefined : Arrive.linger()}
          pointerEvents="none"
          style={[styles.light, { left: (bookWidth - pool) / 2, top: (bookHeight - pool) / 2 }]}
        >
          <LightPool width={pool} color={light} strength={Glowing.mark[mode]} />
        </Animated.View>
        <Animated.View entering={reducedMotion ? undefined : Arrive.tell()}>
          <SeriesBookCover devotional={series} width={bookWidth} height={bookHeight} compact={bookWidth < FULL_COVER_FROM} />
        </Animated.View>
      </View>
      <View style={styles.place}>
        {series.next ? (
          <View>
            <ReaderText style={[styles.label, { color: colors.textMuted }]}>{`Day ${series.next.dayNumber} is next`}</ReaderText>
            <ReaderText style={[styles.title, { color: colors.text }]}>{series.next.title}</ReaderText>
          </View>
        ) : null}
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
  light: { position: 'absolute' },
  place: { alignItems: 'center', gap: Spacing[3] },
  title: { ...Typography.displayMd, textAlign: 'center' },
  track: { width: 128, height: 3, borderRadius: Radius.full, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: Radius.full },
  label: { fontFamily: FontFamily.body, fontSize: FontSize.sm, lineHeight: Leading[20], textAlign: 'center' },
  actions: { gap: Spacing[2] },
});
