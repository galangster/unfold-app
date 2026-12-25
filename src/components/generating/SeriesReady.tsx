import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Unveil } from '@/components/light/Unveil';
import { useCrowdsLand, usePathFootLane, usePathPage } from '@/components/series/land-page';
import { AppText as Text } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Narrative, beat } from '@/constants/animations';
import { Measure, Page, Spacing } from '@/constants/spacing';
import { Type, Typography } from '@/constants/typography';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { Arrive } from '@/lib/arrive';
import { seriesLengthPhrase } from '@/lib/series-length-copy';
import { smartQuotes } from '@/lib/smart-quotes';
import { useTheme } from '@/lib/theme';

/** The morning is well on its way before the title comes into it. */
const SUNRISE = Narrative.sweep;
/** A title up to this many letters stands on one line at the largest size. */
const SHORT = 14;
/** Where the sun stands, over the horizon. */
const SUN = 76;

interface SeriesReadyProps {
  title: string;
  totalDays: number;
  firstDay?: { title: string; scriptureReference?: string };
  /** The reader has not finished a series yet, so the stars are new to them. */
  newToTheSky: boolean;
  onBegin: () => void;
  disabled?: boolean;
}

/** A new series, before its first day is read: its name in the sky of its first morning, over the days the light has walked. */
export function SeriesReady({ title, totalDays, firstDay, newToTheSky, onBegin, disabled }: SeriesReadyProps) {
  const { colors } = useTheme();
  const { entering } = useAccessibleAnimation();
  const insets = useSafeAreaInsets();
  const lane = usePathFootLane();
  const page = usePathPage();
  const sky = page.horizon - insets.top - SUN * page.scale;
  const [tall, setTall] = useState(0);
  useCrowdsLand(tall > sky + SUN);

  return (
    <View style={[styles.page, { paddingTop: insets.top }]}>
      <ScrollView onContentSizeChange={(_, height) => setTall(height)} contentContainerStyle={{ minHeight: sky }} alwaysBounceVertical={false} showsVerticalScrollIndicator={false} style={styles.page}>
        <View style={styles.words}>
          <Animated.View entering={entering(Arrive.linger(SUNRISE))}>
            <Text style={[styles.length, { color: colors.textMuted }]}>Your {seriesLengthPhrase(totalDays)} series</Text>
          </Animated.View>
          <Unveil stands after={SUNRISE + beat(2)} text={smartQuotes(title)} style={[title.length > SHORT ? styles.long : styles.title, { color: colors.text }]} containerStyle={styles.titleWords} />
        </View>
      </ScrollView>
      {/* Outside the scroll view, so it never moves. It can be pressed from the first moment, while what the wait had here is still going. */}
      <View style={[lane, { paddingBottom: insets.bottom + Spacing[4] }]}>
        {firstDay ? (
          <Animated.View entering={entering(Arrive.linger(SUNRISE + beat(6)))} style={styles.first} accessible>
            <Text style={[styles.firstTitle, { color: colors.text }]}>Day 1: {smartQuotes(firstDay.title)}</Text>
            {firstDay.scriptureReference ? (
              <Text style={[styles.note, { color: colors.textMuted }]}>{firstDay.scriptureReference}</Text>
            ) : null}
          </Animated.View>
        ) : null}
        <Animated.View entering={entering(Arrive.linger(Narrative.reveal))}>
          <Button lit size="hero" haptic="medium" label="Begin Day 1" onPress={onBegin} disabled={disabled} />
        </Animated.View>
        {newToTheSky && totalDays > 1 ? (
          <Animated.View entering={entering(Arrive.linger(SUNRISE + beat(8)))} style={styles.stars}>
            <Text style={[styles.note, { color: colors.textMuted }]}>Each day you read lights a star. On Day {totalDays} they draw a picture.</Text>
          </Animated.View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  words: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', width: '100%', maxWidth: Measure.card, alignSelf: 'center', paddingHorizontal: Page.gutter, paddingTop: Spacing[6] },
  length: { ...Typography.cardMeta, textAlign: 'center' },
  title: { ...Type.block.title['5xl'], textAlign: 'center' },
  long: { ...Type.block.title['4xl'], textAlign: 'center' },
  titleWords: { marginTop: Spacing[3], justifyContent: 'center' },
  first: { alignItems: 'center', gap: Spacing[1], marginBottom: Spacing[5] },
  firstTitle: { ...Typography.bodyMd, textAlign: 'center' },
  note: { ...Type.read.text.footnote, textAlign: 'center' },
  stars: { marginTop: Spacing[3] },
});
