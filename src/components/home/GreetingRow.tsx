import React, { useMemo, type ReactNode } from 'react';
import { View } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import Animated, { FadeIn } from 'react-native-reanimated';
import { FontFamily, FontSize, Tracking } from '@/constants/fonts';
import { Spacing } from '@/constants/spacing';
import { Duration, Ease, Delay } from '@/constants/animations';
import { useTheme } from '@/lib/theme';
import { StreakDisplay } from '@/components/StreakDisplay';
import { ProfileAvatar } from '@/components/ProfileAvatar';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { todayGreeting } from '@/constants/daily-copy';
import { copySeed } from '@/lib/copy-variation';
import { dayIndexFor } from '@/lib/variation-bag';

/** Chosen by the hour, worded by the bag: each part of the day has its own small pool. */
export function getGreeting(hour: number, dayIndex: number): string {
  return todayGreeting(hour, { seed: copySeed(), dayIndex });
}

interface Props {
  userName?: string;
  /**
   * Today's clock (HomeScreen's clockNow). It ticks each minute and moves at
   * local midnight and on resume, so the greeting follows the hour and the
   * day while Today stays mounted.
   */
  now: Date;
  onAvatarPress: () => void;
  /** Test selector forwarded to the avatar button for e2e flows */
  avatarTestID?: string;
  headerActions?: ReactNode;
  /** With no series, the invitation below leads, so the name is small and the streak chip steps aside. */
  quiet?: boolean;
}

export function GreetingRow({ userName, now, onAvatarPress, avatarTestID, headerActions, quiet = false }: Props) {
  const { colors } = useTheme();
  const { entering } = useAccessibleAnimation();
  // Drawn once per hour and local day of the clock Today passes in, not on
  // every minute's render.
  const hour = now.getHours();
  const dayIndex = dayIndexFor(now);
  const greeting = useMemo(() => getGreeting(hour, dayIndex), [hour, dayIndex]);

  return (
    <View
      style={{
        paddingHorizontal: Spacing['6'],
        paddingTop: Spacing['5'],
        paddingBottom: Spacing['3'],
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
      }}
    >
      {/* Greeting text — stagger 0ms */}
      <Animated.View entering={entering(FadeIn.duration(Duration.normal).easing(Ease.out))} style={{ flex: 1, minWidth: 0 }}>
        <Text
          style={{
            fontFamily: FontFamily.bodyItalic,
            fontSize: FontSize.subhead,
            color: colors.textMuted,
            marginBottom: Spacing['1.5'],
          }}
        >
          {greeting}
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing['2.5'] }}>
          <Text
            style={{
              fontFamily: FontFamily.display,
              fontSize: quiet ? FontSize.xl : FontSize.headline,
              color: colors.text,
              letterSpacing: Tracking.snug,
              maxWidth: '100%',
              flexShrink: 1,
            }}
          >
            {userName}
          </Text>
          {quiet ? null : <StreakDisplay compact />}
        </View>
      </Animated.View>

      {/* Avatar — stagger 80ms per spec Zone 1 */}
      <Animated.View
        entering={entering(FadeIn.duration(Duration.normal).delay(Delay.sm).easing(Ease.out))}
        style={{ marginTop: Spacing['1'], marginLeft: Spacing['3'], flexDirection: 'row', alignItems: 'center' }}
      >
        {headerActions}
        <ProfileAvatar size={38} onPress={onAvatarPress} testID={avatarTestID} />
      </Animated.View>
    </View>
  );
}
