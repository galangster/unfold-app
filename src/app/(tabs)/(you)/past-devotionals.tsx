import { useCallback, useDeferredValue, useMemo, useState } from 'react';
import { Keyboard, StyleSheet, View, useWindowDimensions } from 'react-native';
import { FlashList, type ListRenderItem } from '@shopify/flash-list';
import { useRouter } from 'expo-router';
import { useSharedValue } from 'react-native-reanimated';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { BookOpenIcon, MagnifyingGlassIcon } from '@/components/icons';
import { LibrarySky } from '@/components/library/LibrarySky';
import { SeriesRow } from '@/components/library/SeriesRow';
import { useSeriesOptions } from '@/components/library/useSeriesOptions';
import { AppText as Text } from '@/components/ui/AppText';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input } from '@/components/ui/Input';
import { PressFade } from '@/components/ui/PressFade';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { SegmentTabs } from '@/components/ui/SegmentTabs';
import { Spinner } from '@/components/ui/Spinner';
import { TopFade } from '@/components/ui/TopFade';
import { IconSize, Measure, Page, Size, Spacing } from '@/constants/spacing';
import { Type } from '@/constants/typography';
import { useAdaptiveLayout } from '@/hooks/useAdaptiveLayout';
import { useCrossTabBack } from '@/hooks/useCrossTabBack';
import { useAmbientPlayerScrollPadding } from '@/lib/ambient-sound-chrome';
import { filterShelf, type ShelfFilter } from '@/lib/bookshelf';
import { Touch } from '@/lib/haptics';
import { librarySeries, librarySkyGeometry, type LibrarySeries } from '@/lib/library-sky';
import { addAppBreadcrumb } from '@/lib/sentry';
import { useUnfoldStore } from '@/lib/store';
import { resolveStackRoute, type TabGroup } from '@/lib/tab-stack-routes';
import { useTheme } from '@/lib/theme';
import { picturesLine, yourSky } from '@/lib/your-sky';

const FILTERS = [{ id: 'all', label: 'All' }, { id: 'progress', label: 'In progress' }, { id: 'completed', label: 'Completed' }] as const;
/** A few series are all in view, so searching and filtering wait for a fuller library. */
const TOOLS_FROM = 7;

/** Everything a reader has read: the sky their days drew, and a plain list under it. */
export function PastSeriesLibraryScreen({ hostTab }: { hostTab?: TabGroup } = {}) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { handleBack, isFromHome } = useCrossTabBack();
  const { colors } = useTheme();
  const room = useWindowDimensions().height - insets.top - insets.bottom;
  const width = useAdaptiveLayout().availableWidth;
  const scrollY = useSharedValue(0);
  const devotionals = useUnfoldStore((s) => s.devotionals);
  const currentDevotionalId = useUnfoldStore((s) => s.currentDevotionalId);
  const [filter, setFilter] = useState<ShelfFilter>('all');
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const search = useDeferredValue(query);
  const paddingBottom = useAmbientPlayerScrollPadding(Spacing['32']);
  const [away, setAway] = useState(false);
  const { showOptions, exportingId, sheets } = useSeriesOptions();

  // The series being read now comes first, then the newest.
  const all = useMemo(() => filterShelf(devotionals, 'all', '')
    .map((series) => librarySeries(series, currentDevotionalId))
    .sort((a, b) => Number(b.current) - Number(a.current)), [currentDevotionalId, devotionals]);
  const listed = useMemo(() => {
    const found = new Set(filterShelf(devotionals, filter, search).map(({ id }) => id));
    return all.filter(({ series }) => found.has(series.id));
  }, [all, devotionals, filter, search]);
  const { different } = useMemo(() => yourSky(devotionals, currentDevotionalId), [currentDevotionalId, devotionals]);

  const open = useCallback(({ series }: LibrarySeries) => {
    Keyboard.dismiss();
    Touch.opens();
    addAppBreadcrumb('history', 'opened-series');
    router.push({
      pathname: hostTab ? resolveStackRoute(hostTab, 'series-detail') : isFromHome ? '/(tabs)/(today)/series-detail' : '/(tabs)/(you)/series-detail',
      params: { id: series.id },
    });
  }, [hostTab, isFromHome, router]);
  const options = useCallback(({ series }: LibrarySeries) => showOptions(series), [showOptions]);
  const renderRow = useCallback<ListRenderItem<LibrarySeries>>(({ item }) => (
    <View style={styles.page}><SeriesRow item={item} onOpen={open} onOptions={options} /></View>
  ), [open, options]);

  const many = all.length >= TOOLS_FROM;
  const closeSearch = () => { setSearching(false); setQuery(''); Keyboard.dismiss(); };
  const top = (
    <View>
      {searching ? null : (
        <>
          <LibrarySky items={all} width={width} room={room} away={away} onOpen={open} onOptions={options} />
          {different > 0 ? <Text style={[styles.count, { color: colors.textMuted }]}>{picturesLine(different)}</Text> : null}
        </>
      )}
      {many || filter !== 'all' ? <View style={styles.page}><SegmentTabs tabs={FILTERS} value={filter} onChange={setFilter} testID="shelf-filter" style={styles.filter} /></View> : null}
    </View>
  );

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.background }]} edges={['top', 'left', 'right']}>
      <ScreenHeader
        title="Your library"
        onBack={handleBack}
        right={many || searching ? (
          <PressFade onPress={() => (searching ? closeSearch() : setSearching(true))} accessibilityRole="button" accessibilityLabel={searching ? 'Close search' : 'Search series'} style={styles.icon}>
            <MagnifyingGlassIcon size={IconSize['2xl']} color={colors.textMuted} />
          </PressFade>
        ) : undefined}
      />
      {searching ? (
        <Input
          autoFocus
          value={query}
          onChangeText={setQuery}
          icon={<MagnifyingGlassIcon />}
          clearable
          clearLabel="Clear search"
          placeholder="Title, reading, or scripture"
          accessibilityLabel="Search series"
          autoCorrect={false}
          autoCapitalize="none"
          returnKeyType="search"
          onSubmitEditing={Keyboard.dismiss}
          wrapperStyle={[styles.page, styles.search]}
        />
      ) : null}
      {all.length === 0 ? (
        <View style={styles.empty}>
          <EmptyState
            icon={BookOpenIcon}
            title="Your library begins here"
            message="Every day you read lights a star. When a series is finished, its stars draw a picture that stays here."
            actionLabel="Go to Today"
            onAction={() => router.navigate('/(tabs)/(today)')}
          />
        </View>
      ) : (
        <View style={styles.screen}>
        <FlashList
          data={listed}
          keyExtractor={({ series }) => series.id}
          renderItem={renderRow}
          ListHeaderComponent={top}
          ListEmptyComponent={(
            <EmptyState
              icon={BookOpenIcon}
              title={query.trim() ? 'Nothing by those words' : filter === 'completed' ? 'No completed series yet' : 'Nothing in progress'}
              actionLabel="Show all series"
              onAction={() => { closeSearch(); setFilter('all'); }}
            />
          )}
          onScroll={({ nativeEvent: { contentOffset } }) => {
            scrollY.value = contentOffset.y;
            setAway(contentOffset.y > librarySkyGeometry(width, room).height);
          }}
          scrollEventThrottle={16}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingBottom }}
          showsVerticalScrollIndicator={false}
        />
        <TopFade scrollY={scrollY} />
        </View>
      )}
      {exportingId ? <View style={styles.making}><Spinner accessibilityLabel="Making your book" /></View> : null}
      {sheets}
    </SafeAreaView>
  );
}
export default function PastDevotionalsScreen() { return <PastSeriesLibraryScreen />; }

const styles = StyleSheet.create({
  screen: { flex: 1 },
  /** The sky runs to the edges of the window. What is read keeps to the page. */
  page: { width: '100%', maxWidth: Measure.page, alignSelf: 'center' },
  icon: { minWidth: Size.touch, minHeight: Size.touch, alignItems: 'center', justifyContent: 'center' },
  search: { paddingHorizontal: Page.gutter, marginBottom: Spacing['2'] },
  filter: { marginHorizontal: Page.gutter, marginBottom: Spacing['1'] },
  count: { ...Type.block.text.footnote, textAlign: 'center', marginTop: Spacing['2'], marginBottom: Spacing['4'], paddingHorizontal: Page.gutter },
  empty: { flex: 1, justifyContent: 'center' },
  making: { alignItems: 'center', paddingBottom: Spacing['24'] },
});
