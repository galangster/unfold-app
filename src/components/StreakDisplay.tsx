import { useEffect } from 'react';
import { View, TouchableOpacity } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { useRouter } from 'expo-router';
import { SunIcon, SnowflakeIcon } from '@/components/icons';
import * as Haptics from 'expo-haptics';
import Animated, {
  FadeIn,
  FadeInUp,
  useSharedValue,
  useAnimatedStyle,
  withRepeat,
  withTiming,
  useReducedMotion,
  cancelAnimation,
} from 'react-native-reanimated';
import { FontFamily, FontSize } from '@/constants/fonts';
import { useTheme } from '@/lib/theme';
import { Spacing, PressOpacity } from '@/constants/spacing';
import { Ease, Loop } from '@/constants/animations';
import { useUnfoldStore } from '@/lib/store';
import { Radius } from '@/constants/radius';
import { alpha } from '@/components/ui/utils/alpha';

interface StreakDisplayProps {
  size?: 'small' | 'medium' | 'large';
  compact?: boolean;
  showFreeze?: boolean;
  hideDayLabel?: boolean;
  onPress?: () => void;
}

/** The chip is drawn 24 pt high; this makes the touch area 44. */
const STREAK_HIT_SLOP = { top: 10, bottom: 10, left: 8, right: 8 } as const;

export function StreakDisplay({ size = 'medium', compact, showFreeze = true, hideDayLabel, onPress }: StreakDisplayProps) {
  const { colors, isDark } = useTheme();
  const router = useRouter();
  const reducedMotion = useReducedMotion();
  const streak = useUnfoldStore((s) => s.streakCurrent);
  const freezes = useUnfoldStore((s) => s.streakFreezes);

  const sizeConfig = compact
    ? { flame: 16, number: 14, freeze: 12, padding: Spacing['1.5'] }
    : size === 'small'
    ? { flame: 16, number: 14, freeze: 12, padding: Spacing['1.5'] }
    : size === 'large'
    ? { flame: 32, number: 28, freeze: 20, padding: Spacing['3.5'] }
    : { flame: 24, number: 18, freeze: 16, padding: Spacing['2.5'] };

  const config = sizeConfig;

  // Breathing glow for active streaks
  const flamePulse = useSharedValue(1);
  useEffect(() => {
    if (streak > 0 && !reducedMotion) {
      flamePulse.value = withRepeat(
        withTiming(1.15, { duration: Loop.drift, easing: Ease.loop }),
        -1,
        true
      );
    } else {
      cancelAnimation(flamePulse);
      flamePulse.value = 1;
    }
    return () => {
      cancelAnimation(flamePulse);
    };
  }, [streak, reducedMotion, flamePulse]);

  const flamePulseStyle = useAnimatedStyle(() => ({
    transform: [{ scale: flamePulse.value }],
  }));

  const handlePress = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (onPress) {
      onPress();
    } else {
      router.push('/streak-settings');
    }
  };

  if (streak === 0) {
    return (
      <TouchableOpacity
        activeOpacity={PressOpacity.default}
        onPress={handlePress}
        hitSlop={STREAK_HIT_SLOP}
        accessibilityRole="button"
        accessibilityLabel="Start streak"
        accessibilityHint="Opens streak settings"
      >
        <Animated.View
          entering={reducedMotion ? undefined : FadeIn.easing(Ease.out)}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            backgroundColor: colors.inputBackground,
            paddingHorizontal: config.padding,
            paddingVertical: config.padding * 0.6,
            borderRadius: Radius.xl,
            gap: Spacing['1.5'],
          }}
        >
          <SunIcon size={config.flame} color={colors.textMuted} weight="light" />
          <Text
            style={{
              fontFamily: FontFamily.uiSemiBold,
              fontSize: config.number,
              color: colors.textMuted,
            }}
          >
            Start streak
          </Text>
        </Animated.View>
      </TouchableOpacity>
    );
  }

  return (
    <TouchableOpacity
      activeOpacity={PressOpacity.default}
      onPress={handlePress}
      accessibilityRole="button"
      accessibilityLabel={`${streak} day${streak !== 1 ? 's' : ''} streak`}
      hitSlop={STREAK_HIT_SLOP}
    >
      <Animated.View
        entering={reducedMotion ? undefined : FadeInUp.easing(Ease.out)}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: Spacing['2'],
        }}
      >
        <View
          style={{
          flexDirection: 'row',
          alignItems: 'center',
          backgroundColor: isDark ? alpha(colors.accent, 0.15) : alpha(colors.accent, 0.1),
          paddingLeft: config.padding,
          paddingRight: config.padding + 2,
          paddingVertical: config.padding * 0.6,
          borderRadius: Radius.xl,
          gap: Spacing['1.5'],
        }}
      >
        <Animated.View style={flamePulseStyle}>
          <SunIcon
            size={config.flame}
            color={colors.accent}
            weight={streak >= 7 ? "fill" : "light"}
          />
        </Animated.View>
        <Text
          style={{
            fontFamily: FontFamily.uiSemiBold,
            fontSize: config.number,
            color: colors.text,
            fontVariant: ['tabular-nums'],
          }}
        >
          {streak}
        </Text>
        {!hideDayLabel && (
          <Text
            style={{
              fontFamily: FontFamily.ui,
              fontSize: Math.max(FontSize.xs, config.number * 0.7),
              color: colors.textMuted,
            }}
          >
            day{streak !== 1 ? 's' : ''}
          </Text>
        )}
        {hideDayLabel && (
          // Compact spots (e.g. the greeting row) hide the full "days" label
          // to save width, but a bare number reads as an unlabeled count —
          // this short suffix keeps sighted users oriented; the outer
          // TouchableOpacity carries the full "<n> days streak" label for AT.
          <Text
            importantForAccessibility="no-hide-descendants"
            style={{
              fontFamily: FontFamily.ui,
              fontSize: Math.max(FontSize.xs, config.number * 0.7),
              color: colors.textMuted,
            }}
          >
            d
          </Text>
        )}
      </View>

      {showFreeze && freezes > 0 && (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            backgroundColor: colors.inputBackground,
            paddingHorizontal: config.padding * 0.8,
            paddingVertical: config.padding * 0.6,
            borderRadius: Radius.xl,
            gap: Spacing[1],
          }}
        >
          <SnowflakeIcon size={config.freeze} color={colors.textSubtle} weight="light" />
          <Text
            style={{
              fontFamily: FontFamily.uiMedium,
              fontSize: Math.max(FontSize.xs, config.number * 0.75),
              color: colors.textMuted,
            }}
          >
            {freezes}
          </Text>
        </View>
      )}
      </Animated.View>
    </TouchableOpacity>
  );
}
