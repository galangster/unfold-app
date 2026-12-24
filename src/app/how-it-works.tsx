import { Arrive, Leave } from '@/lib/arrive';
import { AnimatedText } from '@/components/ui/AnimatedText';
import { PressFade } from '@/components/ui/PressFade';
import { useState, useEffect, useCallback, useMemo, memo } from 'react';
import {
  View,
  StyleSheet,
  ScrollView,
  useWindowDimensions,
} from 'react-native';
import { LightFigure, useCameFrom, type LightFigureName } from '@/components/light/LightFigure';
import { AppText as Text } from '@/components/ui/AppText';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PAGE_FRAME } from '@/lib/adaptive-layout';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withDelay,
  runOnJS,
} from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { CaretLeftIcon } from '@/components/icons';
import { PressScale } from '@/components/ui/PressScale';
import { ALL_METHOD_IDS } from '@/constants/bible-study-methods';
import { Tracking } from '@/constants/fonts';
import { TextCap, Type, Typography } from '@/constants/typography';
import { Radius } from '@/constants/radius';
import { Spacing, IconSize, PressOpacity, IconWeight, Size, Page, Reach } from '@/constants/spacing';
import { Ease, Narrative, beat, Delay } from '@/constants/animations';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { DarkColors, createThemedColors } from '@/constants/colors';
import { AlwaysDarkTheme } from '@/lib/theme';
import { Button } from '@/components/ui/Button';
import { useUnfoldStore, ACCENT_THEMES } from '@/lib/store';
import { Touch } from '@/lib/haptics';

// ─── Page data ───────────────────────────────────────────────────

export interface FeatureCard {
  headline: string;
  body: string;
  /** The companion's own card draws the companion instead. */
  figure?: LightFigureName;
}

/** Room for the longest page's words, so the figure stands at one height while its lights move to the next page. */
export const WORDS_ROOM = 156;

export const FEATURE_PAGES: FeatureCard[] = [
  {
    headline: 'Made for no one else',
    body: 'Every word shaped by your story, your struggles, where you are right now. No one in the world will have the same experience as you.',
    figure: 'you',
  },
  {
    headline: 'Personal daily check-ins',
    body: "Your answers today shape tomorrow's Word.",
    figure: 'heart',
  },
  {
    headline: 'Build a rhythm',
    body: 'Streaks that matter. A gentle push to show up, even when it\u2019s hard.',
    figure: 'week',
  },
  {
    headline: `${ALL_METHOD_IDS.length} Bible study methods`,
    body: 'Lectio Divina. SOAP. Ignatian reflection. Character studies. Parables. Pick the approach that fits how you learn.',
    figure: 'ways',
  },
  {
    headline: 'A full Bible reader',
    body: 'Every book, chapter, and verse. Tap any scripture in your devotional to read it in context.',
    figure: 'book',
  },
  {
    headline: 'A real note-taking suite',
    body: 'Rich-text journal with folders, favorites, and scripture linking. Your thoughts stay with the verses that sparked them.',
    figure: 'writing',
  },
  {
    headline: 'Everything in one place',
    body: 'Bible. Devotionals. Notes. No more switching between three apps to do your quiet time.',
    figure: 'sun',
  },
];

// ─── Animated text reveal ─────────────────────────────────────────

export const EASE_TEXT = Ease.out;

export function FeatureRevealWord({ word, delay, color, style, reducedMotion = false }: { word: string; delay: number; color: string; style: any; reducedMotion?: boolean }) {
  const opacity = useSharedValue(reducedMotion ? 1 : 0);
  const translateY = useSharedValue(reducedMotion ? 0 : 14);

  useEffect(() => {
    if (reducedMotion) {
      opacity.value = 1;
      translateY.value = 0;
      return;
    }
    opacity.value = 0;
    translateY.value = 14;
    opacity.value = withDelay(delay, withTiming(1, { duration: Narrative.settle, easing: EASE_TEXT }));
    translateY.value = withDelay(delay, withTiming(0, { duration: Narrative.settle, easing: EASE_TEXT }));
  }, [delay, opacity, reducedMotion, translateY]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }],
  }));

  return (
    <Animated.Text maxFontSizeMultiplier={TextCap.app} accessible={false} importantForAccessibility="no" style={[style, { color }, animStyle]}>
      {word}{' '}
    </Animated.Text>
  );
}

export const AnimatedHeadline = memo(function AnimatedHeadline({ text, color, pageKey, reducedMotion = false }: { text: string; color: string; pageKey: number; reducedMotion?: boolean }) {
  const words = useMemo(() => text.split(' '), [text]);

  return (
    <View
      accessible
      accessibilityRole="header"
      accessibilityLabel={text}
      style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-start' }}
    >
      {words.map((word, i) => (
        <FeatureRevealWord
          key={`${pageKey}-${i}`}
          word={word}
          delay={beat(1) + i * Delay.sm}
          color={color}
          reducedMotion={reducedMotion}
          style={{
            ...Type.block.title.headline,
            letterSpacing: Tracking.snug,
          }}
        />
      ))}
    </View>
  );
});

export function AnimatedBody({ text, color, pageKey, reducedMotion = false }: { text: string; color: string; pageKey: number; reducedMotion?: boolean }) {
  const opacity = useSharedValue(reducedMotion ? 1 : 0);
  const translateY = useSharedValue(reducedMotion ? 0 : 10);
  const wordCount = text.split(' ').length;
  // Body fades in after all headline words have revealed
  const bodyDelay = beat(1) + wordCount * 70 + beat(1);

  useEffect(() => {
    if (reducedMotion) {
      opacity.value = 1;
      translateY.value = 0;
      return;
    }
    opacity.value = 0;
    translateY.value = 10;
    opacity.value = withDelay(bodyDelay, withTiming(1, { duration: Narrative.settle, easing: EASE_TEXT }));
    translateY.value = withDelay(bodyDelay, withTiming(0, { duration: Narrative.settle, easing: EASE_TEXT }));
  }, [bodyDelay, opacity, pageKey, reducedMotion, translateY]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }],
  }));

  return (
    <AnimatedText
      style={[
        {
          ...Typography.bodyMd,
          color,
          textAlign: 'left',
        },
        animStyle,
      ]}
    >
      {text}
    </AnimatedText>
  );
}

// ─── Main screen ─────────────────────────────────────────────────

/** Dark in every theme, so the shared button on it takes the dark theme's gold too. */
export default function HowItWorksScreen() {
  return (
    <AlwaysDarkTheme>
      <HowItWorksPages />
    </AlwaysDarkTheme>
  );
}

function HowItWorksPages() {
  const router = useRouter();
  const { fontScale } = useWindowDimensions();
  const { reducedMotion } = useAccessibleAnimation();
  const accentThemeId = useUnfoldStore((s) => s.user?.accentTheme ?? 'gold');

  const colors = useMemo(() => {
    const accentTheme = ACCENT_THEMES.find((t) => t.id === accentThemeId);
    const accent = accentTheme ? accentTheme.dark : DarkColors.accent;
    return createThemedColors(DarkColors, accent);
  }, [accentThemeId]);

  const [currentPage, setCurrentPage] = useState(0);

  const isLastPage = currentPage === FEATURE_PAGES.length - 1;

  const navigateToOnboarding = useCallback(() => {
    Touch.press();
    router.replace('/onboarding');
  }, [router]);

  // Last page uses the Continue button like all other pages (no auto-advance)

  const handleSkip = useCallback(() => {
    Touch.tap();
    router.replace('/onboarding');
  }, [router]);

  const handleContinue = useCallback(() => {
    Touch.tap();
    if (isLastPage) {
      navigateToOnboarding();
    } else {
      setCurrentPage((p) => p + 1);
    }
  }, [isLastPage, navigateToOnboarding]);

  // Swipe left/right to navigate pages (gesture handler — no scroll API needed)
  const handleSwipeLeft = useCallback(() => {
    Touch.tap();
    setCurrentPage((p) => Math.min(p + 1, FEATURE_PAGES.length - 1));
  }, []);

  const handleSwipeRight = useCallback(() => {
    Touch.tap();
    setCurrentPage((p) => Math.max(p - 1, 0));
  }, []);

  const swipeGesture = Gesture.Pan()
    .activeOffsetX([-30, 30])
    .failOffsetY([-15, 15])
    .onEnd((e) => {
      'worklet';
      if (e.translationX < -50) {
        runOnJS(handleSwipeLeft)();
      } else if (e.translationX > 50) {
        runOnJS(handleSwipeRight)();
      }
    });

  const safePage = Math.min(currentPage, FEATURE_PAGES.length - 1);
  const page = FEATURE_PAGES[safePage];
  const cameFrom = useCameFrom(safePage);

  return (
    // This tour is dark in every theme, so it paints its own ground. Without it a
    // light phone shows the near-white copy on cream.
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom', 'left', 'right']}>
        {/* Header */}
        <View style={[PAGE_FRAME, { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: Spacing['4'], paddingTop: Spacing['2'], minHeight: Size.touch }]}>
          {currentPage > 0 ? (
            <PressScale
              activeOpacity={PressOpacity.default}
              onPress={handleSwipeRight}
              hitSlop={Reach.base}
              style={{ width: Size.medium, height: Size.medium, justifyContent: 'center', alignItems: 'center' }}
              accessibilityLabel="Go back"
              accessibilityRole="button"
            >
              <CaretLeftIcon size={IconSize['2xl']} color={colors.textMuted} weight={IconWeight.base} />
            </PressScale>
          ) : (
            <View style={{ width: Size.medium, height: Size.medium }} />
          )}
          <PressFade
            onPress={handleSkip}
            accessibilityRole="button"
            accessibilityLabel="Skip introduction"
            style={{ minWidth: Size.touch, minHeight: Size.touch, alignItems: 'center', justifyContent: 'center' }}
          >
            <Text key={`skip-font-${fontScale}`} style={{ ...Type.line.medium.subhead, color: colors.textMuted }}>
              Skip
            </Text>
          </PressFade>
        </View>

        {/* Swipeable pages — state-driven (no scroll API, guaranteed to work) */}
        <GestureDetector gesture={swipeGesture}>
          <View style={{ flex: 1 }}>
            <Animated.View
              key={currentPage}
              entering={reducedMotion ? undefined : Arrive.soft()}
              exiting={reducedMotion ? undefined : Leave.quick()}
              style={StyleSheet.absoluteFill}
            >
              <ScrollView style={{ flex: 1 }} contentContainerStyle={[PAGE_FRAME, { flexGrow: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: Page.gutter, paddingVertical: Spacing['6'] }]}>
                <View style={{ alignItems: 'center', gap: Spacing[9], alignSelf: 'stretch' }}>
                  {page.figure ? <LightFigure name={page.figure} from={cameFrom === undefined ? undefined : FEATURE_PAGES[cameFrom].figure} accent={colors.accent} /> : null}

                  <View style={{ gap: Spacing[3], alignSelf: 'stretch', minHeight: WORDS_ROOM }}>
                    <AnimatedHeadline
                      key={`feature-headline-${fontScale}`}
                      text={page.headline}
                      color={colors.text}
                      pageKey={currentPage}
                      reducedMotion={reducedMotion}
                    />

                    <AnimatedBody
                      key={`feature-body-${fontScale}`}
                      text={page.body}
                      color={colors.textMuted}
                      pageKey={currentPage}
                      reducedMotion={reducedMotion}
                    />
                  </View>
                </View>
              </ScrollView>
            </Animated.View>
          </View>
        </GestureDetector>

        {/* Bottom: page dots + continue button */}
        <View style={[PAGE_FRAME, { paddingHorizontal: Page.gutter, paddingBottom: Spacing['6'] }]}>
          {/* Page dots */}
          <View
            accessible
            accessibilityRole="text"
            accessibilityLabel={`Step ${currentPage + 1} of ${FEATURE_PAGES.length}`}
            style={{ flexDirection: 'row', justifyContent: 'flex-start', alignItems: 'center', gap: Spacing['1.5'], marginBottom: Spacing['6'] }}
          >
            {FEATURE_PAGES.map((_, index) => (
              <View
                key={index}
                accessible={false}
                importantForAccessibility="no"
                style={{
                  width: index === currentPage ? 20 : 6,
                  height: 6,
                  borderRadius: Radius.full,
                  backgroundColor: index <= currentPage ? colors.accent : colors.borderStrong,
                }}
              />
            ))}
          </View>

          {/* Continue button */}
          <Button
            size="lg"
            fullWidth
            haptic={false}
            label={isLastPage ? 'Get started' : 'Continue'}
            onPress={handleContinue}
          />
        </View>
      </SafeAreaView>
    </View>
  );
}
