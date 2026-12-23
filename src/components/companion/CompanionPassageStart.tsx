/**
 * CompanionPassageStart — a new chat opened from a passage: the way back, the
 * words in the reading font, and questions to ask about them.
 */
import { ScrollView, StyleSheet, View } from 'react-native';
import { useNavigation } from 'expo-router';
import * as Haptics from 'expo-haptics';
import Animated, { FadeIn, useReducedMotion } from 'react-native-reanimated';
import { AppText as Text } from '@/components/ui/AppText';
import { PressScale } from '@/components/ui/PressScale';
import { alpha } from '@/components/ui';
import { CaretLeftIcon, XIcon } from '@/components/icons';
import { FontFamily, FontSize, Leading } from '@/constants/fonts';
import { Radius } from '@/constants/radius';
import { Duration, Ease } from '@/constants/animations';
import { IconSize, PressOpacity, Spacing } from '@/constants/spacing';
import { useTheme } from '@/lib/theme';
import { useReadingFont } from '@/lib/useReadingFont';
import {
  forgetPassageAskedAbout,
  passageOpening,
  PASSAGE_QUESTIONS,
  type AskedFrom,
  type AskedPassage,
} from '@/lib/ask-companion';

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
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            navigation.navigate(from);
          }}
          accessibilityRole="button"
          style={styles.back}
        >
          <CaretLeftIcon size={IconSize.md} color={colors.textMuted} weight="light" />
          <Text style={[styles.backLabel, { color: colors.textMuted }]}>
            {from === '(bible)' ? 'Back to the Bible' : 'Back to your reading'}
          </Text>
        </PressScale>

        <View style={[styles.passage, { borderColor: alpha(colors.accent, 0.3) }]}>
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
                Haptics.selectionAsync();
                forgetPassageAskedAbout();
              }}
              accessibilityRole="button"
              accessibilityLabel={`Remove ${reference}`}
              accessibilityHint="Keeps this chat open for any question"
              style={styles.remove}
            >
              <XIcon size={IconSize.md} color={colors.textMuted} weight="light" />
            </PressScale>
          </View>
        </View>

        <View style={styles.questions}>
          {PASSAGE_QUESTIONS.map((question) => (
            <PressScale
              key={question}
              activeOpacity={PressOpacity.soft}
              onPress={() => {
                Haptics.selectionAsync();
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
    paddingHorizontal: Spacing['6'],
    paddingBottom: Spacing['6'],
  },
  back: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: Spacing['1'],
    minHeight: 44,
    marginBottom: Spacing['2'],
  },
  backLabel: { fontFamily: FontFamily.ui, fontSize: FontSize.sm, lineHeight: Leading[20] },
  passage: {
    paddingTop: Spacing['4'],
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  words: { fontSize: FontSize.lg, lineHeight: Leading[28] },
  referenceRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  reference: { flexShrink: 1, fontFamily: FontFamily.uiMedium, fontSize: FontSize.sm, lineHeight: Leading[20] },
  remove: { width: 44, height: 44, alignItems: 'flex-end', justifyContent: 'center' },
  questions: { marginTop: Spacing['6'], gap: Spacing['2.5'] },
  question: {
    justifyContent: 'center',
    minHeight: 44,
    borderWidth: 1,
    borderRadius: Radius.card,
    paddingHorizontal: Spacing['4'],
    paddingVertical: Spacing['3.5'],
  },
  questionLabel: { fontFamily: FontFamily.body, fontSize: FontSize.subhead, lineHeight: Leading[22] },
});
