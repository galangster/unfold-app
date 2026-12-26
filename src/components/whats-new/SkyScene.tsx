import { useCallback, useMemo } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SkyPicture } from '@/components/light/SkyPicture';
import { LibrarySky } from '@/components/library/LibrarySky';
import { alpha } from '@/components/ui';
import { Spacing } from '@/constants/spacing';
import { filterShelf } from '@/lib/bookshelf';
import { Touch } from '@/lib/haptics';
import { librarySeries, librarySkyGeometry, type LibrarySeries } from '@/lib/library-sky';
import { TOUR_FIGURE } from '@/lib/sky-figures';
import { smartQuotes } from '@/lib/smart-quotes';
import { useUnfoldStore } from '@/lib/store';
import { useTheme } from '@/lib/theme';
import { useSceneSound, type SceneProps } from './scene';

const PICTURE = 300;

/** The reader's own sky. A picture says which series drew it. Without a series yet, the tour's picture stands there. */
export function SkyScene({ area, onSay }: SceneProps) {
  const devotionals = useUnfoldStore((state) => state.devotionals);
  const currentId = useUnfoldStore((state) => state.currentDevotionalId);
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  useSceneSound('mirrorBack');
  const items = useMemo(() => filterShelf(devotionals, 'all', '')
    .map((series) => librarySeries(series, currentId))
    .sort((a, b) => Number(b.current) - Number(a.current)), [currentId, devotionals]);
  const tell = useCallback(({ series, state, drew }: LibrarySeries) => {
    Touch.lit();
    onSay({ title: smartQuotes(series.title), line: drew ? `${state}. Its days drew ${drew[0].toLowerCase()}${drew.slice(1)}.` : `${state}.` });
  }, [onSay]);
  const { height } = librarySkyGeometry(area.width, area.height);
  return (
    <View style={[styles.area, { left: area.x, top: area.y, width: area.width, height: area.height }]}>
      {items.length ? (
        <View style={{ marginVertical: Math.min(0, (area.height - height) / 2) }}>
          <LibrarySky items={items} width={area.width} room={area.height} onOpen={tell} onOptions={tell} />
        </View>
      ) : <SkyPicture figure={TOUR_FIGURE} width={Math.min(PICTURE, area.width)} />}
      {/* Beside the words of an open folding phone the sky goes out softly instead of ending in a line. */}
      {area.x + area.width < width
        ? <LinearGradient pointerEvents="none" start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} colors={[alpha(colors.background, 0), colors.background]} style={styles.edge} />
        : null}
    </View>
  );
}

const styles = StyleSheet.create({
  area: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  edge: { position: 'absolute', top: 0, bottom: 0, right: 0, width: Spacing['32'] },
});
