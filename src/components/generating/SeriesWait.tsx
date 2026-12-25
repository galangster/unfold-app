import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FadeOut } from 'react-native-reanimated';
import { useCrowdsLand, usePathPage } from '@/components/series/land-page';
import { AnimatedText } from '@/components/ui/AnimatedText';
import { AppText as Text } from '@/components/ui/AppText';
import { Duration, Ease } from '@/constants/animations';
import { Measure, Page, Spacing } from '@/constants/spacing';
import { Type } from '@/constants/typography';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { Arrive } from '@/lib/arrive';
import { useTheme } from '@/lib/theme';
import { WaitingVerse } from './WaitingVerse';

/** What there is to read while a series is written, in the sky over the land: what is happening, how long it takes, and a passage to hold. */
export function SeriesWait({ line, news, about, passages }: {
  line: string;
  /** The line says something the reader is waiting to hear, so a screen reader says it. */
  news: boolean;
  about: string;
  passages: readonly { reference: string; text: string }[];
}) {
  const { colors } = useTheme();
  const { entering, exiting } = useAccessibleAnimation();
  const insets = useSafeAreaInsets();
  const sky = usePathPage().horizon - insets.top;
  const [tall, setTall] = useState(0);
  useCrowdsLand(tall > sky + Spacing[8]);

  return (
    <ScrollView contentContainerStyle={[styles.content, { minHeight: sky }]} onContentSizeChange={(_, height) => setTall(height)} alwaysBounceVertical={false} showsVerticalScrollIndicator={false} style={styles.fill}>
      <View style={styles.head}>
        {/* The time under it stays put between lines. */}
        <View style={styles.line}>
          <AnimatedText
            key={line}
            entering={entering(Arrive.tell(Duration.normal))}
            exiting={exiting(FadeOut.duration(Duration.slow).easing(Ease.out))}
            accessibilityLiveRegion={news ? 'polite' : 'none'}
            style={[styles.lineText, { color: colors.text }]}
          >
            {line}
          </AnimatedText>
        </View>
        {/* Outside the line above, so VoiceOver reads it once. */}
        <Text style={[styles.about, { color: colors.textMuted }]}>{about}</Text>
      </View>
      <View style={styles.verse}><WaitingVerse passages={passages} /></View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { alignItems: 'center', paddingTop: Spacing[6], paddingHorizontal: Page.gutter },
  head: { width: '100%', maxWidth: Measure.panel },
  line: { minHeight: 28, justifyContent: 'center', marginBottom: Spacing[2] },
  lineText: { ...Type.read.text.body, textAlign: 'center' },
  about: { ...Type.read.text.sm, textAlign: 'center' },
  verse: { flexGrow: 1, width: '100%', alignItems: 'center', justifyContent: 'center', paddingVertical: Spacing[6] },
});
