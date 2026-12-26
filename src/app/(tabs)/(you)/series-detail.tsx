import { useCallback, useMemo } from 'react';
import { View, StyleSheet, ScrollView, type StyleProp, type ViewStyle } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { PressFade } from '@/components/ui/PressFade';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { useSharedValue } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { EmptyState } from '@/components/ui/EmptyState';
import { CaretRightIcon, BookOpenIcon } from '@/components/icons';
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
import { FinishedSeries } from '@/components/book/FinishedSeries';
import { StartSeriesAction } from '@/components/home/StartSeriesAction';
import { seriesReadingProgress } from '@/lib/bookshelf';
import { isPausedSeries } from '@/lib/devotional-day-access';
import { IconSize, Spacing, Size, Page } from '@/constants/spacing';
import { MissingContent } from '@/components/MissingContent';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { TopFade } from '@/components/ui/TopFade';
import { Touch } from '@/lib/haptics';
import { Type } from '@/constants/typography';

function PastSeriesLink({ onPress, style }: { onPress: () => void; style?: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();
  return <PressFade testID="book-past-series" onPress={onPress}
    accessibilityRole="button" accessibilityLabel="Your library"
    accessibilityHint="Opens every series you have started" style={[styles.pastSeriesLink, style]}>
    <Text style={[styles.pastSeriesLabel, { color: colors.textMuted }]}>Your library</Text>
    <CaretRightIcon size={IconSize.sm} color={colors.textMuted} />
  </PressFade>;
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
  const { id: paramId } = useLocalSearchParams<{ id?: string }>();
  const { colors, isDark } = useTheme();
  const { handleBack } = useCrossTabBack();
  const devotionals = useUnfoldStore(s => s.devotionals);
  const currentDevotionalId = useUnfoldStore(s => s.currentDevotionalId);
  const premiumPolicy = usePremiumAccessPolicy();
  const now = useCalendarNow();
  const scrollY = useSharedValue(0);
  const id = paramId ?? (chrome === 'tabRoot' ? currentDevotionalId : undefined);
  const devotional = useMemo(() => devotionals.find(d => d.id === id) ?? null, [devotionals, id]);
  const openPastSeries = useCallback(() => {
    router.push({ pathname: resolveStackRoute('(study)', 'past-devotionals'), params: { from: 'study' } });
  }, [router]);
  const handleDayPress = useCallback((dayNumber: number, highlightId?: string) => {
    if (!devotional) return;
    addAppBreadcrumb('series', 'opened-day');
    Touch.tap();
    router.push({
      pathname: resolveStackRoute(hostTab, 'reading'),
      params: {
        devotionalId: devotional.id, dayNumber: String(dayNumber),
        ...(highlightId ? { highlightId } : {}),
        ...(chrome !== 'tabRoot' ? { readOnly: '1' } : {}),
      },
    });
  }, [devotional, router, hostTab, chrome]);

  if (!devotional) return <View style={{ flex: 1, backgroundColor: colors.background }}>
    <SafeAreaView style={{ flex: 1 }} edges={['top', 'left', 'right']}>
      <View style={[frameStyle, { flex: 1 }]}>
        {chrome === 'tabRoot' ? <View style={styles.emptyHeader}><ProfileEntryButton from="study" testID="study-profile-button" /></View>
          : <ScreenHeader onBack={handleBack} />}
        {chrome !== 'tabRoot' ? <MissingContent
          title="This series isn’t here"
          message="It was deleted, or is on another device."
          actionLabel="Your library"
          onAction={() => router.replace({ pathname: resolveStackRoute(hostTab, 'past-devotionals') })}
        /> : <View style={styles.emptyState}>
          <EmptyState icon={BookOpenIcon} title="No series yet">
            <StartSeriesAction variant="button" />
            <PastSeriesLink onPress={openPastSeries} />
          </EmptyState>
        </View>}
      </View>
    </SafeAreaView>
  </View>;

  const progress = seriesReadingProgress(devotional);
  const begun = new Date(devotional.seriesStartDate || devotional.createdAt);
  const dateLabel = Number.isFinite(begun.getTime()) ? begun.toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' }) : '';
  return <View style={{ flex: 1, backgroundColor: colors.background }}>
    <SafeAreaView style={{ flex: 1 }} edges={['top', 'left', 'right']}>
      <View style={[bookFrameStyle, { flex: 1 }]}>
        {chrome !== 'tabRoot' && <ScreenHeader onBack={handleBack} spansPages={spread !== null} right={<Text style={{ paddingLeft: Spacing[3], paddingRight: Spacing[3], flexShrink: 1, textAlign: 'right', ...Type.line.text.xs, color: colors.textMuted }}>{progress.complete ? `${progress.total} ${progress.total === 1 ? 'day' : 'days'} completed` : `${progress.read} of ${progress.total} completed`}</Text>}>
          <Text style={{ ...Type.line.text.footnote, color: colors.textMuted }}>Your library</Text>
        </ScreenHeader>}
        <View style={styles.pages}>
        <ScrollView testID="series-detail-scroll" showsVerticalScrollIndicator={false} onScroll={({ nativeEvent }) => { scrollY.value = nativeEvent.contentOffset.y; }} scrollEventThrottle={16}
          contentContainerStyle={{ paddingHorizontal: spread ? 0 : Page.gutter, paddingTop: chrome === 'tabRoot' ? Spacing[6] : Spacing[5], paddingBottom: Spacing[32] }}>
          {chrome !== 'tabRoot' && dateLabel ? <Text style={[styles.begun, { color: colors.textMuted }, edgeStyle]}>Begun {dateLabel}</Text> : null}
          <BookOfSeasonsView key={`book-of-seasons-${layout.fontScale}`} devotional={devotional} seriesPaused={isPausedSeries(devotional, currentDevotionalId)} premiumPolicy={premiumPolicy} showAllReadings={chrome !== 'tabRoot'} spread={bookSpread} now={now} colors={colors} isDark={isDark} onOpenDay={handleDayPress}
            seriesAction={currentDevotionalId === devotional.id && !progress.complete ? <StartSeriesAction /> : undefined}
            finished={chrome !== 'tabRoot' && progress.complete ? <FinishedSeries devotional={devotional} onOpenDay={handleDayPress} /> : undefined}
            headerAccessory={chrome === 'tabRoot' ? <ProfileEntryButton from="study" testID="study-profile-button" /> : undefined} />
          {chrome === 'tabRoot' ? <PastSeriesLink key={`book-archive-${layout.fontScale}`} onPress={openPastSeries} style={archiveStyle} /> : null}
        </ScrollView>
        <TopFade scrollY={scrollY} />
        </View>
      </View>
    </SafeAreaView>
  </View>;
}
export default function SeriesDetailScreen() { return <SeriesArcScreen />; }

const styles = StyleSheet.create({
  pages: { flex: 1 },
  begun: { ...Type.line.text.xs, marginBottom: Spacing['3.5'] },
  spreadEdge: { marginHorizontal: Page.gutter },
  seriesTitle: { ...Type.block.title.headline },
  emptyHeader: { alignItems: 'flex-end', paddingHorizontal: Spacing[5], paddingTop: Spacing[3] },
  emptyState: { flex: 1, justifyContent: 'center', paddingBottom: Spacing[20] },
  pastSeriesLink: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Spacing[2], minHeight: Size.touch, marginTop: Spacing[6], paddingHorizontal: Spacing[4] },
  pastSeriesLabel: { ...Type.line.text.footnote },
});
