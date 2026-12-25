import { useMemo, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { SeriesPlate } from '@/components/light/SeriesPlate';
import { AppText as Text } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { PressFade } from '@/components/ui/PressFade';
import { ArrowRightIcon } from '@/components/icons';
import { Tracking } from '@/constants/fonts';
import type { ColorTheme } from '@/constants/colors';
import { Measure, Page, PressOpacity, Spacing } from '@/constants/spacing';
import { Type, Typography } from '@/constants/typography';
import type { BookTodayPage } from '@/lib/book-of-seasons';
import { bookActionLabel, bookDayCaption, bookPlaceLine } from '@/lib/book-page-words';
import { librarySeries } from '@/lib/library-sky';
import { plateBox } from '@/lib/series-plate';
import type { Devotional } from '@/lib/store';

/** The series being read, as its book with the days so far going up from it, and the day that waits. */
export function SeriesHero({ page, series, colors, named, onContinue }: {
  page: BookTodayPage;
  series: Devotional;
  colors: ColorTheme;
  /** Off where the page already says the series' name. */
  named: boolean;
  onContinue: () => void;
}) {
  const window = useWindowDimensions();
  const [room, setRoom] = useState(Math.min(window.width, Measure.page) - Page.gutter * 2);
  const { figure, kept } = useMemo(() => librarySeries(series, series.id), [series]);
  const { box, height } = useMemo(() => plateBox(room, Math.min(window.height * 0.46, 440)), [room, window.height]);
  const action = bookActionLabel(page.action);
  const status = bookPlaceLine(page);
  return (
    <View testID="active-series-book" accessibilityLabel="Your current reading" style={styles.hero} onLayout={(event) => setRoom(event.nativeEvent.layout.width)}>
      <PressFade
        testID="active-series-cover"
        accessibilityRole="button"
        accessibilityLabel={`${series.title}. ${action ?? 'Reading is being prepared'}`}
        accessibilityHint="Opens this reading"
        accessibilityState={{ disabled: !page.canOpen }}
        disabled={!page.canOpen}
        onPress={page.canOpen ? onContinue : undefined}
        activeOpacity={PressOpacity.soft}
      >
        <SeriesPlate seed={series.id} figure={figure} kept={kept} box={box} height={height} />
        {named ? <Text accessibilityRole="header" style={[styles.series, { color: colors.text }]}>{series.title}</Text> : null}
      </PressFade>
      <Text style={[styles.caption, { color: colors.textMuted }]}>{[bookDayCaption(page), page.chapterName].filter(Boolean).join(' · ')}</Text>
      {page.title ? <Text style={[styles.title, { color: colors.text }]}>{page.title}</Text> : null}
      {page.invitation ? <Text style={[styles.invitation, { color: colors.textMuted }]}>{page.invitation}</Text> : null}
      {action && page.canOpen ? (
        <Button
          testID="book-continue-reading"
          size="lg"
          fullWidth
          haptic={false}
          label={action}
          variant={page.action === 'read-again' ? 'secondary' : 'primary'}
          icon={<ArrowRightIcon />}
          iconPosition="right"
          accessibilityHint={status}
          onPress={onContinue}
          style={styles.continue}
        />
      ) : null}
      {status ? <Text style={[styles.status, { color: colors.textMuted }]}>{status}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', marginBottom: Spacing['8'] },
  series: { ...Type.block.title.headline, letterSpacing: Tracking.tight, textAlign: 'center' },
  caption: { ...Typography.cardMeta, fontVariant: ['tabular-nums'], textAlign: 'center', marginTop: Spacing['2'] },
  title: { ...Type.block.title.xl, textAlign: 'center', marginTop: Spacing['4'] },
  invitation: { ...Type.read.text.sm, maxWidth: Measure.caption, textAlign: 'center', marginTop: Spacing['1'] },
  continue: { marginTop: Spacing['5'] },
  status: { marginTop: Spacing['2'], ...Type.read.text.xs, textAlign: 'center' },
});
