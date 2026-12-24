import { AnimatedText } from '@/components/ui/AnimatedText';
import { useEffect } from 'react';
import { AccessibilityInfo, View } from 'react-native';
import Animated, {
  FadeIn,
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withSpring,
  withDelay,
  runOnJS,
} from 'react-native-reanimated';
import type { StreakMilestone } from '@/lib/streak-helpers';
import { StreakSky } from '@/components/light/StreakSky';
import { Type } from '@/constants/typography';
import { useTheme } from '@/lib/theme';
import { Layer, Spacing } from '@/constants/spacing';
import { Hold, Duration, Ease, Spring, beat, Move } from '@/constants/animations';
import { AccentGlow } from './AccentGlow';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';

interface StreakCelebrationProps {
  streak: number;
  onComplete?: () => void;
}

/** Milestone thresholds mapped to their display labels */
const MILESTONE_LABELS: Record<StreakMilestone, string> = {
  7: '7 days',
  14: '14 days',
  30: '30 days',
  60: '60 days',
  100: '100 days',
  365: 'A year',
};

/** Returns a scale multiplier for how "big" the celebration should be */
function getMilestoneScale(streak: number): number {
  if (streak >= 365) return 1.4;
  if (streak >= 100) return 1.3;
  if (streak >= 60) return 1.2;
  if (streak >= 30) return 1.15;
  if (streak >= 14) return 1.1;
  if (streak >= 7) return 1.05;
  return 1;
}

/** For the few days a streak has a name of its own. Every other day the finish says enough. */
export function StreakCelebration({ streak, onComplete }: StreakCelebrationProps) {
  const { colors } = useTheme();
  const { reducedMotion, entering } = useAccessibleAnimation();
  const scale = useSharedValue(0);
  const opacity = useSharedValue(0);

  const milestoneLabel = MILESTONE_LABELS[streak as StreakMilestone] ?? `${streak} days`;
  const milestoneScale = getMilestoneScale(streak);

  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(`${streak}-day streak`);
    if (reducedMotion) {
      // Show immediately, then dismiss after hold
      opacity.value = 1;
      scale.value = milestoneScale;
      opacity.value = withDelay(
        Hold.milestone,
        withTiming(0, Move.settle, (finished) => {
          if (finished && onComplete) {
            runOnJS(onComplete)();
          }
        }),
      );
      return;
    }
    // Fade in
    opacity.value = withTiming(1, Move.arrive);
    // Critically-damped scale — no bounce
    scale.value = withSpring(milestoneScale, Spring.gentle);
    // After hold, fade out and call onComplete
    opacity.value = withDelay(
      Hold.milestone,
      withTiming(0, Move.settle, (finished) => {
        if (finished && onComplete) {
          runOnJS(onComplete)();
        }
      }),
    );
  }, []);

  const containerStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
  }));

  const innerStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <Animated.View
      style={[
        {
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          justifyContent: 'center',
          alignItems: 'center',
          zIndex: Layer.float,
          // A page of its own for a moment, not words over Today's words.
          backgroundColor: colors.background,
        },
        containerStyle,
      ]}
      testID="streak-moment"
      accessibilityViewIsModal
      onAccessibilityEscape={onComplete}
      onTouchEnd={onComplete}
    >
      <Animated.View
        style={[
          { alignItems: 'center' },
          innerStyle,
        ]}
      >
        <View accessible accessibilityLabel={`${streak}-day streak`} style={{ alignItems: 'center' }}>
          <StreakSky days={streak} />
          <AccentGlow color={colors.accent} intensity="strong" active>
            <AnimatedText
              entering={entering(FadeIn.duration(Duration.normal).easing(Ease.drift).delay(beat(1)))}
              style={{
                ...(milestoneScale >= 1.2 ? Type.line.title.hero : Type.line.title.headline),
                color: colors.accent,
                marginTop: Spacing['4'],
                textAlign: 'center',
              }}
            >
              {milestoneLabel}
            </AnimatedText>
          </AccentGlow>
          <AnimatedText
            entering={entering(FadeIn.duration(Duration.normal).easing(Ease.drift).delay(beat(2)))}
            style={{
              ...Type.line.medium.sm,
              color: colors.textMuted,
              marginTop: Spacing['1.5'],
            }}
          >
            {streak}-day streak
          </AnimatedText>
        </View>
      </Animated.View>
    </Animated.View>
  );
}
