import { AnimatedText } from '@/components/ui/AnimatedText';
import { View, ScrollView } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeIn, useReducedMotion } from 'react-native-reanimated';
import { Spacing, Page } from '@/constants/spacing';
import { Duration, Ease, beat } from '@/constants/animations';
import { Typography } from '@/constants/typography';
import type { ColorTheme } from '@/constants/colors';
import { Button } from '@/components/ui/Button';
import { OptionCard } from '@/components/ui/OptionCard';

// ─── Types ───────────────────────────────────────────────────────────────────

interface Props {
  step: 'choose' | 'affirm';
  commitmentLevel?: string;
  onSelect: (level: string) => void;
  onContinue: () => void;
  colors: ColorTheme;
}

// ─── Commitment options ───────────────────────────────────────────────────────

const COMMITMENT_OPTIONS = [
  { label: 'All in — I\'m doing this every day', value: 'all_in' },
  { label: 'I\'ll try — a few times a week', value: 'try' },
  { label: 'Curious — let me see how it goes', value: 'curious' },
] as const;

// ─── Affirmation copy ─────────────────────────────────────────────────────────

function getAffirmation(commitmentLevel?: string): string {
  switch (commitmentLevel) {
    case 'all_in':
      return "That's how it starts. One day at a time, and you've already begun.";
    case 'try':
      return 'Showing up when you can is enough. God meets you where you are.';
    case 'curious':
      return "Curiosity is how every good thing starts. You're already here.";
    default:
      return "You're already here. That's what matters.";
  }
}

// ─── Main component ───────────────────────────────────────────────────────────

export function CommitmentStep({ step, commitmentLevel, onSelect, onContinue, colors }: Props) {
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();

  if (step === 'choose') {
    return (
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1, paddingHorizontal: Page.gutter, paddingVertical: Spacing['4'] }}>
        {/* Top spacer */}
        <View style={{ flex: 1 }} />

        {/* Question */}
        <Text
          style={{
            ...Typography.onboardingHeadline,
            color: colors.text,
            marginBottom: Spacing['6'],
          }}
        >
          How committed are you to making space for this?
        </Text>

        {/* Choice rows */}
        <View accessibilityRole="radiogroup" style={{ gap: Spacing['3'] }}>
          {COMMITMENT_OPTIONS.map((option) => (
            <OptionCard
              key={option.value}
              label={option.label}
              selected={commitmentLevel === option.value}
              onPress={() => onSelect(option.value)}
            />
          ))}
        </View>

        {/* Bottom spacer */}
        <View style={{ flex: 1 }} />
      </ScrollView>
    );
  }

  // 'affirm' mode
  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1, paddingHorizontal: Page.gutter, paddingVertical: Spacing['4'] }}>
      {/* Top spacer */}
      <View style={{ flex: 1 }} />

      {/* Affirmation */}
      <AnimatedText
        entering={reducedMotion ? undefined : FadeIn.duration(Duration.slow).delay(beat(1)).easing(Ease.out)}
        style={{
          ...Typography.onboardingHeadline,
          color: colors.text,
          textAlign: 'left',
        }}
      >
        {getAffirmation(commitmentLevel)}
      </AnimatedText>

      {/* Bottom spacer */}
      <View style={{ flex: 1 }} />

      {/* Continue button */}
      <Animated.View
        entering={reducedMotion ? undefined : FadeIn.duration(Duration.slow).delay(beat(4)).easing(Ease.out)}
        style={{ paddingTop: Spacing['6'], paddingBottom: Math.max(insets.bottom, Spacing['4']) }}
      >
        <Button size="lg" label="Continue" onPress={onContinue} />
      </Animated.View>
    </ScrollView>
  );
}
