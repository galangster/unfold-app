import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { LightWords } from '@/components/light/LightWords';
import type { WordsArea } from '@/components/light/VerseLights';
import { AppText as Text } from '@/components/ui/AppText';
import { Ease, Narrative, beat } from '@/constants/animations';
import { Measure, Spacing } from '@/constants/spacing';
import { Type, Typography } from '@/constants/typography';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { useTheme } from '@/lib/theme';
import type { SceneWords } from './scene';

/**
 * A title and a line that come up into the light, with room kept for both from
 * the start. What someone finds in the scene stands in their place for a while.
 */
export function ChapterWords({ title, gold, line, over, tallest, onPlace, onTall, onArrive }: {
  title: string;
  gold?: string;
  line: string;
  over?: SceneWords | null;
  /** They scroll past this height. */
  tallest: number;
  /** Where they stand in the window. */
  onPlace?: (area: WordsArea) => void;
  /** How tall the chapter's own words are, whatever stands in their place. */
  onTall?: (height: number) => void;
  onArrive?: () => void;
}) {
  const { colors } = useTheme();
  const { reducedMotion } = useAccessibleAnimation();
  const [said, setSaid] = useState(false);
  const [last, setLast] = useState<SceneWords | null>(null);
  const [tall, setTall] = useState({ own: 0, over: 0 });
  const turned = useSharedValue(0);
  const block = useRef<View>(null);

  useEffect(() => {
    if (over) {
      setLast(over);
      AccessibilityInfo.announceForAccessibility(`${over.title}. ${over.line}`);
    }
    turned.value = withTiming(over ? 1 : 0, { duration: reducedMotion ? 0 : Narrative.linger, easing: Ease.loop });
  }, [over, reducedMotion, turned]);
  // The one is gone before the other comes, so they never lie over each other.
  const own = useAnimatedStyle(() => ({ opacity: Math.max(0, 1 - turned.value * 2) }));
  const found = useAnimatedStyle(() => ({ opacity: Math.max(0, turned.value * 2 - 1) }));

  return (
    <ScrollView style={[styles.scroll, { maxHeight: tallest }]} contentContainerStyle={{ minHeight: Math.max(tall.own, over ? tall.over : 0) }} showsVerticalScrollIndicator={false} bounces={false}>
      <View
        ref={block}
        collapsable={false}
        onLayout={() => block.current?.measureInWindow((x, y, width, height) => {
          if (Number.isFinite(y) && width > 0) onPlace?.({ x, y, width, height });
        })}
      >
        <Animated.View
          style={[styles.words, own]}
          onLayout={({ nativeEvent: { layout } }) => {
            setTall((was) => ({ ...was, own: Math.ceil(layout.height) }));
            onTall?.(Math.min(tallest, Math.ceil(layout.height)));
          }}
          accessibilityElementsHidden={!!over}
          importantForAccessibility={over ? 'no-hide-descendants' : 'auto'}
        >
          <LightWords header text={title} gold={gold} delay={beat(3)} onArrive={() => { setSaid(true); onArrive?.(); }} style={[styles.title, { color: colors.text }]} />
          {said
            ? <LightWords text={line} color={colors.textMuted} style={styles.line} />
            : <Text accessible={false} style={[styles.line, styles.waiting]}>{line}</Text>}
        </Animated.View>
        <Animated.View
          style={[styles.words, styles.over, found]}
          onLayout={({ nativeEvent: { layout } }) => setTall((was) => ({ ...was, over: Math.ceil(layout.height) }))}
          pointerEvents="none"
          accessibilityElementsHidden={!over}
          importantForAccessibility={over ? 'auto' : 'no-hide-descendants'}
        >
          <Text style={[styles.found, { color: colors.accent }]}>{last?.title}</Text>
          <Text style={[styles.line, { color: colors.text }]}>{last?.line}</Text>
        </Animated.View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 0 },
  words: { alignItems: 'center', gap: Spacing['3'] },
  over: { position: 'absolute', top: 0, left: 0, right: 0 },
  title: { ...Typography.onboardingHeadline, textAlign: 'center', maxWidth: Measure.action },
  found: { ...Type.block.title.xl, textAlign: 'center', maxWidth: Measure.action },
  line: { ...Type.block.text.body, textAlign: 'center', maxWidth: Measure.action },
  waiting: { opacity: 0 },
});
