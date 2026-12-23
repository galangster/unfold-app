import { useMemo, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { FontFamily, FontSize, Leading, Tracking } from '@/constants/fonts';
import { firstReadingLabel } from '@/lib/bookshelf';
import { Spacing, Size, Page } from '@/constants/spacing';
import type { ColorTheme } from '@/constants/colors';
import type { Devotional } from '@/lib/store';
import type { AdaptivePanes } from '@/lib/adaptive-layout';
import { FacingPanes } from '@/components/ui/FacingPanes';
import {
  buildBookOfSeasonsModel,
  resolveBookOpenDayNumber,
} from '@/lib/book-of-seasons';
import { OpenReadingPage } from './OpenReadingPage';
import { ActiveSeriesBookHero } from './ActiveSeriesBookHero';
import { ChapterJourney } from './ChapterJourney';
import { BookDayList } from './BookDayList';
import type { PremiumAccessPolicy } from '@/lib/premium-access-policy';

export function BookOfSeasonsView({
  devotional,
  seriesPaused,
  premiumPolicy,
  now,
  colors,
  isDark,
  onOpenDay,
  headerAccessory,
  seriesAction,
  finished,
  showAllReadings = false,
  spread = null,
}: {
  devotional: Devotional;
  seriesPaused: boolean;
  /** Week promises need granted premium; seriesPaused alone still drives page and day access. */
  premiumPolicy: PremiumAccessPolicy;
  now: Date;
  colors: ColorTheme;
  isDark: boolean;
  onOpenDay: (dayNumber: number, openingId?: string) => void;
  headerAccessory?: ReactNode;
  seriesAction?: ReactNode;
  /** Stands in for the reading page once every day is read. */
  finished?: ReactNode;
  showAllReadings?: boolean;
  /**
   * Row geometry from resolveAdaptivePanes. It opens the book: the current
   * page on the left, the chapters or days on the right. Place the view flush
   * with the safe-area edges when it is set.
   */
  spread?: AdaptivePanes | null;
}) {
  const model = useMemo(
    () => buildBookOfSeasonsModel(devotional, now, seriesPaused),
    [devotional, now, seriesPaused],
  );
  const today = model?.page;
  const chapters = model?.chapters ?? [];
  const theme = devotional.seriesArc?.overarchingTheme?.trim();
  const openBook = spread?.axis === 'row' ? spread : null;
  // On a series' own page a new series comes last, so it never comes between
  // the day to read and the days around it. Facing pages already keep them apart.
  const actionAfterDays = showAllReadings && !openBook && seriesAction != null;
  const accessory = !showAllReadings && headerAccessory
    ? <View style={styles.accessoryRow}>{headerAccessory}</View>
    : null;

  // Both pages keep one tree position in every layout, so opening or closing
  // the device never remounts them or the page-curl capture.
  const currentPage = (
    <View testID="book-current-page" style={openBook ? styles.page : undefined}>
      {showAllReadings ? <View style={styles.season}>
        {firstReadingLabel(devotional) ? (
          <Text style={[styles.subtitle, { color: colors.textMuted, marginTop: 0, marginBottom: Spacing['2'] }]}>
            {firstReadingLabel(devotional)}
          </Text>
        ) : null}
        <View style={styles.titleRow}>
          <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>{devotional.title}</Text>
          {headerAccessory}
        </View>
        {theme ? (
          <Text
            style={[styles.subtitle, { color: colors.textMuted }]}
          >
            {theme}
          </Text>
        ) : null}
      </View> : null}
      {finished ?? (today ? (
        showAllReadings ? (
          <OpenReadingPage
            page={today}
            colors={colors}
            isDark={isDark}
            onContinue={(openingId) => onOpenDay(today.dayNumber, openingId)}
          />
        ) : (
          <ActiveSeriesBookHero
            page={today}
            book={devotional}
            colors={colors}
            isDark={isDark}
            onContinue={(openingId) => onOpenDay(today.dayNumber, openingId)}
          />
        )
      ) : null)}
      {actionAfterDays ? null : seriesAction}
    </View>
  );
  const contents = chapters.length > 0 && !showAllReadings ? <ChapterJourney
    chapters={chapters}
    colors={colors}
    seriesPaused={seriesPaused}
    premiumPolicy={premiumPolicy}
    weeks={model?.weeks ?? null}
    canOpenChapter={(chapter) => resolveBookOpenDayNumber(devotional, chapter, now) != null}
    onOpenChapter={(chapter) => {
      const dayNumber = resolveBookOpenDayNumber(devotional, chapter, now);
      if (dayNumber != null) onOpenDay(dayNumber);
    }}
  /> : <BookDayList devotional={devotional} seriesPaused={seriesPaused} now={now} colors={colors} onOpenDay={onOpenDay} exceptDay={!showAllReadings && !openBook ? today?.dayNumber : undefined} />;

  return (
    <View testID="book-of-seasons">
      {openBook ? null : accessory}
      <FacingPanes
        panes={openBook}
        unpaired="stack"
        first={currentPage}
        second={
          <View testID="book-contents-page" style={openBook ? styles.page : undefined}>
            {openBook ? accessory : null}
            {contents}
            {actionAfterDays ? <View style={styles.afterDays}>{seriesAction}</View> : null}
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    paddingHorizontal: Page.gutter,
  },
  afterDays: {
    marginTop: Spacing['6'],
  },
  accessoryRow: {
    alignItems: 'flex-end',
    minHeight: Size.touch,
    marginBottom: Spacing['3'],
  },
  season: {
    marginBottom: Spacing['6'],
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing['3'],
  },
  title: {
    flex: 1,
    minWidth: 0,
    fontFamily: FontFamily.display,
    fontSize: FontSize.headline,
    lineHeight: Leading[36],
    letterSpacing: Tracking.tight,
  },
  subtitle: {
    marginTop: Spacing['2'],
    fontFamily: FontFamily.body,
    fontSize: FontSize.sm,
    lineHeight: Leading[22],
  },
});
