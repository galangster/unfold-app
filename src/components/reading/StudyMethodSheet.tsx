/**
 * What the day's way to study is, on a card over the reading: how deep it
 * goes, what it is, three steps, and what it suits. The words are in
 * `constants/bible-study-methods`. A swipe to either side puts it away.
 */

import { useCallback, useEffect, useMemo } from 'react';
import { CloseButton } from '@/components/ui/CloseButton';
import { View, StyleSheet, ScrollView, Modal } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { PressFade } from '@/components/ui/PressFade';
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
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Duration, Ease } from '@/constants/animations';
import { Type, Typography } from '@/constants/typography';
import { Spacing, PressOpacity, Page, Stroke, Layer } from '@/constants/spacing';
import { useTheme } from '@/lib/theme';
import { Corner, Radius } from '@/constants/radius';
import { BIBLE_STUDY_METHODS, type BibleStudyMethod } from '@/constants/bible-study-methods';
import { Fixed } from '@/constants/colors';
import { alpha } from '@/components/ui/utils/alpha';
import { shouldSwipeAway } from '@/components/ui/swipe-motion';
import { elevated } from '@/constants/shadows';
import { Tint } from '@/constants/tint';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface StudyMethodSheetProps {
  methodId?: string;
  visible: boolean;
  onClose: () => void;
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

const LEVELS = {
  easy: { dots: 1, label: 'Easy to begin' },
  deeper: { dots: 2, label: 'Goes deeper' },
  deepest: { dots: 3, label: 'Goes deepest' },
} as const;

function LevelDots({ level }: { level: BibleStudyMethod['level'] }) {
  const { colors } = useTheme();
  const { dots, label } = LEVELS[level];

  return (
    <View style={smStyles.dotsRow}>
      {[1, 2, 3].map((i) => (
        <View
          key={i}
          style={[
            smStyles.dot,
            {
              backgroundColor: i <= dots ? colors.accent : alpha(colors.textMuted, Tint.firm),
            },
          ]}
        />
      ))}
      <Text style={[smStyles.levelLabel, { color: colors.textMuted }]}>{label}</Text>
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

  if (!method) return null;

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
          <PressFade
            surface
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
            adaptiveSafeGutterStyle(insets.left + Page.gutter, insets.right + Page.gutter),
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
              <CloseButton onPress={handleClose} accessibilityLabel="Close study method" style={smStyles.closeButton} />

              <ScrollView
                showsVerticalScrollIndicator={false}
                bounces={false}
                contentContainerStyle={smStyles.scrollContent}
              >
                {/* Method name */}
                <Text accessibilityRole="header" style={[smStyles.methodTitle, { color: colors.text }]}>
                  {method.name}
                </Text>

                <LevelDots level={method.level} />

                <Text style={[smStyles.about, { color: isDark ? colors.text : colors.textMuted }]}>
                  {method.about}
                </Text>

                <View style={[smStyles.divider, { backgroundColor: alpha(colors.border, Tint.whisper) }]} />

                <Text accessibilityRole="header" style={[smStyles.sectionLabel, { color: colors.text }]}>
                  How it works
                </Text>

                <View style={smStyles.stepsList}>
                  {method.steps.map((step, i) => (
                    <NumberedStep
                      key={step}
                      index={i}
                      text={step}
                      textColor={colors.text}
                      accentColor={colors.accent}
                    />
                  ))}
                </View>

                <Text style={[smStyles.goodFor, { color: colors.textMuted }]}>
                  {`Good for ${method.goodFor}.`}
                </Text>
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
  },
  card: {
    borderRadius: Corner.cardLead,
    overflow: 'hidden',
  },
  closeButton: { position: 'absolute', top: Spacing['2'], right: Spacing['2'], zIndex: Layer.bar },
  scrollContent: {
    paddingHorizontal: Spacing['7'],
    paddingTop: Spacing['7'],
    paddingBottom: Spacing['8'],
  },
  methodTitle: {
    ...Type.line.title.xl,
    marginBottom: Spacing['2.5'],
    paddingRight: Spacing['8'],
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing['1.5'],
    marginBottom: Spacing['4'],
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: Radius.full,
  },
  levelLabel: {
    ...Type.line.text.xs,
    marginLeft: Spacing['1.5'],
  },
  about: {
    ...Type.read.text.subhead,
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
  stepsList: {
    gap: Spacing['3'],
  },
  goodFor: {
    ...Type.block.text.sm,
    marginTop: Spacing['5'],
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
    ...Type.line.strong.micro,
  },
  stepText: {
    ...Type.block.text.sm,
    flex: 1,
  },
});
