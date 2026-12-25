import { useCallback, useMemo } from 'react';
import { useAmbientPlayerScrollPadding } from '@/lib/ambient-sound-chrome';
import { StyleSheet, View } from 'react-native';
import { FlashList, type ListRenderItem } from '@shopify/flash-list';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StarIcon } from '@/components/icons';
import { WayBackRow } from '@/components/WayBackRow';
import { DaySky } from '@/components/light/DaySky';
import { StarTouch } from '@/components/light/StarTouch';
import { SkyPicture } from '@/components/light/SkyPicture';
import { AppText as Text } from '@/components/ui/AppText';
import { EmptyState } from '@/components/ui/EmptyState';
import { PressScale } from '@/components/ui/PressScale';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { Layer, Measure, Page, Spacing } from '@/constants/spacing';
import { Type, Typography } from '@/constants/typography';
import { useAdaptiveLayout } from '@/hooks/useAdaptiveLayout';
import { ADAPTIVE_GALLERY_MEASURE, adaptiveFrameStyle } from '@/lib/adaptive-layout';
import { useCalendarNow } from '@/hooks/useCalendarNow';
import { useCrossTabBack } from '@/hooks/useCrossTabBack';
import { Touch } from '@/lib/haptics';
import { SKY_HEIGHT, skyGeometry, touchSky, wideSkyHeight } from '@/lib/sky-figures';
import { smartQuotes } from '@/lib/smart-quotes';
import { starDay } from '@/lib/star-days';
import { useUnfoldStore } from '@/lib/store';
import { resolveStackRoute, type TabGroup } from '@/lib/tab-stack-routes';
import { useTheme } from '@/lib/theme';
import { drawingLine, picturesLine, yourSky, type DrawnPicture } from '@/lib/your-sky';

/** Room for one picture with air around it, on an iPad. */
const PICTURE_ROOM = 208;
/** Wide enough for a third picture in each row. */
const THREE_FROM = 600;

const named = (figure: DrawnPicture['figure']) => figure.name[0].toUpperCase() + figure.name.slice(1);

/** Every picture the reader's days have drawn, under the one they are drawing now. */
export default function YourSkyScreen({ hostTab }: { hostTab?: TabGroup } = {}) {
  const router = useRouter();
  const { handleBack } = useCrossTabBack();
  const { colors } = useTheme();
  const paddingBottom = useAmbientPlayerScrollPadding(100);
  // Beside the side rail the page is narrower than the window.
  const { availableWidth, availableHeight, isCompact } = useAdaptiveLayout();
  const width = Math.min(availableWidth, isCompact ? Measure.page : ADAPTIVE_GALLERY_MEASURE);
  // On an iPad the sky is a wide horizon, and the pictures under it still show.
  const skyHeight = isCompact ? SKY_HEIGHT : wideSkyHeight(width, availableHeight);
  const devotionals = useUnfoldStore((s) => s.devotionals);
  const currentDevotionalId = useUnfoldStore((s) => s.currentDevotionalId);
  const { drawn, different, drawing } = useMemo(() => yourSky(devotionals, currentDevotionalId), [devotionals, currentDevotionalId]);
  const now = useCalendarNow();
  const touchable = useMemo(() => {
    if (!drawing) return null;
    const next = drawing.kept.indexOf(false);
    return {
      ...touchSky(drawing.figure, drawing.kept.map((read, day) => read || day === next), false, skyGeometry(width, skyHeight).place),
      dayOf: (day: number) => starDay(drawing.series, day, now),
      onOpen: (day: number) => router.push({ pathname: resolveStackRoute(hostTab, 'reading'), params: { devotionalId: drawing.series.id, dayNumber: String(day) } }),
    };
  }, [drawing, hostTab, now, router, skyHeight, width]);
  const columns = isCompact ? (width >= THREE_FROM ? 3 : 2) : Math.max(3, Math.floor(width / PICTURE_ROOM));
  const picture = Math.floor((width - Page.gutter * 2) / columns) - Spacing['4'];

  const renderPicture = useCallback<ListRenderItem<DrawnPicture>>(({ item: { series, figure }, index }) => (
    <PressScale
      onPress={() => {
        Touch.tap();
        router.push({ pathname: resolveStackRoute(hostTab, 'series-detail'), params: { id: series.id, inSky: '1' } });
      }}
      accessibilityRole="button"
      accessibilityLabel={`${named(figure)}, drawn by ${series.title}`}
      accessibilityHint="Opens the series"
      // Not in rows, as stars never are.
      style={[styles.drawn, index % columns % 2 === 1 && styles.lower]}
    >
      <SkyPicture figure={figure} width={picture} still />
      <Text style={[styles.name, { color: colors.text }]}>{named(figure)}</Text>
      <Text numberOfLines={2} style={[styles.series, { color: colors.textMuted }]}>{smartQuotes(series.title)}</Text>
    </PressScale>
  ), [colors.text, colors.textMuted, columns, hostTab, picture, router]);

  const top = (
    <View>
      {drawing ? (
        <>
          <View style={styles.sky}>
            <DaySky
              width={width}
              height={skyHeight}
              figure={drawing.figure}
              kept={drawing.kept}
              next={drawing.kept.indexOf(false)}
              dawn="rests"
            />
            {touchable ? <StarTouch key={drawing.series.id} width={width} height={skyHeight} {...touchable} /> : null}
          </View>
          <View style={styles.words} accessible>
            <Text style={[styles.title, { color: colors.text }]}>{smartQuotes(drawing.series.title)}</Text>
            <Text style={[styles.line, { color: colors.textMuted }]}>{drawingLine(drawing.read, drawing.kept.length)}</Text>
          </View>
        </>
      ) : null}
      <View style={styles.backPage}><WayBackRow style={styles.back} /></View>
      {drawn.length > 0 ? <Text style={[styles.count, { color: colors.textMuted }]}>{picturesLine(different)}</Text> : null}
    </View>
  );

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.background }]} edges={['top', 'left', 'right']}>
      <View style={[styles.header, { maxWidth: width }]}>
        <ScreenHeader title="Your sky" onBack={handleBack} spansPages />
      </View>
      {drawing || drawn.length > 0 ? (
        <View style={[styles.screen, { width, alignSelf: 'center' }]}>
          <FlashList
            data={drawn}
            numColumns={columns}
            keyExtractor={({ series }) => series.id}
            renderItem={renderPicture}
            ListHeaderComponent={top}
            contentContainerStyle={{ paddingBottom }}
            showsVerticalScrollIndicator={false}
          />
        </View>
      ) : (
        <View style={styles.empty}>
          <EmptyState
            icon={StarIcon}
            title="No pictures yet"
            message="Each day you read lights a star. When a series is finished, its stars draw a picture that stays here."
            actionLabel="Go to Today"
            onAction={() => router.navigate('/(tabs)/(today)')}
          />
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  // What a star says may reach over the words below.
  sky: { zIndex: Layer.above },
  screen: { flex: 1 },
  header: { width: '100%', alignSelf: 'center' },
  empty: { flex: 1, justifyContent: 'center' },
  words: { alignItems: 'center', gap: Spacing['2'], paddingHorizontal: Page.gutter },
  title: { ...Type.block.title['2xl'], textAlign: 'center' },
  line: { ...Typography.bodyMd, textAlign: 'center' },
  backPage: adaptiveFrameStyle(Measure.page),
  back: { marginHorizontal: Page.gutter, marginTop: Spacing['6'] },
  count: { ...Type.block.text.footnote, textAlign: 'center', marginTop: Spacing['10'], marginBottom: Spacing['4'], paddingHorizontal: Page.gutter },
  drawn: { alignItems: 'center', paddingHorizontal: Spacing['2'], paddingBottom: Spacing['8'] },
  lower: { paddingTop: Spacing['10'] },
  name: { ...Type.block.title.lg, textAlign: 'center' },
  series: { ...Type.block.text.footnote, textAlign: 'center', marginTop: Spacing['1'] },
});
