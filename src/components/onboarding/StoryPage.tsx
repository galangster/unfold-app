import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Platform, ScrollView, StyleSheet, View, useWindowDimensions, type LayoutChangeEvent } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LightWords } from '@/components/light/LightWords';
import type { WordsArea } from '@/components/light/VerseLights';
import { AppText as Text } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Ease, Narrative, beat } from '@/constants/animations';
import { Measure, Page, Spacing } from '@/constants/spacing';
import { Type, Typography } from '@/constants/typography';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import type { BibleVerse } from '@/lib/answer-verses';
import { useTheme } from '@/lib/theme';
import { AppearsWhen } from './AppearsWhen';

/** Room for a long verse, so nothing moves when one takes the words' place. */
const WORDS_ROOM = 212;
/** How long a verse stays (ms): long enough to be read twice without hurry. */
export const readFor = (text: string) => Math.max(7000, 3200 + text.length * 85);

/**
 * One page of the story at the start: words under the field of lights, and the
 * way on. The field above them stays free for a finger, and a verse that is
 * touched takes the words' place for a while.
 */
export function StoryPage({ headline, gold, line, verse, onVerseOver, onAnother, onWords, onContinue, label = 'Continue' }: {
  headline: string;
  /** The word of the headline that is said in gold. */
  gold?: string;
  line?: string;
  /** The verse a finger has just found. */
  verse?: BibleVerse | null;
  onVerseOver?: () => void;
  /** Reads out another verse, for VoiceOver, which can't feel its way over a field. */
  onAnother?: () => void;
  /** Where the words stand in the window. */
  onWords: (area: WordsArea) => void;
  onContinue: () => void;
  label?: string;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const { reducedMotion } = useAccessibleAnimation();
  const [saidHeadline, setSaidHeadline] = useState(false);
  // The verse stays drawn while it goes.
  const [last, setLast] = useState<BibleVerse | null>(null);
  /** How tall the verse is: in large text a long one needs more than the words it takes the place of. */
  const [tall, setTall] = useState(0);
  const [roomForVerse, setRoomForVerse] = useState(false);
  const turned = useSharedValue(0);
  const block = useRef<View>(null);

  const place = useCallback((_: LayoutChangeEvent) => {
    block.current?.measureInWindow((x, y, width, tall) => {
      if (Number.isFinite(y) && width > 0) onWords({ x, y, width, height: tall });
    });
  }, [onWords]);

  useEffect(() => {
    if (verse) setLast(verse);
    turned.value = withTiming(verse ? 1 : 0, { duration: reducedMotion ? 0 : Narrative.linger, easing: Ease.loop });
    if (!verse) return;
    AccessibilityInfo.announceForAccessibility(`${verse.reference}. ${verse.text}`);
    const over = setTimeout(() => onVerseOver?.(), readFor(verse.text));
    return () => clearTimeout(over);
  }, [onVerseOver, reducedMotion, turned, verse]);

  const hasVerse = !!verse;
  // The room changes in the dark between the two, so neither is seen to jump.
  useEffect(() => {
    const between = setTimeout(() => setRoomForVerse(hasVerse), reducedMotion ? 0 : Narrative.linger / 2);
    return () => clearTimeout(between);
  }, [hasVerse, reducedMotion]);

  // The one is gone before the other comes, so they never lie over each other.
  const story = useAnimatedStyle(() => ({ opacity: Math.max(0, 1 - turned.value * 2) }));
  const scripture = useAnimatedStyle(() => ({ opacity: Math.max(0, turned.value * 2 - 1) }));

  return (
    <View style={styles.page} pointerEvents="box-none">
      <View style={styles.free} pointerEvents={onAnother ? 'box-none' : 'none'}>
        {onAnother ? (
          <View
            accessible
            accessibilityRole="button"
            accessibilityLabel="A field of lights, one for each verse of the Bible"
            accessibilityHint="Reads one of them"
            accessibilityActions={Platform.OS === 'android' ? [{ name: 'activate' }] : undefined}
            onAccessibilityTap={onAnother}
            onAccessibilityAction={onAnother}
            pointerEvents="none"
            style={StyleSheet.absoluteFill}
          />
        ) : null}
      </View>
      <ScrollView style={[styles.scroll, { maxHeight: height * 0.5 }]} contentContainerStyle={styles.words} showsVerticalScrollIndicator={false} bounces={false}>
        <View ref={block} onLayout={place} collapsable={false} style={roomForVerse ? { minHeight: tall } : undefined}>
          <Animated.View style={story} accessibilityElementsHidden={!!verse} importantForAccessibility={verse ? 'no-hide-descendants' : 'auto'}>
            <LightWords header text={headline} gold={gold} delay={beat(5)} onArrive={() => setSaidHeadline(true)} style={[styles.headline, { color: colors.text }]} />
            {line ? (
              <View style={styles.line}>
                {saidHeadline
                  ? <LightWords text={line} color={colors.textMuted} style={styles.lineText} />
                  : <Text style={[styles.lineText, styles.waiting]} accessible={false}>{line}</Text>}
              </View>
            ) : null}
          </Animated.View>
          <Animated.View style={[styles.verse, scripture]} onLayout={({ nativeEvent }) => setTall(Math.ceil(nativeEvent.layout.height))} pointerEvents="none" accessibilityElementsHidden={!verse} importantForAccessibility={verse ? 'auto' : 'no-hide-descendants'}>
            <Text style={[styles.reference, { color: colors.accent }]}>{last?.reference}</Text>
            <Text style={[styles.scripture, { color: colors.text }]}>{last?.text}</Text>
          </Animated.View>
        </View>
      </ScrollView>
      <View style={[styles.action, { paddingBottom: Math.max(insets.bottom, Spacing['4']) }]} pointerEvents={saidHeadline ? 'auto' : 'none'}>
        <AppearsWhen ready={saidHeadline}>
          <Button size="lg" fullWidth label={label} haptic={false} onPress={onContinue} />
        </AppearsWhen>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  free: { flex: 1 },
  scroll: { flexGrow: 0 },
  words: { minHeight: WORDS_ROOM, paddingHorizontal: Page.gutter, alignItems: 'center' },
  headline: { ...Typography.displayLg, textAlign: 'center', maxWidth: Measure.action },
  line: { marginTop: Spacing['3'], alignItems: 'center' },
  lineText: { ...Type.block.text.body, textAlign: 'center', maxWidth: Measure.caption },
  waiting: { opacity: 0 },
  verse: { position: 'absolute', top: 0, left: 0, right: 0, alignItems: 'center', gap: Spacing['3'] },
  reference: { ...Type.line.text.footnote },
  scripture: { ...Type.read.text.base, textAlign: 'center', maxWidth: Measure.action },
  action: { alignSelf: 'center', width: '100%', maxWidth: Measure.dialog, paddingHorizontal: Page.gutter, paddingTop: Spacing['5'] },
});
