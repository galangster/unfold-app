import { Arrive } from '@/lib/arrive';
import { useEffect } from 'react';
import { View } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { PressFade } from '@/components/ui/PressFade';
import { useRouter } from 'expo-router';
import { SunIcon, SnowflakeIcon } from '@/components/icons';
import Animated, {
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
import { IconSize, Spacing, PressOpacity, IconWeight, Reach } from '@/constants/spacing';
import { Ease, Loop, Duration } from '@/constants/animations';
import { useUnfoldStore } from '@/lib/store';
import { Corner } from '@/constants/radius';
import { alpha } from '@/components/ui/utils/alpha';
import { PressScale } from '@/components/ui/PressScale';
import { Touch } from '@/lib/haptics';
import { Tint } from '@/constants/tint';

const SIZES = {
  small: { flame: IconSize.md, number: FontSize.sm, freeze: IconSize.xs, label: FontSize.xs, padX: Spacing['1.5'], padY: Spacing['1'], freezePadX: Spacing['1.5'] },
  medium: { flame: IconSize['2xl'], number: FontSize.lg, freeze: IconSize.md, label: FontSize.footnote, padX: Spacing['2.5'], padY: Spacing['1.5'], freezePadX: Spacing['2'] },
  large: { flame: IconSize['4xl'], number: FontSize.headline, freeze: IconSize.xl, label: FontSize.xl, padX: Spacing['3.5'], padY: Spacing['2'], freezePadX: Spacing['3'] },
} as const;

interface StreakDisplayProps {
  size?: 'small' | 'medium' | 'large';
  compact?: boolean;
  showFreeze?: boolean;
  onPress?: () => void;
}

/** The chip is drawn 24 pt high; this makes the touch area 44. */
const STREAK_HIT_SLOP = { top: Reach.base, bottom: Reach.base, left: Reach.close, right: Reach.close } as const;

export function StreakDisplay({ size = 'medium', compact, showFreeze = true, onPress }: StreakDisplayProps) {
  const { colors, isDark } = useTheme();
  const router = useRouter();
  const reducedMotion = useReducedMotion();
  const streak = useUnfoldStore((s) => s.streakCurrent);
  const freezes = useUnfoldStore((s) => s.streakFreezes);

  const config = SIZES[compact ? 'small' : size];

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
    Touch.tap();
    if (onPress) {
      onPress();
    } else {
      router.push('/streak-settings');
    }
  };

  if (streak === 0) {
    return (
      <PressScale
        activeOpacity={PressOpacity.default}
        onPress={handlePress}
        hitSlop={STREAK_HIT_SLOP}
        accessibilityRole="button"
        accessibilityLabel="Read to start a streak"
        accessibilityHint="Opens streak settings"
      >
        <Animated.View
          entering={reducedMotion ? undefined : Arrive.soft()}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            backgroundColor: colors.inputBackground,
            paddingHorizontal: config.padX,
            paddingVertical: config.padY,
            borderRadius: Corner.cardLead,
            gap: Spacing['1.5'],
          }}
        >
          <SunIcon size={config.flame} color={colors.textMuted} weight={IconWeight.base} />
          <Text
            style={{
              fontFamily: FontFamily.uiSemiBold,
              fontSize: config.number,
              color: colors.textMuted,
            }}
          >
            Read to start a streak
          </Text>
        </Animated.View>
      </PressScale>
    );
  }

  return (
    <PressFade
      onPress={handlePress}
      accessibilityRole="button"
      accessibilityLabel={`${streak} day${streak !== 1 ? 's' : ''} streak`}
      hitSlop={STREAK_HIT_SLOP}
    >
      <Animated.View
        entering={reducedMotion ? undefined : FadeInUp.duration(Duration.normal).easing(Ease.out)}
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
          backgroundColor: isDark ? alpha(colors.accent, Tint.wash) : alpha(colors.accent, Tint.fill),
          paddingLeft: config.padX,
          paddingRight: config.padX + Spacing['0.5'],
          paddingVertical: config.padY,
          borderRadius: Corner.cardLead,
          gap: Spacing['1.5'],
        }}
      >
        <Animated.View style={flamePulseStyle}>
          <SunIcon
            size={config.flame}
            color={colors.accent}
            weight={streak >= 7 ? IconWeight.on : IconWeight.base}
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
        <Text
          style={{
            fontFamily: FontFamily.ui,
            fontSize: config.label,
            color: colors.textMuted,
          }}
        >
          day{streak !== 1 ? 's' : ''}
        </Text>
      </View>

      {showFreeze && freezes > 0 && (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            backgroundColor: colors.inputBackground,
            paddingHorizontal: config.freezePadX,
            paddingVertical: config.padY,
            borderRadius: Corner.cardLead,
            gap: Spacing[1],
          }}
        >
          <SnowflakeIcon size={config.freeze} color={colors.textSubtle} weight={IconWeight.base} />
          <Text
            style={{
              fontFamily: FontFamily.uiMedium,
              fontSize: config.label,
              color: colors.textMuted,
            }}
          >
            {freezes}
          </Text>
        </View>
      )}
      </Animated.View>
    </PressFade>
  );
}
