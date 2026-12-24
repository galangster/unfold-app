import { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { FadeOut } from 'react-native-reanimated';
import { AppText as Text } from '@/components/ui/AppText';
import { beat, Duration, Ease } from '@/constants/animations';
import { FEELINGS_TRANSLATION, FEELINGS_TRANSLATION_ID } from '@/constants/feelings';
import { Measure, Spacing } from '@/constants/spacing';
import { Type } from '@/constants/typography';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { useScreenReaderEnabled } from '@/hooks/useScreenReaderEnabled';
import { Arrive } from '@/lib/arrive';
import { labelReference } from '@/lib/bible-translations';
import { useTheme } from '@/lib/theme';

/** Long enough to read a passage three times over, slowly. */
const HOLD_MS = 40_000;

/** Scripture to hold while a series is written. One passage gives way to the next. */
export function WaitingVerse({ passages }: { passages: readonly { reference: string; text: string }[] }) {
  const { colors } = useTheme();
  const { entering, exiting } = useAccessibleAnimation();
  const listening = useScreenReaderEnabled();
  const [index, setIndex] = useState(0);

  useEffect(() => {
    // A passage that left while VoiceOver was on it would take the reader's place with it.
    if (listening || passages.length < 2) return;
    const timer = setInterval(() => setIndex((shown) => (shown + 1) % passages.length), HOLD_MS);
    return () => clearInterval(timer);
  }, [passages.length, listening]);

  const passage = passages[index];
  if (!passage) return null;
  return (
    <Animated.View
      key={passage.reference}
      entering={entering(Arrive.linger(beat(4)))}
      exiting={exiting(FadeOut.duration(Duration.slow).easing(Ease.out))}
      style={styles.passage}
      accessible
      accessibilityLabel={`${passage.text} ${passage.reference}, ${FEELINGS_TRANSLATION}`}
    >
      <Text style={[Type.read.title.headline, styles.words, { color: colors.text }]}>{passage.text}</Text>
      <Text style={[Type.read.text.footnote, styles.words, { color: colors.textMuted }]}>
        {labelReference(passage.reference, FEELINGS_TRANSLATION_ID)}
      </Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  passage: { width: '100%', maxWidth: Measure.panel, alignItems: 'center', gap: Spacing['3'] },
  words: { textAlign: 'center' },
});
