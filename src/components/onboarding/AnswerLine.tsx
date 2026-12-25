import { useEffect, useRef } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { LightWords } from '@/components/light/LightWords';
import { AppText as Text } from '@/components/ui/AppText';
import { beat } from '@/constants/animations';
import { Spacing } from '@/constants/spacing';
import { Type } from '@/constants/typography';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { verseAt, type AnswerVerse } from '@/lib/answer-verses';
import { Arrive } from '@/lib/arrive';
import { useTheme } from '@/lib/theme';

const SAID_AFTER_MS = 1500;

/** The words of the verse that has just lit for an answer, under that answer. */
export function AnswerLine({ verse, typed = '' }: {
  verse: AnswerVerse | undefined;
  /** What the reader is writing. The verse lights with its first letter, and is said once they pause. */
  typed?: string;
}) {
  const { colors } = useTheme();
  const { reducedMotion } = useAccessibleAnimation();
  const reference = verse && verseAt(verse.n)?.reference;
  const spoken = verse && reference ? `${verse.says} ${reference}` : '';
  // An iPhone has no live regions, so it is told, but not over the letters being typed.
  // A line that was here already is not said again.
  const said = useRef(spoken);
  useEffect(() => {
    if (spoken === said.current) return;
    const timer = setTimeout(() => {
      said.current = spoken;
      if (spoken && Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(spoken);
    }, SAID_AFTER_MS);
    return () => clearTimeout(timer);
  }, [spoken, typed]);
  if (!verse || !reference) return null;
  return (
    <View key={verse.n} style={styles.line} accessible accessibilityLabel={spoken} accessibilityLiveRegion="polite">
      <LightWords text={`“${verse.says}”`} delay={beat(1)} style={styles.says} />
      <Animated.View entering={reducedMotion ? undefined : Arrive.soft(beat(5))}>
        <Text style={[styles.reference, { color: colors.accent }]}>{reference}</Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  line: { marginTop: Spacing['6'], gap: Spacing['1.5'] },
  says: { ...Type.read.text.base },
  reference: { ...Type.line.text.footnote },
});
