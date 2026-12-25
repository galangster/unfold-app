import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated from 'react-native-reanimated';
import { TouchLight, useTouchLight } from '@/components/light/TouchLight';
import { Unveil } from '@/components/light/Unveil';
import { CaretRightIcon } from '@/components/icons';
import { AppText as Text } from '@/components/ui/AppText';
import { PressFade } from '@/components/ui/PressFade';
import { Delay } from '@/constants/animations';
import { IconSize, IconWeight, Page, Size, Spacing } from '@/constants/spacing';
import { TextCap, Type, Typography } from '@/constants/typography';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { Arrive } from '@/lib/arrive';
import { useTheme } from '@/lib/theme';
import { RuledPage } from './RuledPage';

const EMPTY_LINES = 3;
/** With nothing under it, the page is longer. */
const LONG_PAGE = 7;
const MOST_LINES = 4;

interface OpenPageProps {
  /** "Wednesday evening" */
  when: string;
  /** What the empty page asks. */
  prompt: string;
  /** Opens the writing the prompt asks for. */
  onAnswer: () => void;
  answerLabel: string;
  /** The reader's words, once the page has some. */
  words: string;
  /** Nothing older is shown under it. */
  alone?: boolean;
  /** Other parts of the page stand still around it, so its light keeps inside. */
  contained?: boolean;
  /** Opens the whole page for writing. */
  onWrite: () => void;
  writeLabel: string;
  /** "Day 5 of 14 · Isaiah 43:1" */
  day?: string;
  /** The question that is still open on a page that has words. */
  next?: { question: string; count: string; onPress: () => void } | null;
}

/**
 * The page the Journal opens on. Empty, it asks one thing and a caret waits
 * under it. Written, it shows the reader their own first lines.
 */
export function OpenPage({ when, prompt, onAnswer, answerLabel, words, alone, contained, onWrite, writeLabel, day, next }: OpenPageProps) {
  const { colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  const { state: touchState, touch } = useTouchLight();
  const line = Math.round(styles.large.lineHeight * Math.min(fontScale, TextCap.display));
  const { reducedMotion } = useAccessibleAnimation();
  const written = words.length > 0;

  return (
    <View style={styles.page}>
      <PressFade
        {...touch}
        onPress={written ? onWrite : onAnswer}
        accessibilityRole="button"
        accessibilityLabel={written ? writeLabel : answerLabel}
        accessibilityValue={written ? { text: words } : undefined}
        accessibilityHint="Opens the page to write on"
        testID="journal-open-page"
        style={styles.sheet}
      >
        <TouchLight state={touchState} />
        <View pointerEvents="none">
          <Text style={[styles.quiet, { color: colors.textMuted }]}>{when}</Text>
          {written ? (
            <RuledPage line={line} lines={MOST_LINES} contained={contained}>
              <Animated.View entering={reducedMotion ? undefined : Arrive.tell(Delay.md)}>
                <Text style={[styles.large, { color: colors.text }]} numberOfLines={MOST_LINES} maxFontSizeMultiplier={TextCap.display}>
                  {words}
                </Text>
              </Animated.View>
            </RuledPage>
          ) : (
            <>
              <Unveil text={prompt} style={[styles.large, { color: colors.text }]} maxFontSizeMultiplier={TextCap.display} />
              <RuledPage line={line} lines={alone ? LONG_PAGE : EMPTY_LINES} contained={contained} />
            </>
          )}
        </View>
      </PressFade>

      {written && day ? <Text style={[styles.meta, styles.day, { color: colors.textMuted }]}>{day}</Text> : null}
      {written && next ? (
        <PressFade
          onPress={next.onPress}
          accessibilityRole="button"
          accessibilityLabel={`Answer: ${next.question}`}
          accessibilityHint="Opens the questions for this day"
          style={styles.row}
        >
          <View style={styles.rowText}>
            <Text style={[styles.question, { color: colors.text }]} numberOfLines={2}>{next.question}</Text>
            <Text style={[styles.meta, { color: colors.textMuted }]}>{next.count}</Text>
          </View>
          <CaretRightIcon size={IconSize.md} color={colors.textMuted} weight={IconWeight.base} />
        </PressFade>
      ) : null}

      {!written && day ? (
          <PressFade onPress={onWrite} accessibilityRole="button" accessibilityLabel={writeLabel} accessibilityHint="Opens an empty page for this day" style={styles.row}>
            <Text style={[styles.meta, styles.rowText, { color: colors.textMuted }]}>{day}</Text>
            <Text style={[styles.free, { color: colors.accent }]}>Write freely</Text>
          </PressFade>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { paddingBottom: Spacing['2'] },
  sheet: { paddingHorizontal: Page.gutter, paddingTop: Spacing['5'], paddingBottom: Spacing['4'] },
  quiet: { ...Type.block.text.sm, marginBottom: Spacing['3'] },
  large: { ...Type.block.title.headline },
  row: { minHeight: Size.touch, paddingHorizontal: Page.gutter, paddingVertical: Spacing['3'], flexDirection: 'row', alignItems: 'center', gap: Spacing['3'] },
  rowText: { flex: 1, gap: Spacing['1'] },
  question: { ...Type.read.text.base },
  meta: { ...Typography.cardMeta },
  day: { paddingHorizontal: Page.gutter, paddingBottom: Spacing['2'] },
  free: { ...Type.line.medium.sm },
});
