import { useCallback, useMemo } from 'react';
import { View, TouchableOpacity, StyleSheet, ScrollView, type StyleProp, type ViewStyle } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { CaretLeftIcon, CaretRightIcon } from '@/components/icons';
import { FontFamily, FontSize, Leading } from '@/constants/fonts';
import { useCrossTabBack } from '@/hooks/useCrossTabBack';
import { useCalendarNow } from '@/hooks/useCalendarNow';
import { usePremiumAccessPolicy } from '@/hooks/usePremiumAccessPolicy';
import { useAdaptiveLayout } from '@/hooks/useAdaptiveLayout';
import { adaptiveFrameStyle, adaptivePanesFrameStyle, resolveAdaptivePanes } from '@/lib/adaptive-layout';
import { useTheme } from '@/lib/theme';
import { useUnfoldStore } from '@/lib/store';
import { resolveStackRoute, type TabGroup } from '@/lib/tab-stack-routes';
import { ProfileEntryButton } from '@/components/ProfileEntryButton';
import { addAppBreadcrumb } from '@/lib/sentry';
import { BookOfSeasonsView } from '@/components/book/BookOfSeasonsView';
import { StartSeriesAction } from '@/components/home/StartSeriesAction';
import { markShelfContentsReady } from '@/lib/shelf-opening';
import { getSeriesCover } from '@/lib/series-cover';
import { seriesReadingProgress } from '@/lib/bookshelf';
import { isPausedSeries } from '@/lib/devotional-day-access';
import { PressOpacity, IconSize, Spacing } from '@/constants/spacing';
import { alpha } from '@/components/ui/utils/alpha';
import { LIBRARY_PALETTE } from '@/constants/library-palette';
import { Button } from '@/components/ui/Button';
import { MissingContent } from '@/components/MissingContent';
import { PressScale } from '@/components/ui/PressScale';

function PastSeriesLink({ onPress, style }: { onPress: () => void; style?: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();
  return <TouchableOpacity testID="book-past-series" activeOpacity={PressOpacity.default} onPress={onPress}
    accessibilityRole="button" accessibilityLabel="Past series"
    accessibilityHint="Opens your library of past and in-progress series" style={[styles.pastSeriesLink, style]}>
    <Text style={[styles.pastSeriesLabel, { color: colors.textMuted }]}>Past series</Text>
    <CaretRightIcon size={IconSize.sm} color={colors.textMuted} />
  </TouchableOpacity>;
}
export type SeriesArcChrome = 'stack' | 'tabRoot';
interface SeriesArcScreenProps { hostTab?: TabGroup; chrome?: SeriesArcChrome }

export function SeriesArcScreen({ hostTab, chrome = 'stack' }: SeriesArcScreenProps = {}) {
  const layout = useAdaptiveLayout();
  const frameStyle = adaptiveFrameStyle(layout.clusterMaxWidth);
  // An open book: the frame spans both pages, which meet on the window
  // midline, so the header and rules line up with the pages.
  const spread = resolveAdaptivePanes(layout);
  const bookFrameStyle = spread ? adaptivePanesFrameStyle(spread) : frameStyle;
  const bookSpread = spread ? { ...spread, lead: 0 } : null;
  const edgeStyle = spread ? styles.spreadEdge : null;
  // Keep the archive link under the contents page, off the midline.
  const archiveStyle = spread ? { marginLeft: spread.first + spread.gutter, width: spread.second } : undefined;
  const router = useRouter();
  const { id: paramId, shelfOpening } = useLocalSearchParams<{ id?: string; shelfOpening?: string }>();
  const { colors, isDark } = useTheme();
  const { handleBack } = useCrossTabBack();
  const devotionals = useUnfoldStore(s => s.devotionals);
  const currentDevotionalId = useUnfoldStore(s => s.currentDevotionalId);
  const premiumPolicy = usePremiumAccessPolicy();
  const now = useCalendarNow();
  const id = paramId ?? (chrome === 'tabRoot' ? currentDevotionalId : undefined);
  const devotional = useMemo(() => devotionals.find(d => d.id === id) ?? null, [devotionals, id]);
  const paper = (isDark ? LIBRARY_PALETTE.dark : LIBRARY_PALETTE.light).paper;
  const cover = getSeriesCover(id ?? '');
  const openPastSeries = useCallback(() => {
    router.push({ pathname: resolveStackRoute('(study)', 'past-devotionals'), params: { from: 'study' } });
  }, [router]);
  const handleDayPress = useCallback((dayNumber: number, openingId?: string) => {
    if (!devotional) return;
    addAppBreadcrumb('series', 'opened-day');
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.push({
      pathname: resolveStackRoute(hostTab, 'reading'),
      params: {
        devotionalId: devotional.id, dayNumber: String(dayNumber),
        ...(openingId ? { bookOpening: openingId } : {}),
        ...(chrome !== 'tabRoot' ? { readOnly: '1' } : {}),
      },
    });
  }, [devotional, router, hostTab, chrome]);

  if (!devotional) return <View style={{ flex: 1, backgroundColor: colors.background }}>
    <SafeAreaView style={{ flex: 1 }} edges={['top', 'left', 'right']}>
      <View style={[frameStyle, { flex: 1 }]} onLayout={() => markShelfContentsReady(shelfOpening)}>
        {chrome === 'tabRoot' ? <View style={styles.emptyHeader}><ProfileEntryButton testID="study-profile-button" /></View>
          : <PressScale accessibilityRole="button" accessibilityLabel="Go back" onPress={handleBack} style={[styles.backButton, styles.backAlone]}><CaretLeftIcon size={IconSize['2xl']} color={colors.textMuted} /></PressScale>}
        {chrome !== 'tabRoot' ? <MissingContent
          title="This series isn’t here"
          message="It may have been deleted, or it hasn’t synced to this device yet."
          actionLabel="Open your library"
          onAction={() => router.replace({ pathname: resolveStackRoute(hostTab, 'past-devotionals') })}
        /> : <View style={styles.emptyState}>
          <Text accessibilityRole="header" style={[styles.seriesTitle, { color: colors.text }]}>No series in progress.</Text>
          <Text style={[styles.emptyBody, { color: colors.textMuted }]}>Begin a series on Today and its whole arc appears here.</Text>
          <Button
            size="lg"
            shape="pill"
            haptic={false}
            label="Go to Today"
            onPress={() => router.navigate('/(tabs)/(today)')}
            style={styles.emptyCta}
          />
          <PastSeriesLink onPress={openPastSeries} />
        </View>}
      </View>
    </SafeAreaView>
  </View>;

  const progress = seriesReadingProgress(devotional);
  const begun = new Date(devotional.seriesStartDate || devotional.createdAt);
  const dateLabel = Number.isFinite(begun.getTime()) ? begun.toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' }) : '';
  return <View style={{ flex: 1, backgroundColor: chrome === 'tabRoot' ? colors.background : paper }}>
    <SafeAreaView style={{ flex: 1 }} edges={['top', 'left', 'right']}>
      <View style={[bookFrameStyle, { flex: 1 }]}>
        {chrome !== 'tabRoot' && <View style={styles.header}>
          <PressScale onPress={handleBack} accessibilityRole="button" accessibilityLabel="Close book" style={styles.backButton}><CaretLeftIcon size={IconSize['2xl']} color={colors.textMuted} /></PressScale>
          <Text style={{ fontFamily: FontFamily.ui, fontSize: FontSize.footnote, color: colors.textMuted }}>Your library</Text>
          <Text style={{ marginLeft: 'auto', paddingLeft: Spacing[3], flexShrink: 1, textAlign: 'right', fontFamily: FontFamily.ui, fontSize: FontSize.xs, color: colors.textMuted }}>{progress.complete ? `${progress.total} ${progress.total === 1 ? 'day' : 'days'} completed` : `${progress.read} of ${progress.total} completed`}</Text>
        </View>}
        <ScrollView testID="series-detail-scroll" showsVerticalScrollIndicator={false} onContentSizeChange={() => markShelfContentsReady(shelfOpening)}
          contentContainerStyle={{ paddingHorizontal: spread ? 0 : Spacing[6], paddingTop: chrome === 'tabRoot' ? Spacing[6] : Spacing[5], paddingBottom: Spacing[32] }}>
          {chrome !== 'tabRoot' && <View style={[{ borderTopWidth: 1, borderColor: alpha(cover.gold, 0.4), paddingTop: Spacing[5], marginBottom: Spacing['3.5'] }, edgeStyle]}>
            {dateLabel ? <Text style={{ fontFamily: FontFamily.ui, fontSize: FontSize.xs, color: colors.textMuted }}>Begun {dateLabel}</Text> : null}
          </View>}
          <BookOfSeasonsView key={`book-of-seasons-${layout.fontScale}`} devotional={devotional} seriesPaused={isPausedSeries(devotional, currentDevotionalId)} premiumPolicy={premiumPolicy} showAllReadings={chrome !== 'tabRoot'} spread={bookSpread} now={now} colors={colors} isDark={isDark} onOpenDay={handleDayPress}
            seriesAction={currentDevotionalId === devotional.id && !progress.complete ? <StartSeriesAction /> : undefined}
            headerAccessory={chrome === 'tabRoot' ? <ProfileEntryButton testID="study-profile-button" /> : undefined} />
          {chrome === 'tabRoot' ? <PastSeriesLink key={`book-archive-${layout.fontScale}`} onPress={openPastSeries} style={archiveStyle} /> : <View style={[{ borderTopWidth: StyleSheet.hairlineWidth, borderColor: alpha(cover.gold, 0.4), marginTop: Spacing[6], paddingTop: Spacing[5], alignItems: 'center' }, edgeStyle]}>
            <Text style={{ fontFamily: FontFamily.display, fontSize: FontSize.lg, color: colors.textMuted }}>Unfold</Text>
          </View>}
        </ScrollView>
      </View>
    </SafeAreaView>
  </View>;
}
export default function SeriesDetailScreen() { return <SeriesArcScreen />; }

const styles = StyleSheet.create({
  spreadEdge: { marginHorizontal: Spacing[6] },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: Spacing[4], paddingVertical: Spacing['1.5'], gap: Spacing[1] },
  backAlone: { alignSelf: 'flex-start' },
  backButton: { minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center' },
  seriesTitle: { fontFamily: FontFamily.display, fontSize: FontSize.headline, lineHeight: Leading[36] },
  emptyHeader: { alignItems: 'flex-end', paddingHorizontal: Spacing[5], paddingTop: Spacing[3] },
  emptyState: { flex: 1, paddingHorizontal: Spacing[7], alignItems: 'center', justifyContent: 'center', paddingBottom: Spacing[20] },
  emptyBody: { fontFamily: FontFamily.ui, fontSize: FontSize.subhead, textAlign: 'center', lineHeight: Leading[24], marginTop: Spacing[3] },
  emptyCta: { marginTop: Spacing[6] },
  pastSeriesLink: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Spacing[2], minHeight: 44, marginTop: Spacing[6], paddingHorizontal: Spacing[4] },
  pastSeriesLabel: { fontFamily: FontFamily.ui, fontSize: FontSize.footnote },
});
