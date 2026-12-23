import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import Animated, {
  FadeIn,
  useSharedValue,
  useAnimatedStyle,
  withRepeat,
  withTiming,
  interpolate,
  cancelAnimation,
} from 'react-native-reanimated';
import { FontFamily, FontSize, Leading } from '@/constants/fonts';
import { Spacing } from '@/constants/spacing';
import { Radius } from '@/constants/radius';
import { Duration, Ease, Loop } from '@/constants/animations';
import { alpha } from '@/components/ui';
import { TodayCompanionBubble } from '@/components/home/TodayCompanionBubble';
import { useUnfoldStore } from '@/lib/store';
import { resolveCompanionLabel } from '@/lib/support-clarity';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import type { ColorTheme } from '@/constants/colors';
import { Tint } from '@/constants/tint';

interface Props {
  colors: ColorTheme;
  active?: boolean;
}

export function BridgeShimmer({ colors, active = true }: Props) {
  const { reducedMotion, entering } = useAccessibleAnimation();
  const shimmer = useSharedValue(0);
  const companionLabel = useUnfoldStore((s) => resolveCompanionLabel(s.user?.companionName, s.companionName));
  const loadingText = `${companionLabel} is gathering a thread for today…`;

  useEffect(() => {
    if (reducedMotion || !active) {
      cancelAnimation(shimmer);
      shimmer.value = 0;
      return;
    }
    shimmer.value = withRepeat(
      withTiming(1, { duration: Loop.drift, easing: Ease.loop }),
      -1,
      true,
    );
    return () => cancelAnimation(shimmer);
  }, [active, shimmer, reducedMotion]);

  const shimmerStyle = useAnimatedStyle(() => ({
    opacity: interpolate(shimmer.value, [0, 0.5, 1], [0.34, 0.7, 0.34]),
  }));

  return (
    <Animated.View
      entering={entering(FadeIn.duration(Duration.slow).easing(Ease.out))}
      accessibilityRole="progressbar"
      accessibilityLabel={`${companionLabel} is gathering a thread for today`}
      accessibilityValue={{ text: 'Preparing' }}
    >
      <TodayCompanionBubble colors={colors} text={loadingText} active={active}>
        <Text style={[styles.title, { color: colors.text }]}>{loadingText}</Text>
        <Animated.View style={[styles.skeletonGroup, shimmerStyle]}>
          <View style={[styles.skeletonLine, styles.skeletonLong, { backgroundColor: alpha(colors.text, Tint.fill) }]} />
          <View style={[styles.skeletonLine, styles.skeletonShort, { backgroundColor: alpha(colors.text, Tint.soft) }]} />
        </Animated.View>
      </TodayCompanionBubble>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  title: {
    fontFamily: FontFamily.body,
    fontSize: FontSize.subhead,
    lineHeight: Leading[22],
    marginBottom: Spacing['3'],
  },
  skeletonGroup: {
    gap: Spacing['2'],
  },
  skeletonLine: {
    height: 9,
    borderRadius: Radius.full,
  },
  skeletonLong: {
    width: '84%',
  },
  skeletonShort: {
    width: '58%',
  },
});
