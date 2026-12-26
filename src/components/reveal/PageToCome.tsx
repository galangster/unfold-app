import { memo, useCallback, useRef, type Ref } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DevotionalContent } from '@/components/reading/DevotionalContent';
import { FacingPanes } from '@/components/ui/FacingPanes';
import { useAdaptiveLayout } from '@/hooks/useAdaptiveLayout';
import { useSideRail } from '@/hooks/useSideRail';
import {
  adaptiveFrameStyle,
  readerHeaderHeight,
  readerPageTop,
  stacksReaderHeader,
} from '@/lib/adaptive-layout';
import { findBookmarkByIdentity } from '@/lib/bookmark-identity';
import { DEVOTIONAL_MARGINS, readingMeasure, readingPaneWidth } from '@/lib/reading-margins';
import { resolveReadingPanes } from '@/lib/reading-pages';
import { useUnfoldStore, type DevotionalDay } from '@/lib/store';
import { widePageExtra, type FontSize } from '@/lib/reading-size';
import { useTheme } from '@/lib/theme';

const nothing = () => undefined;

/**
 * The top of today's page as the reader will set it, for a picture to be taken
 * of. It lies under the scene and is never seen or touched itself. The reader's
 * own buttons are left out: they come up with the reader.
 */
export const PageToCome = memo(function PageToCome({ ref, day, devotionalId, fontSize, onTitle, onReady }: {
  ref: Ref<View>;
  day: DevotionalDay;
  devotionalId: string;
  fontSize: FontSize;
  /** Where the page's words begin, from the top left of the window. The title is the first of them. */
  onTitle: (x: number, y: number, width: number) => void;
  /** All of it stands. Called again when something in it has made it longer or shorter since. */
  onReady: () => void;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const layout = useAdaptiveLayout();
  const sideRail = useSideRail() !== null;
  const pages = useUnfoldStore((state) => state.readingPages);
  const panes = resolveReadingPanes(layout, pages, { stacked: Boolean(day.reflectionQuestions?.length) });
  const margin = useUnfoldStore((state) => state.readingMargin);
  const pageSide = DEVOTIONAL_MARGINS[margin].side;
  const isBookmarked = useUnfoldStore((state) => Boolean(findBookmarkByIdentity(state.bookmarks, {
    devotionalId, dayNumber: day.dayNumber, kind: 'scripture', key: day.scriptureReference,
  })));
  const root = useRef<View>(null);
  const words = useRef<View>(null);
  const stands = useRef(false);
  const ready = useCallback(() => {
    stands.current = true;
    onReady();
  }, [onReady]);
  const place = useCallback(() => {
    if (stands.current) onReady();
    if (root.current) words.current?.measureLayout(root.current, (x, y, width) => onTitle(x, y, width), nothing);
  }, [onReady, onTitle]);
  return (
    <View
      ref={ref}
      collapsable={false}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[StyleSheet.absoluteFill, styles.page, { backgroundColor: colors.background }]}
    >
      <View ref={root} collapsable={false} style={[styles.fill, { paddingTop: insets.top, paddingLeft: insets.left, paddingRight: insets.right }]}>
        <FacingPanes
          panes={panes}
          first={(
            <View style={[styles.words, { paddingHorizontal: pageSide, paddingTop: readerHeaderHeight(stacksReaderHeader(layout, panes), sideRail) + readerPageTop(sideRail) }]}>
              <View ref={words} collapsable={false} onLayout={place} style={adaptiveFrameStyle(readingMeasure(layout, panes, margin))}>
                <DevotionalContent
                  day={day}
                  devotionalId={devotionalId}
                  dayNumber={day.dayNumber}
                  fontSize={fontSize}
                  bodyExtra={widePageExtra(readingPaneWidth(layout, panes))}
                  pageSide={pageSide}
                  onToggleBookmark={nothing}
                  onStayWithPassage={nothing}
                  onContentReady={ready}
                  reflectionPlacement="facing"
                  isBookmarked={isBookmarked}
                  layoutGeneration={1}
                  settled
                />
              </View>
            </View>
          )}
          second={<View />}
        />
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  page: { overflow: 'hidden' },
  fill: { flex: 1 },
  words: { flex: 1 },
});
