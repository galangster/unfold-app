/**
 * CompanionPassageStart — a new chat opened from a passage: the way back, the
 * words in the reading font, and questions to ask about them.
 */
import { ScrollView, StyleSheet, View } from 'react-native';
import { useNavigation } from 'expo-router';
import Animated, { FadeIn, useReducedMotion } from 'react-native-reanimated';
import { AppText as Text } from '@/components/ui/AppText';
import { PressScale } from '@/components/ui/PressScale';
import { alpha } from '@/components/ui';
import { CaretLeftIcon, XIcon } from '@/components/icons';
import { FontFamily, FontSize, Leading } from '@/constants/fonts';
import { Corner } from '@/constants/radius';
import { Duration, Ease } from '@/constants/animations';
import { IconSize, PressOpacity, Spacing, IconWeight, Size, Stroke, Page } from '@/constants/spacing';
import { useTheme } from '@/lib/theme';
import { useReadingFont } from '@/lib/useReadingFont';
import {
  forgetPassageAskedAbout,
  passageOpening,
  PASSAGE_QUESTIONS,
  type AskedFrom,
  type AskedPassage,
} from '@/lib/ask-companion';
import { Touch } from '@/lib/haptics';
import { Tint } from '@/constants/tint';

/** A long selection is still one screen. The reader has just read it. */
const MAX_LINES = 6;

interface Props {
  passage: AskedPassage & { from: AskedFrom };
  onSend: (text: string) => void;
}

export function CompanionPassageStart({ passage, onSend }: Props) {
  const { colors } = useTheme();
  const reducedMotion = useReducedMotion();
  const readingFont = useReadingFont();
  // Naming the tab, with no screen, returns to it as the reader left it.
  const navigation = useNavigation<{ navigate: (tab: AskedFrom) => void }>();
  const { reference, text, translation, from } = passage;

  return (
    <Animated.View
      testID="companion-passage-start"
      entering={reducedMotion ? undefined : FadeIn.duration(Duration.normal).easing(Ease.out)}
      style={styles.fill}
    >
      <ScrollView
        style={styles.fill}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        <PressScale
          testID="companion-passage-back"
          activeOpacity={PressOpacity.default}
          onPress={() => {
            Touch.tap();
            navigation.navigate(from);
          }}
          accessibilityRole="button"
          style={styles.back}
        >
          <CaretLeftIcon size={IconSize.md} color={colors.textMuted} weight={IconWeight.base} />
          <Text style={[styles.backLabel, { color: colors.textMuted }]}>
            {from === '(bible)' ? 'Back to the Bible' : 'Back to your reading'}
          </Text>
        </PressScale>

        <View style={[styles.passage, { borderColor: alpha(colors.accent, Tint.ring) }]}>
          <Text numberOfLines={MAX_LINES} style={[styles.words, { fontFamily: readingFont.body, color: colors.text }]}>
            {text}
          </Text>
          <View style={styles.referenceRow}>
            <Text accessibilityRole="header" style={[styles.reference, { color: colors.accent }]}>
              {translation ? `${reference} · ${translation}` : reference}
            </Text>
            <PressScale
              testID="companion-passage-remove"
              activeOpacity={PressOpacity.default}
              onPress={() => {
                Touch.select();
                forgetPassageAskedAbout();
              }}
              accessibilityRole="button"
              accessibilityLabel={`Remove ${reference}`}
              accessibilityHint="Keeps this chat open for any question"
              style={styles.remove}
            >
              <XIcon size={IconSize.md} color={colors.textMuted} weight={IconWeight.base} />
            </PressScale>
          </View>
        </View>

        <View style={styles.questions}>
          {PASSAGE_QUESTIONS.map((question) => (
            <PressScale
              key={question}
              activeOpacity={PressOpacity.soft}
              onPress={() => {
                Touch.select();
                onSend(passageOpening(reference) + question);
              }}
              accessibilityRole="button"
              accessibilityLabel={question}
              accessibilityHint="Sends this to your companion"
              style={[styles.question, { backgroundColor: colors.inputBackground, borderColor: colors.border }]}
            >
              <Text style={[styles.questionLabel, { color: colors.text }]}>{question}</Text>
            </PressScale>
          ))}
        </View>
      </ScrollView>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: {
    flexGrow: 1,
    paddingHorizontal: Page.gutter,
    paddingBottom: Spacing['6'],
  },
  back: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: Spacing['1'],
    minHeight: Size.touch,
    marginBottom: Spacing['2'],
  },
  backLabel: { fontFamily: FontFamily.ui, fontSize: FontSize.sm, lineHeight: Leading[20] },
  passage: {
    paddingTop: Spacing['4'],
    borderTopWidth: Stroke.hair,
    borderBottomWidth: Stroke.hair,
  },
  words: { fontSize: FontSize.lg, lineHeight: Leading[28] },
  referenceRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  reference: { flexShrink: 1, fontFamily: FontFamily.uiMedium, fontSize: FontSize.sm, lineHeight: Leading[20] },
  remove: { width: Size.touch, height: Size.touch, alignItems: 'flex-end', justifyContent: 'center' },
  questions: { marginTop: Spacing['6'], gap: Spacing['2.5'] },
  question: {
    justifyContent: 'center',
    minHeight: Size.touch,
    borderWidth: Stroke.line,
    borderRadius: Corner.card,
    paddingHorizontal: Spacing['4'],
    paddingVertical: Spacing['3.5'],
  },
  questionLabel: { fontFamily: FontFamily.body, fontSize: FontSize.subhead, lineHeight: Leading[22] },
});
