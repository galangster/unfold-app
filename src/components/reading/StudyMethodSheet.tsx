/**
 * StudyMethodSheet — Opaque popover showing study method details.
 *
 * Fades in as a centered card with X close button.
 * Displays method name, difficulty, description, "What to Expect",
 * and a "How This Method Works" section derived from promptModifier.
 * Supports horizontal swipe to dismiss.
 */

import { useCallback, useEffect, useMemo } from 'react';
import { View, StyleSheet, TouchableOpacity, ScrollView, Modal } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { useAdaptiveLayout } from '@/hooks/useAdaptiveLayout';
import {
  adaptiveFrameStyle,
  adaptiveSafeGutterStyle,
  adaptiveViewportMaxHeight,
  swipeDismissTranslate,
} from '@/lib/adaptive-layout';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  runOnJS,
  useReducedMotion,
} from 'react-native-reanimated';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import { XIcon } from '@/components/icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FontFamily, FontSize, Tracking, Leading } from '@/constants/fonts';
import { Duration, Ease } from '@/constants/animations';
import { Typography } from '@/constants/typography';
import { Spacing, PressOpacity, IconSize, IconWeight, Page, Stroke } from '@/constants/spacing';
import { useTheme } from '@/lib/theme';
import { Corner, Radius } from '@/constants/radius';
import { BIBLE_STUDY_METHODS, type BibleStudyMethodCard } from '@/constants/bible-study-methods';
import { getScripturePractice } from '@/constants/scripture-practices';
import { isScripturePracticeEnabled } from '@/lib/scripture-practice-feature';
import { Fixed } from '@/constants/colors';
import { alpha } from '@/components/ui/utils/alpha';
import { shouldSwipeAway } from '@/components/ui/swipe-motion';
import { PressScale } from '@/components/ui/PressScale';
import { elevated } from '@/constants/shadows';
import { Tint } from '@/constants/tint';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------


// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface StudyMethodSheetProps {
  methodId?: string;
  visible: boolean;
  onClose: () => void;
}

// ---------------------------------------------------------------------------
// promptModifier → user-facing content
// ---------------------------------------------------------------------------

interface MethodGuide {
  /** Short label like "Guided" or "Contemplative" */
  style: string;
  /** Plain-language summary of the approach */
  summary: string;
  /** Numbered steps extracted from the prompt modifier */
  steps: string[];
}

/**
 * Parse a promptModifier (written for AI) into user-facing guide content.
 * Extracts bullet/numbered items as steps, and classifies the method style.
 */
function parseMethodGuide(method: BibleStudyMethodCard): MethodGuide {
  const practice = isScripturePracticeEnabled() ? getScripturePractice(method.id) : null;
  if (practice) {
    return { style: 'Scripture practice', summary: practice.intro, steps: practice.steps.map((step) => step.prompt) };
  }
  const text = method.promptModifier;

  // --- Classify style ---
  const lowerText = text.toLowerCase();
  let style = 'Guided';
  if (
    lowerText.includes('contemplat') ||
    lowerText.includes('silence') ||
    lowerText.includes('breath') ||
    lowerText.includes('rest in')
  ) {
    style = 'Contemplative';
  } else if (
    lowerText.includes('narrative') ||
    lowerText.includes('story') ||
    lowerText.includes('retell') ||
    lowerText.includes('scene')
  ) {
    style = 'Narrative';
  } else if (
    lowerText.includes('journal') ||
    lowerText.includes('writing') ||
    lowerText.includes('write')
  ) {
    style = 'Interactive';
  } else if (
    lowerText.includes('discover') ||
    lowerText.includes('detective') ||
    lowerText.includes('observe')
  ) {
    style = 'Discovery';
  } else if (
    lowerText.includes('analyze') ||
    lowerText.includes('analysis') ||
    lowerText.includes('structure') ||
    lowerText.includes('literary')
  ) {
    style = 'Analytical';
  }

  // --- Extract steps ---
  // Look for numbered items (1. 2. 3.) or bullet items (- text)
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);

  const steps: string[] = [];
  for (const line of lines) {
    // Skip the first header line (e.g. "STUDY METHOD: EXPOSITORY")
    if (line.startsWith('STUDY METHOD:')) continue;

    // Numbered step: "1. LECTIO: ..." or "1. Address..."
    const numberedMatch = line.match(/^\d+\.\s*(.+)/);
    if (numberedMatch) {
      let step = numberedMatch[1];
      // Clean up AI-facing language
      step = step
        .replace(/^([A-Z]+):\s*/, (_, label) => `${label[0]}${label.slice(1).toLowerCase()}: `)
        .replace(/["']/g, '')
        .replace(/\bthe reader\b/gi, 'you')
        .replace(/\bthe reader's\b/gi, 'your')
        .replace(/Guide the reader/gi, 'You are guided');
      steps.push(step);
      continue;
    }

    // Bullet item: "- Surface what the original audience..."
    const bulletMatch = line.match(/^-\s+(.+)/);
    if (bulletMatch) {
      let step = bulletMatch[1];
      step = step
        .replace(/["']/g, '')
        .replace(/\bthe reader\b/gi, 'you')
        .replace(/\bthe reader's\b/gi, 'your')
        .replace(/Guide the reader/gi, 'You are guided');
      steps.push(step);
      continue;
    }
  }

  // --- Build summary ---
  // Take the first non-header, non-list sentence as a summary
  let summary = '';
  for (const line of lines) {
    if (line.startsWith('STUDY METHOD:')) continue;
    if (line.startsWith('-') || /^\d+\./.test(line)) continue;
    // Clean up AI directives into user-facing language
    const cleaned = line
      .replace(/\bthe reader\b/gi, 'you')
      .replace(/\bthe reader's\b/gi, 'your')
      .replace(/Guide the reader/gi, 'You are guided')
      .replace(/\bShould feel\b/gi, 'will feel');
    if (cleaned.length > 20) {
      summary = cleaned;
      break;
    }
  }

  // Fallback summary from method description
  if (!summary) {
    summary = method.description;
  }

  return { style, summary, steps: steps.slice(0, 6) };
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

function DifficultyDots({ difficulty }: { difficulty: BibleStudyMethodCard['difficulty'] }) {
  const { colors } = useTheme();
  const level = difficulty === 'accessible' ? 1 : difficulty === 'intermediate' ? 2 : 3;

  return (
    <View style={smStyles.dotsRow}>
      {[1, 2, 3].map((i) => (
        <View
          key={i}
          style={[
            smStyles.dot,
            {
              backgroundColor: i <= level ? colors.accent : alpha(colors.textMuted, Tint.firm),
            },
          ]}
        />
      ))}
      <Text style={[smStyles.difficultyLabel, { color: colors.textMuted }]}>
        {difficulty}
      </Text>
    </View>
  );
}

function timeEstimate(difficulty: BibleStudyMethodCard['difficulty']): string {
  switch (difficulty) {
    case 'accessible':
      return '5-10 minutes';
    case 'intermediate':
      return '10-20 minutes';
    case 'advanced':
      return '20-30 minutes';
  }
}

function formatGenres(genres: string[]): string {
  const display = genres
    .filter((g) => g !== 'any' && g !== 'cross_genre')
    .slice(0, 3)
    .map((g) => g.replace(/_/g, ' '));

  if (display.length === 0) return 'any passage type';
  if (display.length === 1) return `${display[0]} passages`;
  if (display.length === 2) return `${display[0]} and ${display[1]} passages`;
  return `${display[0]}, ${display[1]}, and ${display[2]} passages`;
}

function BulletItem({
  text,
  color,
  bulletColor,
}: {
  text: string;
  color: string;
  bulletColor: string;
}) {
  return (
    <View style={smStyles.bulletRow}>
      <View style={[smStyles.bullet, { backgroundColor: bulletColor }]} />
      <Text style={[smStyles.bulletText, { color }]}>{text}</Text>
    </View>
  );
}

function NumberedStep({
  index,
  text,
  textColor,
  accentColor,
}: {
  index: number;
  text: string;
  textColor: string;
  accentColor: string;
}) {
  return (
    <View style={smStyles.numberedRow}>
      <View style={[smStyles.stepNumber, { backgroundColor: alpha(accentColor, Tint.soft) }]}>
        <Text style={[smStyles.stepNumberText, { color: accentColor }]}>{index + 1}</Text>
      </View>
      <Text style={[smStyles.stepText, { color: textColor }]}>{text}</Text>
    </View>
  );
}

function StyleBadge({ style, accentColor }: { style: string; accentColor: string }) {
  return (
    <View style={[smStyles.styleBadge, { backgroundColor: alpha(accentColor, Tint.soft) }]}>
      <Text style={[smStyles.styleBadgeText, { color: accentColor }]}>{style}</Text>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export function StudyMethodSheet({ methodId, visible, onClose }: StudyMethodSheetProps) {
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const adaptiveLayout = useAdaptiveLayout();
  const sheetFrameStyle = adaptiveFrameStyle(adaptiveLayout.sheetMaxWidth);
  const sheetMaxHeight = adaptiveViewportMaxHeight(adaptiveLayout.height, 0.85);
  const dismissDistance = swipeDismissTranslate(adaptiveLayout.width, 1);

  const method = methodId ? BIBLE_STUDY_METHODS[methodId] : undefined;
  const guide = useMemo(() => (method ? parseMethodGuide(method) : null), [method]);

  const reducedMotion = useReducedMotion();
  const enterMs = reducedMotion ? 0 : Duration.normal;
  const dismissMs = reducedMotion ? 0 : Duration.fast;

  // --- Fade/scale animation ---
  const opacity = useSharedValue(0);
  const scale = useSharedValue(0.95);

  // --- Horizontal swipe ---
  const translateX = useSharedValue(0);

  useEffect(() => {
    if (visible) {
      translateX.value = 0;
      opacity.value = withTiming(1, { duration: enterMs, easing: Ease.out });
      scale.value = withTiming(1, { duration: enterMs, easing: Ease.out });
    }
  }, [enterMs, visible, opacity, scale, translateX]);

  const handleClose = useCallback(() => {
    opacity.value = withTiming(0, { duration: dismissMs, easing: Ease.out });
    scale.value = withTiming(0.95, { duration: dismissMs, easing: Ease.out }, () => {
      runOnJS(onClose)();
    });
  }, [dismissMs, onClose, opacity, scale]);

  const dismissWithSwipe = useCallback(
    (direction: number) => {
      'worklet';
      const target = direction > 0 ? dismissDistance : -dismissDistance;
      translateX.value = withTiming(target, { duration: dismissMs, easing: Ease.out });
      opacity.value = withTiming(0, { duration: dismissMs, easing: Ease.out }, () => {
        runOnJS(onClose)();
      });
    },
    [dismissDistance, dismissMs, onClose, opacity, translateX],
  );

  // --- Gesture: horizontal pan to dismiss ---
  const panGesture = useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetX([-20, 20])
        .failOffsetY([-10, 10])
        .onUpdate((e) => {
          translateX.value = e.translationX;
        })
        .onEnd((e) => {
          if (shouldSwipeAway(e.translationX, e.velocityX)) {
            dismissWithSwipe(e.translationX);
          } else {
            translateX.value = withTiming(0, { duration: dismissMs, easing: Ease.out });
          }
        }),
    [dismissMs, dismissWithSwipe, translateX],
  );

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
  }));

  const cardStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ scale: scale.value }, { translateX: translateX.value }],
  }));

  if (!method || !guide) return null;

  const cardBg = colors.backgroundElevated;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={handleClose}
    >
      <GestureHandlerRootView style={StyleSheet.absoluteFill}>
        {/* Backdrop */}
        <Animated.View style={[smStyles.backdrop, backdropStyle]}>
          <TouchableOpacity
            style={StyleSheet.absoluteFill}
            activeOpacity={PressOpacity.none}
            onPress={handleClose}
            accessible={false}
          />
        </Animated.View>

        {/* Card */}
        <View
          style={[
            smStyles.cardContainer,
            adaptiveSafeGutterStyle(insets.left, insets.right),
            { paddingTop: insets.top + Spacing['10'], paddingBottom: insets.bottom + Spacing['5'] },
          ]}
          pointerEvents="box-none"
        >
          <GestureDetector gesture={panGesture}>
            <Animated.View
              style={[
                smStyles.card,
                sheetFrameStyle,
                { backgroundColor: cardBg, maxHeight: sheetMaxHeight },
                elevated('lg', isDark),
                cardStyle,
              ]}
              accessibilityViewIsModal
              onAccessibilityEscape={handleClose}
            >
              {/* Close button */}
              <PressScale
                style={[
                  smStyles.closeButton,
                  { backgroundColor: colors.buttonBackground },
                ]}
                onPress={handleClose}
                activeOpacity={PressOpacity.default}
                hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                accessibilityRole="button"
                accessibilityLabel="Close study method"
              >
                <XIcon
                  size={IconSize.sm}
                  color={colors.textMuted}
                  weight={IconWeight.small}
                />
              </PressScale>

              <ScrollView
                showsVerticalScrollIndicator={false}
                bounces={false}
                contentContainerStyle={smStyles.scrollContent}
              >
                {/* Method name */}
                <Text accessibilityRole="header" style={[smStyles.methodTitle, { color: colors.text }]}>
                  {method.name}
                </Text>

                {/* Difficulty + style badge row */}
                <View style={smStyles.metaRow}>
                  <DifficultyDots difficulty={method.difficulty} />
                  <StyleBadge style={guide.style} accentColor={colors.accent} />
                </View>

                {/* Description */}
                <Text style={[smStyles.description, { color: isDark ? colors.text : colors.textMuted }]}>
                  {method.description}
                </Text>

                {/* Divider */}
                <View style={[smStyles.divider, { backgroundColor: alpha(colors.border, Tint.whisper) }]} />

                {/* What to Expect */}
                <Text accessibilityRole="header" style={[smStyles.sectionLabel, { color: colors.text }]}>
                  What to expect
                </Text>

                <View style={smStyles.bulletList}>
                  <BulletItem
                    text={`About ${timeEstimate(method.difficulty)} of focused reading`}
                    color={colors.text}
                    bulletColor={colors.accent}
                  />
                  <BulletItem
                    text={`Best for ${formatGenres(method.idealGenres)}`}
                    color={colors.text}
                    bulletColor={colors.accent}
                  />
                  <BulletItem
                    text={method.emotionalTexture}
                    color={colors.text}
                    bulletColor={colors.accent}
                  />
                </View>

                {/* How This Method Works */}
                {guide.steps.length > 0 && (
                  <>
                    <View
                      style={[smStyles.divider, { backgroundColor: alpha(colors.border, Tint.whisper), marginTop: Spacing[5] }]}
                    />

                    <Text accessibilityRole="header" style={[smStyles.sectionLabel, { color: colors.text }]}>
                      How this method works
                    </Text>

                    {guide.summary ? (
                      <Text style={[smStyles.guideSummary, { color: isDark ? colors.text : colors.textMuted }]}>
                        {guide.summary}
                      </Text>
                    ) : null}

                    <View style={smStyles.stepsList}>
                      {guide.steps.map((step, i) => (
                        <NumberedStep
                          key={i}
                          index={i}
                          text={step}
                          textColor={colors.text}
                          accentColor={colors.accent}
                        />
                      ))}
                    </View>
                  </>
                )}
              </ScrollView>
            </Animated.View>
          </GestureDetector>
        </View>
      </GestureHandlerRootView>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------

const smStyles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: Fixed.scrimStrong,
  },
  cardContainer: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: Page.gutter,
  },
  card: {
    borderRadius: Corner.cardLead,
    overflow: 'hidden',
  },
  closeButton: {
    position: 'absolute',
    top: 16,
    right: 16,
    width: 28,
    height: 28,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },
  scrollContent: {
    paddingHorizontal: Spacing['7'],
    paddingTop: Spacing['7'],
    paddingBottom: Spacing['8'],
  },
  methodTitle: {
    fontFamily: FontFamily.display,
    fontSize: FontSize.xl,
    marginBottom: Spacing['2.5'],
    paddingRight: Spacing['8'],
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing['4'],
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing['1.5'],
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: Radius.full,
  },
  difficultyLabel: {
    fontFamily: FontFamily.ui,
    fontSize: FontSize.xs,
    textTransform: 'capitalize',
    marginLeft: Spacing['1.5'],
  },
  styleBadge: {
    paddingHorizontal: Spacing['2.5'],
    paddingVertical: Spacing[1],
    borderRadius: Corner.chipCell,
  },
  styleBadgeText: {
    fontFamily: FontFamily.uiMedium,
    fontSize: FontSize.micro,
    letterSpacing: Tracking.wide,
  },
  description: {
    fontFamily: FontFamily.body,
    fontSize: FontSize.subhead,
    lineHeight: Leading[24],
    marginBottom: Spacing['5'],
  },
  divider: {
    height: Stroke.hair,
    marginBottom: Spacing['5'],
  },
  sectionLabel: {
    ...Typography.sectionHeader,
    marginBottom: Spacing['3.5'],
  },
  bulletList: {
    gap: Spacing['2.5'],
  },
  bulletRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing['2.5'],
  },
  bullet: {
    width: 5,
    height: 5,
    borderRadius: Radius.full,
    marginTop: Spacing[2],
  },
  bulletText: {
    fontFamily: FontFamily.body,
    fontSize: FontSize.sm,
    lineHeight: Leading[20],
    flex: 1,
  },
  guideSummary: {
    fontFamily: FontFamily.body,
    fontSize: FontSize.sm,
    lineHeight: Leading[22],
    marginBottom: Spacing['4'],
  },
  stepsList: {
    gap: Spacing['3'],
  },
  numberedRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing['3'],
  },
  stepNumber: {
    minWidth: 22,
    minHeight: 22,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: Spacing.px,
  },
  stepNumberText: {
    fontFamily: FontFamily.uiSemiBold,
    fontSize: FontSize.micro,
  },
  stepText: {
    fontFamily: FontFamily.body,
    fontSize: FontSize.sm,
    lineHeight: Leading[20],
    flex: 1,
  },
});
