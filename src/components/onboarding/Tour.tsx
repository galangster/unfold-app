import { useEffect, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated from 'react-native-reanimated';
import { InkStroke } from '@/components/light/InkStroke';
import { LinesToCome, type LineToCome } from '@/components/light/LinesToCome';
import { SkyPicture } from '@/components/light/SkyPicture';
import { Unveil } from '@/components/light/Unveil';
import { AppText as Text } from '@/components/ui/AppText';
import { alpha } from '@/components/ui/utils/alpha';
import { beat } from '@/constants/animations';
import { Corner, Radius } from '@/constants/radius';
import { Spacing } from '@/constants/spacing';
import { Tint } from '@/constants/tint';
import { TextCap, Type, Typography } from '@/constants/typography';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { Arrive } from '@/lib/arrive';
import { TOUR_FIGURE } from '@/lib/sky-figures';
import { useTheme } from '@/lib/theme';

export interface TourPage {
  headline: string;
  body: string;
  /** The companion's own page draws the companion instead. */
  art?: 'reading' | 'stars' | 'bible';
}

/** What Unfold is, in as few pages as say it. The first reading waits behind them. */
export const TOUR_PAGES: readonly TourPage[] = [
  {
    headline: 'Written for you alone',
    body: 'Every reading starts from what you’ve told us and how your days are going. No one else gets the same one.',
    art: 'reading',
  },
  {
    headline: 'Every day lights a star',
    body: 'Over a series, your stars draw a picture from scripture. You find out which one on the last day.',
    art: 'stars',
  },
  {
    headline: 'The whole Bible, and your notes beside it',
    body: 'Open any passage in its chapter, mark the words that stay with you, and keep your notes with the verse.',
    art: 'bible',
  },
];

const ART_HEIGHT = 200;
const ART_WIDTH = 250;

const REFERENCE: LineToCome = { width: '34%', height: 9, accent: true };
const TITLE: readonly LineToCome[] = [{ width: '88%', height: 20, gap: Spacing['2'] }, { width: '62%', height: 20 }];
const WORDS: readonly LineToCome[] = [
  { width: '100%', height: 9, gap: Spacing['3'] },
  { width: '94%', height: 9, gap: Spacing['3'] },
  { width: '98%', height: 9, gap: Spacing['3'] },
  { width: '56%', height: 9 },
];

const VERSE = ['Your word is a lamp', 'to my feet and a light', 'to my path.'];

/** A reading on its way, with the reader's name already on it. */
export function NamedReading({ name, grows = false }: {
  name?: string;
  /** The name follows the reader's text size, where it isn't in a picture of a set height. */
  grows?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.reading}>
      <LinesToCome lines={[REFERENCE]} />
      {name ? (
        <Text numberOfLines={grows ? undefined : 2} maxFontSizeMultiplier={grows ? TextCap.app : TextCap.fixed} style={[styles.named, { color: colors.text }]}>{`A reading for ${name}`}</Text>
      ) : <LinesToCome lines={TITLE} />}
      <LinesToCome lines={WORDS} />
    </View>
  );
}

function MarkedLine({ words, line, drawn }: { words: string; line: number; drawn: boolean }) {
  const { colors } = useTheme();
  const [width, setWidth] = useState(0);
  return (
    <View onLayout={(event) => setWidth(event.nativeEvent.layout.width)} style={styles.marked}>
      {drawn && width > 0 ? (
        <InkStroke line={line} width={width} drawn style={StyleSheet.absoluteFill}>
          <View style={[styles.ink, { backgroundColor: alpha(colors.accent, Tint.ring) }]} />
        </InkStroke>
      ) : null}
      <Text maxFontSizeMultiplier={TextCap.fixed} style={[styles.verse, { color: colors.text }]}>{words}</Text>
    </View>
  );
}

/** A verse that is marked while the reader looks on. */
function MarkedVerse() {
  const { colors } = useTheme();
  const { reducedMotion } = useAccessibleAnimation();
  const [drawn, setDrawn] = useState(reducedMotion);
  useEffect(() => {
    if (drawn) return;
    const timer = setTimeout(() => setDrawn(true), beat(4));
    return () => clearTimeout(timer);
  }, [drawn]);
  return (
    <View>
      <Text maxFontSizeMultiplier={TextCap.fixed} style={[styles.reference, { color: colors.accent }]}>Psalm 119:105</Text>
      {VERSE.map((words, line) => <MarkedLine key={words} words={words} line={line} drawn={drawn} />)}
    </View>
  );
}

/** What a page of the tour shows over its words: the app's own parts, in small. */
export function TourArt({ art, name }: {
  art: TourPage['art'];
  /** The reader's name, once they have said it. */
  name?: string;
}) {
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.art}>
      {art === 'reading' ? <NamedReading name={name} /> : null}
      {art === 'stars' ? <SkyPicture figure={TOUR_FIGURE} width={ART_WIDTH} /> : null}
      {art === 'bible' ? <MarkedVerse /> : null}
    </View>
  );
}

export function TourWords({ headline, body }: Pick<TourPage, 'headline' | 'body'>) {
  const { colors } = useTheme();
  const { reducedMotion } = useAccessibleAnimation();
  const { fontScale } = useWindowDimensions();
  return (
    // Text that is already on screen keeps its old layout when the text size changes, so it starts over.
    <View key={fontScale} style={styles.words}>
      <Unveil text={headline} style={[styles.headline, { color: colors.text }]} maxFontSizeMultiplier={TextCap.app} />
      <Animated.View entering={reducedMotion ? undefined : Arrive.tell(beat(2))}>
        <Text style={[styles.body, { color: colors.textMuted }]}>{body}</Text>
      </Animated.View>
    </View>
  );
}

/** Where the reader is in the tour. */
export function TourDots({ at, count }: { at: number; count: number }) {
  const { colors } = useTheme();
  return (
    <View accessible accessibilityRole="text" accessibilityLabel={`Step ${at + 1} of ${count}`} style={styles.dots}>
      {Array.from({ length: count }, (_, index) => (
        <View key={index} style={[styles.dot, index === at && styles.here, { backgroundColor: index <= at ? colors.accent : colors.border }]} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  art: { width: ART_WIDTH, height: ART_HEIGHT, justifyContent: 'center' },
  reading: { gap: Spacing['4'] },
  named: { ...Type.block.title.headline },
  marked: { alignSelf: 'flex-start', paddingHorizontal: Spacing['1.5'] },
  ink: { flex: 1, marginVertical: Spacing['1'], borderRadius: Corner.badge },
  verse: { ...Type.read.title.headline },
  reference: { ...Type.line.text.footnote, marginLeft: Spacing['1.5'], marginBottom: Spacing['2'] },
  words: { gap: Spacing['3'], alignSelf: 'stretch' },
  headline: { ...Typography.onboardingHeadline },
  body: { ...Typography.bodyMd },
  dots: { flexDirection: 'row', alignItems: 'center', gap: Spacing['1.5'], marginTop: Spacing['3'], marginBottom: Spacing['6'] },
  dot: { width: 6, height: 6, borderRadius: Radius.full },
  here: { width: 20 },
});
