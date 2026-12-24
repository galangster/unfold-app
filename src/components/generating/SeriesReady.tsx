import { StyleSheet, ScrollView, View, useWindowDimensions } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DaySky } from '@/components/light/DaySky';
import { Unveil } from '@/components/light/Unveil';
import { AppText as Text } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Ease, Narrative, beat } from '@/constants/animations';
import { Measure, Page, Spacing } from '@/constants/spacing';
import { TextCap, Type, Typography } from '@/constants/typography';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { Arrive } from '@/lib/arrive';
import { seriesLengthPhrase } from '@/lib/series-length-copy';
import { skyFigureFor } from '@/lib/sky-figures';
import { smartQuotes } from '@/lib/smart-quotes';
import { useTheme } from '@/lib/theme';
import { skyHeight } from '@/lib/today-sky-frame';

/** The button under the words, with the space around it. */
const FOOT = 100;
/** Everything the reader has to see without scrolling, at the standard text size. */
const WORDS = 250;
/** With large text the sky gives way, down to this. */
const SHORTEST_SKY = 140;

interface SeriesReadyProps {
  seriesId: string | null;
  title: string;
  totalDays: number;
  firstDay?: { title: string; scriptureReference?: string };
  /** The reader has not finished a series yet, so the stars are new to them. */
  newToTheSky: boolean;
  onBegin: () => void;
  disabled?: boolean;
}

/**
 * A new series, before its first day is read: the sky it will fill, with only
 * the first star's place waiting, over what Day 1 is. Today shows the same sky.
 */
export function SeriesReady({ seriesId, title, totalDays, firstDay, newToTheSky, onBegin, disabled }: SeriesReadyProps) {
  const { colors } = useTheme();
  const { entering } = useAccessibleAnimation();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const room = window.height - insets.top - insets.bottom - FOOT;
  const textScale = Math.min(window.fontScale, TextCap.app);
  const height = Math.max(SHORTEST_SKY, Math.min(skyHeight(room), room - WORDS * textScale));

  return (
    <View style={[styles.page, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.content} alwaysBounceVertical={false} showsVerticalScrollIndicator={false}>
        <Animated.View entering={entering(FadeIn.duration(Narrative.sweep).easing(Ease.out))}>
          <DaySky
            width={window.width}
            height={height}
            above={insets.top}
            figure={skyFigureFor(seriesId ?? title)}
            kept={Array.from({ length: totalDays }, () => false)}
            next={0}
            dawn="waits"
          />
        </Animated.View>
        <View style={styles.words}>
          <Animated.View entering={entering(Arrive.tell(beat(1)))}>
            <Text style={[styles.length, { color: colors.textMuted }]}>Your {seriesLengthPhrase(totalDays)} series</Text>
          </Animated.View>
          <Unveil text={smartQuotes(title)} style={[styles.title, { color: colors.text }]} containerStyle={styles.titleWords} />
          {firstDay ? (
            <Animated.View entering={entering(Arrive.tell(beat(4)))} style={styles.first} accessible>
              <Text style={[styles.firstTitle, { color: colors.text }]}>Day 1: {smartQuotes(firstDay.title)}</Text>
              {firstDay.scriptureReference ? (
                <Text style={[styles.reference, { color: colors.textMuted }]}>{firstDay.scriptureReference}</Text>
              ) : null}
            </Animated.View>
          ) : null}
        </View>
        {newToTheSky && totalDays > 1 ? (
          <Animated.View entering={entering(Arrive.tell(beat(5)))} style={styles.stars}>
            <Text style={[styles.starsText, { color: colors.textMuted }]}>
              Each day you read lights a star. Together they draw a picture you’ll see on Day {totalDays}.
            </Text>
          </Animated.View>
        ) : null}
      </ScrollView>
      {/* There from the first moment, and outside the scroll view, so it never moves. */}
      <View style={[styles.foot, { paddingBottom: insets.bottom + Spacing['4'] }]}>
        <Button lit size="hero" haptic={false} label="Begin Day 1" onPress={onBegin} disabled={disabled} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  // Fills the page, so the line about the stars can stand at its foot.
  content: { flexGrow: 1 },
  words: { alignItems: 'center', width: '100%', maxWidth: Measure.card, alignSelf: 'center', paddingHorizontal: Page.gutter },
  length: { ...Typography.cardMeta, textAlign: 'center' },
  title: { ...Type.block.title['4xl'], textAlign: 'center' },
  titleWords: { marginTop: Spacing['3'], justifyContent: 'center' },
  first: { marginTop: Spacing['5'], alignItems: 'center', gap: Spacing['1'] },
  firstTitle: { ...Typography.bodyMd, textAlign: 'center' },
  reference: { ...Type.read.text.footnote, textAlign: 'center' },
  stars: { width: '100%', marginTop: 'auto', paddingTop: Spacing['5'], paddingHorizontal: Page.gutter, maxWidth: Measure.card, alignSelf: 'center' },
  starsText: { ...Type.read.text.sm, textAlign: 'center' },
  foot: { width: '100%', maxWidth: Measure.card, alignSelf: 'center', paddingHorizontal: Page.gutter, paddingTop: Spacing['5'] },
});
