import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { FlashList, type ListRenderItem } from '@shopify/flash-list';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, { FadeIn, useReducedMotion } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { MagnifyingGlassIcon, XIcon } from '@/components/icons';
import { SavedEmpty, SavedEntryRow, SavedFilters, SavedMoreHint, useSavedList, useSavedUndo } from '@/components/saved/SavedSegment';
import { UndoToast } from '@/components/UndoToast';
import { Input } from '@/components/ui/Input';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { PressScale } from '@/components/ui/PressScale';
import { Duration, Ease } from '@/constants/animations';
import { IconSize, PressOpacity, Spacing } from '@/constants/spacing';
import { useAdaptiveLayout } from '@/hooks/useAdaptiveLayout';
import { useCrossTabBack } from '@/hooks/useCrossTabBack';
import { adaptiveFrameStyle } from '@/lib/adaptive-layout';
import {
  SAVED_SOURCE_FILTERS,
  SAVED_TYPE_FILTERS,
  savedEntryKey,
  type SavedEntry,
  type SavedSourceFilter,
  type SavedTypeFilter,
} from '@/lib/saved-items';
import type { TabGroup } from '@/lib/tab-stack-routes';
import { useTheme } from '@/lib/theme';

/**
 * Links name what to show with `tab`, `type` and `source`. `tab` is older than
 * the single list: `bookmarks` now means the Bookmarks filter, and
 * `highlights` means everything `type` and `source` allow.
 */
function filterFromLink(params: { tab?: string; source?: string; type?: string }): {
  source: SavedSourceFilter;
  type: SavedTypeFilter;
} {
  const source = SAVED_SOURCE_FILTERS.find((id) => id === params.source) ?? 'all';
  if (params.tab === 'bookmarks') return { source, type: 'bookmarks' };
  return { source, type: SAVED_TYPE_FILTERS.find((id) => id === params.type) ?? 'all' };
}

/** Saved, as its own page: the same list as Journal › Saved, opened from You, a reader or a link. */
export default function MyContentScreen({ hostTab }: { hostTab?: TabGroup } = {}) {
  const { colors } = useTheme();
  const reducedMotion = useReducedMotion();
  const { handleBack } = useCrossTabBack();
  const clusterFrameStyle = adaptiveFrameStyle(useAdaptiveLayout().clusterMaxWidth);
  const { tab, source, type } = useLocalSearchParams<{ tab?: string; source?: string; type?: string; from?: string }>();
  const [showSearch, setShowSearch] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const list = useSavedList(searchQuery, filterFromLink({ tab, source, type }));
  const undo = useSavedUndo();
  const { setFilter } = list;

  // A second link to this screen reuses it, so its filter applies on focus.
  useFocusEffect(
    useCallback(() => {
      if (!tab && !source && !type) return;
      const next = filterFromLink({ tab, source, type });
      setFilter(next.source, next.type);
    }, [tab, source, type, setFilter]),
  );

  const { remove } = undo;
  const renderRow = useCallback<ListRenderItem<SavedEntry>>(
    // Keyed, so a recycled row never keeps the last one's swipe.
    ({ item }) => <SavedEntryRow key={savedEntryKey(item)} entry={item} onRemove={remove} hostTab={hostTab} />,
    [hostTab, remove],
  );

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.background }]} edges={['top', 'bottom', 'left', 'right']}>
      <View style={[clusterFrameStyle, styles.screen]}>
        <ScreenHeader
          title="Saved"
          onBack={handleBack}
          // Nothing to search until something is saved.
          right={list.entries.length === 0 ? undefined : (
            <PressScale
              activeOpacity={PressOpacity.default}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                setShowSearch(!showSearch);
                if (showSearch) setSearchQuery('');
              }}
              style={styles.searchButton}
              accessibilityLabel={showSearch ? 'Close search' : 'Search saved'}
              accessibilityRole="button"
            >
              {showSearch ? (
                <XIcon size={IconSize.xl} color={colors.textMuted} weight="light" />
              ) : (
                <MagnifyingGlassIcon size={IconSize.xl} color={colors.textMuted} weight="light" />
              )}
            </PressScale>
          )}
        />

        {showSearch && (
          <Animated.View
            entering={reducedMotion ? undefined : FadeIn.duration(Duration.fast).easing(Ease.out)}
            style={styles.search}
          >
            <Input
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="Search your library..."
              autoFocus
              icon={<MagnifyingGlassIcon />}
              accessibilityLabel="Search your library"
            />
          </Animated.View>
        )}

        <FlashList
          data={list.visible}
          renderItem={renderRow}
          keyExtractor={savedEntryKey}
          // Notes, highlights and bookmarks differ in height.
          getItemType={(item) => item.kind}
          extraData={colors}
          ListHeaderComponent={<SavedFilters list={list} />}
          ListEmptyComponent={<SavedEmpty list={list} searching={searchQuery.trim().length > 0} />}
          ListFooterComponent={<SavedMoreHint list={list} searching={searchQuery.trim().length > 0} />}
          contentContainerStyle={styles.list}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        />
      </View>
      <UndoToast
        visible={undo.visible}
        message={undo.message}
        onUndo={undo.undo}
        onDismiss={undo.dismiss}
        duration={undo.duration}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  // A 20-point icon in a 44-point touch area.
  searchButton: { padding: Spacing['3'] },
  search: { paddingHorizontal: Spacing['6'], paddingBottom: Spacing['3'] },
  list: { paddingHorizontal: Spacing['6'], paddingBottom: Spacing['6'] },
});
