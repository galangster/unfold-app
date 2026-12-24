import { Arrive, Leave } from '@/lib/arrive';
import { useCallback, useLayoutEffect, useRef, useState, memo } from 'react';
import { useIsFocused } from 'expo-router';
import { View, ScrollView, StyleSheet, Keyboard, useWindowDimensions } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { Input } from '@/components/ui/Input';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { runOnJS } from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { OptionCard } from '@/components/ui/OptionCard';
import { Spacing, Page } from '@/constants/spacing';
import { Corner, Radius } from '@/constants/radius';
import { beat } from '@/constants/animations';
import { Type, Typography } from '@/constants/typography';
import { LightFigure, useCameFrom } from '@/components/light/LightFigure';
import { CompanionOrb } from '@/components/CompanionOrb';
import {
  FEATURE_PAGES,
  WORDS_ROOM,
  AnimatedHeadline,
  AnimatedBody,
} from '@/app/how-it-works';
import type { FeatureCard } from '@/app/how-it-works';
import type { ColorTheme } from '@/constants/colors';
import {
  COMPANION_INTRO_BODY,
  COMPANION_NAME_LATER_HINT,
  COMPANION_NAME_MAX_LENGTH,
} from '@/lib/support-clarity';
import { COMPANION_PERSONALITIES, type CompanionPersonality } from '@/lib/companion-personality';
import { Button } from '@/components/ui/Button';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { Touch } from '@/lib/haptics';

const SWIPE_VELOCITY = 500;

// Companion introduction card — inserted into the carousel
const COMPANION_CARD: FeatureCard & { type: 'companion' } = {
  headline: 'Meet your companion',
  body: COMPANION_INTRO_BODY,
  type: 'companion',
};

// All pages: features + companion card inserted after the first 3
const ALL_PAGES = [
  ...FEATURE_PAGES.slice(0, 3),
  COMPANION_CARD,
  ...FEATURE_PAGES.slice(3),
];

interface Props {
  colors: ColorTheme;
  companionName: string;
  onCompanionNameChange: (name: string) => void;
  companionPersonality: CompanionPersonality;
  onCompanionPersonalityChange: (personality: CompanionPersonality) => void;
  currentPage: number;
  onPageChange: (page: number | ((prev: number) => number)) => void;
  onComplete: () => void;
}

export const FeatureSummaryCarousel = memo(function FeatureSummaryCarousel({
  colors,
  companionName,
  onCompanionNameChange,
  companionPersonality,
  onCompanionPersonalityChange,
  currentPage,
  onPageChange,
  onComplete,
}: Props) {
  const insets = useSafeAreaInsets();
  const { width: viewportWidth, fontScale } = useWindowDimensions();
  const isFocused = useIsFocused();
  const { reducedMotion } = useAccessibleAnimation();
  const swipeThreshold = viewportWidth * 0.25;
  const page = ALL_PAGES[currentPage];
  const cameFrom = useCameFrom(currentPage);
  const isLastPage = currentPage === ALL_PAGES.length - 1;
  const isCompanionPage = 'type' in page && page.type === 'companion';
  // The keyboard lifts the whole step, so the page area shrinks. While the
  // name field has focus, each shrink scrolls the page to its end, where the
  // field sits, so the field stays above Next.
  const scrollRef = useRef<ScrollView>(null);
  const nameFocusedRef = useRef(false);
  // A page change unmounts the field without a blur event, so the flag
  // resets with the page. Otherwise later pages would open scrolled to the end.
  useLayoutEffect(() => { nameFocusedRef.current = false; }, [currentPage]);
  const keepNameFieldInView = useCallback(() => {
    if (nameFocusedRef.current) scrollRef.current?.scrollToEnd({ animated: false });
  }, []);
  // The avoiding view takes its frame relative to its parent, so it needs the
  // distance from the top of the window. The step fills its parent, so that is
  // the step's own top. The avoiding view's ref never attaches under
  // NativeWind, so an opted-out view at its top edge measures it.
  const frameRef = useRef<View>(null);
  const [keyboardOffset, setKeyboardOffset] = useState(0);
  const measureKeyboardOffset = useCallback(() => {
    frameRef.current?.measureInWindow((_x, y) => setKeyboardOffset(y));
  }, []);
  const handleContinue = useCallback(() => {
    Touch.tap();
    if (isLastPage) {
      onComplete();
    } else {
      onPageChange((p) => Math.min((typeof p === 'number' ? p : currentPage) + 1, ALL_PAGES.length - 1));
    }
  }, [currentPage, isLastPage, onComplete, onPageChange]);

  const handleSwipeLeft = useCallback(() => {
    Touch.tap();
    onPageChange((p) => Math.min((typeof p === 'number' ? p : currentPage) + 1, ALL_PAGES.length - 1));
  }, [currentPage, onPageChange]);

  const handleSwipeRight = useCallback(() => {
    Touch.tap();
    onPageChange((p) => Math.max((typeof p === 'number' ? p : currentPage) - 1, 0));
  }, [currentPage, onPageChange]);

  const swipeGesture = Gesture.Pan()
    .activeOffsetX([-20, 20])
    .failOffsetY([-15, 15])
    .onEnd((e) => {
      if (e.translationX < -swipeThreshold || e.velocityX < -SWIPE_VELOCITY) {
        runOnJS(handleSwipeLeft)();
      } else if (e.translationX > swipeThreshold || e.velocityX > SWIPE_VELOCITY) {
        runOnJS(handleSwipeRight)();
      }
    });

  return (
    <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={keyboardOffset} style={{ flex: 1 }}>
      <View
        ref={frameRef}
        cssInterop={false}
        collapsable={false}
        onLayout={measureKeyboardOffset}
        pointerEvents="none"
        style={StyleSheet.absoluteFill}
      />
      {/* Swipeable pages */}
      <GestureDetector gesture={swipeGesture}>
        <View style={{ flex: 1 }}>
          <Animated.View
            key={currentPage}
            entering={reducedMotion ? undefined : Arrive.soft()}
            exiting={reducedMotion ? undefined : Leave.quick()}
            style={StyleSheet.absoluteFill}
          >
            <ScrollView
              ref={scrollRef}
              cssInterop={false}
              style={{ flex: 1 }}
              contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: Spacing['8'], paddingVertical: isCompanionPage ? Spacing['3'] : Spacing['6'] }}
              keyboardShouldPersistTaps="handled"
              onLayout={keepNameFieldInView}
            >
              <View style={{ alignItems: 'center', gap: isCompanionPage ? Spacing[5] : Spacing[9], alignSelf: 'stretch' }}>
                {/* The figure of light, or the companion */}
                <View>
                  {isCompanionPage ? (
                    <CompanionOrb
                      accentColor={colors.accent}
                      size={64}
                      isActive
                      showBadge={false}
                      expression="welcome"
                      idleStyle="joyful"
                      active={isCompanionPage && isFocused}
                    />
                  ) : page.figure ? (
                    <LightFigure
                      name={page.figure}
                      from={cameFrom === undefined ? undefined : ALL_PAGES[cameFrom].figure}
                      accent={colors.accent}
                    />
                  ) : null}
                </View>

                <View style={{ gap: Spacing[3], alignSelf: 'stretch', minHeight: isCompanionPage ? undefined : WORDS_ROOM }}>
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

                  {/* Companion personality choices — staggered entrance top to bottom */}
                  {isCompanionPage && (
                    <Animated.View
                      entering={reducedMotion ? undefined : Arrive.page(beat(3))}
                      accessibilityRole="radiogroup"
                      accessibilityLabel="Companion personality"
                      style={styles.personalityGroup}
                    >
                      <Text key={`personality-prompt-${fontScale}`} style={[styles.personalityPrompt, { color: colors.textMuted }]}>How should your companion meet you?</Text>
                      {COMPANION_PERSONALITIES.map((option) => {
                        const selected = companionPersonality === option.value;
                        return (
                          <OptionCard
                            key={option.value}
                            label={option.label}
                            description={option.description}
                            selected={selected}
                            onPress={() => onCompanionPersonalityChange(option.value)}
                          />
                        );
                      })}
                    </Animated.View>
                  )}

                  {/* Companion name — optional, enters after the personality choices */}
                  {isCompanionPage && (
                    <Animated.View
                      entering={reducedMotion ? undefined : Arrive.page(beat(4))}
                      style={styles.nameGroup}
                    >
                      <Text key={`companion-name-label-${fontScale}`} style={[styles.nameLabel, { color: colors.textMuted }]}>Companion name (optional)</Text>
                      <Input
                        value={companionName}
                        onChangeText={onCompanionNameChange}
                        accessibilityLabel="Companion name"
                        accessibilityHint={COMPANION_NAME_LATER_HINT}
                        placeholder="e.g. Selah or Guide"
                        maxLength={COMPANION_NAME_MAX_LENGTH}
                        returnKeyType="done"
                        submitBehavior="blurAndSubmit"
                        onSubmitEditing={Keyboard.dismiss}
                        onFocus={() => { nameFocusedRef.current = true; }}
                        onBlur={() => { nameFocusedRef.current = false; }}
                        containerStyle={{ borderRadius: Corner.fieldLarge, paddingHorizontal: Spacing['5'] }}
                        style={{ ...Type.line.text.lg }}
                      />
                    </Animated.View>
                  )}
                </View>
              </View>
            </ScrollView>
          </Animated.View>
        </View>
      </GestureDetector>

      {/* Bottom: page dots + continue button */}
      <View style={{ paddingHorizontal: Page.gutter, paddingBottom: Math.max(insets.bottom, Spacing['4']) }}>
        {/* Page dots */}
        <View
          accessible
          accessibilityRole="text"
          accessibilityLabel={`Step ${currentPage + 1} of ${ALL_PAGES.length}`}
          style={{ flexDirection: 'row', justifyContent: 'flex-start', alignItems: 'center', gap: Spacing['1.5'], marginBottom: Spacing['6'] }}
        >
          {ALL_PAGES.map((_, index) => (
            <View
              key={index}
              accessible={false}
              importantForAccessibility="no"
              style={{
                width: index === currentPage ? 20 : 6,
                height: 6,
                borderRadius: Radius.full,
                backgroundColor: index <= currentPage ? colors.accent : colors.border,
              }}
            />
          ))}
        </View>

        {/* Continue button */}
        <Button
          size="lg"
          fullWidth
          haptic={false}
          label={isLastPage ? 'Continue' : 'Next'}
          onPress={handleContinue}
        />
      </View>
    </KeyboardAvoidingView>
  );
});

const styles = StyleSheet.create({
  personalityGroup: {
    marginTop: Spacing['4'],
    gap: Spacing['2'],
  },
  personalityPrompt: {
    ...Typography.cardMeta,
    marginBottom: Spacing['1'],
  },
  nameGroup: {
    marginTop: Spacing['4'],
  },
  nameLabel: {
    ...Typography.cardMeta,
    marginBottom: Spacing['2'],
  },
});
