import { useMemo } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { useRouter } from 'expo-router';
import { AppText as Text } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { StartSeriesAction } from '@/components/home/StartSeriesAction';
import { SkyPicture } from '@/components/light/SkyPicture';
import { StarTouch } from '@/components/light/StarTouch';
import { PressScale } from '@/components/ui/PressScale';
import { CheckIcon } from '@/components/icons';
import { IconSize, Layer, Page, Size, Spacing } from '@/constants/spacing';
import { useCalendarNow } from '@/hooks/useCalendarNow';
import { referenceToRoute } from '@/lib/bible-constants';
import { getServerOwnedSeriesTotalDays } from '@/lib/devotional-series-boundary';
import { Touch } from '@/lib/haptics';
import { pictureGeometry, skyFigureFor, touchSky } from '@/lib/sky-figures';
import { starDay } from '@/lib/star-days';
import { finishedSeriesSummary } from '@/lib/finished-series';
import { useUnfoldStore, type Devotional } from '@/lib/store';
import { useTheme } from '@/lib/theme';
import { Type, Typography } from '@/constants/typography';

const PICTURE = 300;

/**
 * The top of a finished series' page: when it ended, the picture its days drew,
 * what the reader kept from it, and what comes next. An unfinished series shows its reading here instead.
 */
export function FinishedSeries({ devotional, paper, onOpenDay, onOpenSky }: { devotional: Devotional; /** The color of the page it lies on. */ paper: string; onOpenDay: (dayNumber: number) => void; onOpenSky: () => void }) {
  const router = useRouter();
  const { colors } = useTheme();
  const highlights = useUnfoldStore((s) => s.highlights);
  const bookmarks = useUnfoldStore((s) => s.bookmarks);
  const journalEntries = useUnfoldStore((s) => s.journalEntries);
  const devotionals = useUnfoldStore((s) => s.devotionals);
  const currentDevotionalId = useUnfoldStore((s) => s.currentDevotionalId);
  const { finished, kept, firstDay } = finishedSeriesSummary(devotional, { highlights, bookmarks, journalEntries });
  const current = currentDevotionalId === devotional.id ? undefined : devotionals.find((d) => d.id === currentDevotionalId);

  const figure = skyFigureFor(devotional.id, devotional.createdAt);
  const total = getServerOwnedSeriesTotalDays(devotional);
  const picture = Math.min(PICTURE, useWindowDimensions().width - Page.gutter * 2);
  const now = useCalendarNow();
  const touchable = useMemo(() => {
    const { height, place } = pictureGeometry(picture);
    return { height, ...touchSky(figure, Array.from({ length: total }, () => true), true, place), dayOf: (day: number) => starDay(devotional, day, now) };
  }, [devotional, figure, now, picture, total]);
  const drew = total === 1 ? 'Your day drew' : 'Your days drew';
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
        {/* A finger on a star asks for its day, and anywhere else in the picture opens the sky it belongs to. */}
        <View style={styles.sky}>
          <PressScale onPress={onOpenSky} accessibilityRole="button" accessibilityLabel="Your sky" accessibilityHint="Shows every picture your days have drawn">
            <SkyPicture figure={figure} width={picture} days={total} />
          </PressScale>
          <StarTouch width={picture} {...touchable} ground={paper} onOpen={onOpenDay} onSky={onOpenSky} />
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
      {kept ? <Text style={[styles.kept, { color: colors.text }]}>{kept}</Text> : null}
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
  picture: { alignItems: 'center', marginTop: Spacing['4'] },
  // What a star says may reach over the words below.
  sky: { zIndex: Layer.above },
  drew: { alignItems: 'center', minHeight: Size.touch, marginTop: Spacing['2'], gap: Spacing['1'] },
  status: { ...Type.block.title.xl, textAlign: 'center' },
  reference: { ...Type.line.text.footnote },
  finished: { flexShrink: 1, ...Typography.bodyMd },
  kept: { marginTop: Spacing['4'], ...Typography.bodyMd, textAlign: 'center' },
  next: { marginTop: Spacing['6'] },
  again: { marginTop: Spacing['2'] },
});
