import { useMemo, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { useRouter } from 'expo-router';
import { AppText as Text } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { StartSeriesAction } from '@/components/home/StartSeriesAction';
import { SeriesPlate } from '@/components/light/SeriesPlate';
import { StarTouch } from '@/components/light/StarTouch';
import { PressScale } from '@/components/ui/PressScale';
import { useSeriesOptions } from '@/components/library/useSeriesOptions';
import { BookOpenIcon, CheckIcon, UploadSimpleIcon } from '@/components/icons';
import { IconSize, Layer, Measure, Page, Size, Spacing } from '@/constants/spacing';
import { useCalendarNow } from '@/hooks/useCalendarNow';
import { referenceToRoute } from '@/lib/bible-constants';
import { Touch } from '@/lib/haptics';
import { librarySeries } from '@/lib/library-sky';
import { plateBox, platePlace } from '@/lib/series-plate';
import { touchSky } from '@/lib/sky-figures';
import { starDay } from '@/lib/star-days';
import { recapOffer } from '@/lib/recap-stats';
import { finishedSeriesSummary } from '@/lib/finished-series';
import { shelfLine } from '@/lib/shelf-line';
import { useUnfoldStore, type Devotional } from '@/lib/store';
import { copyVariationFor } from '@/lib/copy-variation';
import { useTheme } from '@/lib/theme';
import { Type, Typography } from '@/constants/typography';

/**
 * The top of a finished series' page: when it ended, its book with the picture its days drew,
 * what the reader kept from it, what comes next, and the way to look back on it all. An unfinished series shows its reading here instead.
 */
export function FinishedSeries({ devotional, onOpenDay }: { devotional: Devotional; onOpenDay: (dayNumber: number, highlightId?: string) => void }) {
  const router = useRouter();
  const { colors } = useTheme();
  const highlights = useUnfoldStore((s) => s.highlights);
  const bookmarks = useUnfoldStore((s) => s.bookmarks);
  const journalEntries = useUnfoldStore((s) => s.journalEntries);
  const devotionals = useUnfoldStore((s) => s.devotionals);
  const currentDevotionalId = useUnfoldStore((s) => s.currentDevotionalId);
  const { finished, kept, firstDay } = finishedSeriesSummary(devotional, { highlights, bookmarks, journalEntries });
  const current = currentDevotionalId === devotional.id ? undefined : devotionals.find((d) => d.id === currentDevotionalId);

  const window = useWindowDimensions();
  const [room, setRoom] = useState(Math.min(window.width, Measure.page) - Page.gutter * 2);
  const { figure, kept: days } = useMemo(() => librarySeries(devotional, null), [devotional]);
  const plate = useMemo(() => plateBox(room, Math.min(window.height * 0.5, 460)), [room, window.height]);
  const now = useCalendarNow();
  const touchable = useMemo(() => ({
    ...touchSky(figure, days, true, platePlace(plate.box)),
    dayOf: (day: number) => starDay(devotional, day, now),
  }), [days, devotional, figure, now, plate.box]);
  const line = useMemo(() => shelfLine(devotional, highlights, copyVariationFor(now)), [devotional, highlights, now]);
  const { share, keepAsBook, exportingId, canKeepAsBook, sheets } = useSeriesOptions();
  const story = recapOffer(devotionals);
  const drew = days.length === 1 ? 'Your day drew' : 'Your days drew';
  const openPassage = () => {
    const place = referenceToRoute(figure.reference);
    if (!place) return;
    Touch.tap();
    router.navigate({
      pathname: '/(tabs)/(bible)/reader',
      params: { bookId: String(place.bookId), chapter: String(place.chapter), verse: String(place.verse) },
    });
  };

  return (
    <View testID="finished-series" style={styles.container}>
      <View style={styles.statusRow}>
        <CheckIcon size={IconSize.md} color={colors.accent} />
        <Text style={[styles.finished, { color: colors.text }]}>{finished}</Text>
      </View>
      <View style={styles.picture}>
        {/* A finger on a star asks for its day. */}
        <View style={styles.sky} onLayout={(event) => setRoom(event.nativeEvent.layout.width)}>
          <SeriesPlate seed={devotional.id} figure={figure} kept={days} box={plate.box} height={plate.height} />
          <StarTouch width={room} height={plate.height} {...touchable} onOpen={onOpenDay} />
        </View>
        <PressScale
          onPress={openPassage}
          accessibilityRole="link"
          accessibilityLabel={`${drew} ${figure.name}. ${figure.reference}`}
          accessibilityHint="Opens this passage in the Bible"
          style={styles.drew}
        >
          <Text style={[styles.status, { color: colors.text }]}>{`${drew} ${figure.name}.`}</Text>
          <Text style={[styles.reference, { color: colors.accent }]}>{figure.reference}</Text>
        </PressScale>
      </View>
      {line ? (
        <PressScale
          onPress={() => onOpenDay(line.dayNumber, line.highlightId)}
          accessibilityRole="button"
          accessibilityLabel={`${line.highlightId ? 'You marked this on' : 'From'} Day ${line.dayNumber}, ${line.dayTitle}. ${line.text}`}
          accessibilityHint="Opens that reading"
          testID="shelf-line"
          style={styles.line}
        >
          <Text numberOfLines={4} style={[styles.lineWords, { color: colors.text }]}>{line.text}</Text>
          <Text numberOfLines={1} style={[styles.reference, { color: colors.textMuted }]}>{line.highlightId ? `You marked this on Day ${line.dayNumber}` : `Day ${line.dayNumber} · ${line.dayTitle}`}</Text>
        </PressScale>
      ) : null}
      {kept ? <Text style={[styles.kept, { color: colors.text }]}>{kept}</Text> : null}
      <View style={styles.keep}>
        <Button variant="secondary" size="md" icon={<UploadSimpleIcon />} label="Share its picture" onPress={() => share(devotional)} testID="finished-share" />
        {canKeepAsBook ? (
          <Button variant="secondary" size="md" icon={<BookOpenIcon />} label="Keep it as a book" loading={exportingId !== null} loadingLabel="Making your book…" onPress={() => { void keepAsBook(devotional); }} testID="finished-book" />
        ) : null}
      </View>
      {current ? (
        <Button
          size="lg"
          label="Today’s reading"
          accessibilityHint={`Opens Today, with ${current.title}`}
          onPress={() => router.navigate('/(tabs)/(today)')}
          style={styles.next}
        />
      ) : <StartSeriesAction variant="button" />}
      <Button
        variant="ghost"
        quiet
        size="lg"
        haptic={false}
        label={`Read again from Day ${firstDay}`}
        onPress={() => onOpenDay(firstDay)}
        style={styles.again}
      />
      {story ? (
        <Button
          variant="ghost"
          quiet
          size="lg"
          label={`Your story, ${story}`}
          accessibilityHint="Looks back on every day you have read"
          onPress={() => router.push('/unfolded')}
        />
      ) : null}
      {sheets}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { marginBottom: Spacing['8'] },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing['2'] },
  picture: { alignItems: 'center', marginTop: Spacing['4'] },
  keep: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: Spacing['3'], marginTop: Spacing['5'] },
  // What a star says may reach over the words below.
  sky: { alignSelf: 'stretch', zIndex: Layer.above },
  drew: { alignItems: 'center', minHeight: Size.touch, marginTop: Spacing['2'], gap: Spacing['1'] },
  status: { ...Type.block.title.xl, textAlign: 'center' },
  reference: { ...Type.line.text.footnote },
  line: { alignItems: 'center', gap: Spacing['2'], marginTop: Spacing['8'], paddingHorizontal: Spacing['4'] },
  lineWords: { ...Type.block.title.lg, textAlign: 'center' },
  finished: { flexShrink: 1, ...Typography.bodyMd },
  kept: { marginTop: Spacing['4'], ...Typography.bodyMd, textAlign: 'center' },
  next: { marginTop: Spacing['6'] },
  again: { marginTop: Spacing['2'] },
});
