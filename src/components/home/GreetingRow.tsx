import { Arrive } from '@/lib/arrive';
import { useMemo } from 'react';
import { View, useWindowDimensions } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import Animated from 'react-native-reanimated';
import { Spacing, Page } from '@/constants/spacing';
import { Delay } from '@/constants/animations';
import { useTheme } from '@/lib/theme';
import { StreakDisplay } from '@/components/StreakDisplay';
import { LitRing } from '@/components/light/LitRing';
import { ProfileAvatar } from '@/components/ProfileAvatar';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { useTourSpot } from '@/hooks/useTourSpot';
import { todayGreeting } from '@/constants/daily-copy';
import { copySeed } from '@/lib/copy-variation';
import { dayIndexFor } from '@/lib/variation-bag';
import { TextCap, Type } from '@/constants/typography';

/** Chosen by the hour, worded by the bag: each part of the day has its own small pool. */
export function getGreeting(hour: number, dayIndex: number): string {
  return todayGreeting(hour, { seed: copySeed(), dayIndex });
}

/** The name goes before a question mark: "Up late, Sam?" */
export function greetByName(greeting: string, userName?: string): string {
  const name = userName?.trim();
  if (!name) return greeting;
  return greeting.endsWith('?') ? `${greeting.slice(0, -1)}, ${name}?` : `${greeting}, ${name}`;
}

const AVATAR = 38;
/** The largest text size at which the greeting is kept to one line. */
const ONE_LINE_UP_TO = 1.2;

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
  /** Draws a ring around the avatar. */
  hasReadToday?: boolean;
  /** With no series, the invitation below leads, so the streak steps aside. */
  quiet?: boolean;
}

export function GreetingRow({ userName, now, onAvatarPress, avatarTestID, hasReadToday = false, quiet = false }: Props) {
  const { colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  const { entering } = useAccessibleAnimation();
  const tourSpot = useTourSpot('you');
  // Drawn once per hour and local day of the clock Today passes in, not on
  // every minute's render.
  const hour = now.getHours();
  const dayIndex = dayIndexFor(now);
  const greeting = useMemo(() => getGreeting(hour, dayIndex), [hour, dayIndex]);

  return (
    <View
      style={{
        paddingHorizontal: Page.gutter,
        paddingTop: Spacing['4'],
        paddingBottom: Spacing['2'],
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
      }}
    >
      <Animated.View entering={entering(Arrive.soft())} style={{ flex: 1, minWidth: 0 }}>
        {/* One line, so the sky under it stands in the same place all day. Large text may need two.
            Past the app limit the sky would start lower than the finish can follow. */}
        <Text numberOfLines={fontScale > ONE_LINE_UP_TO ? 2 : 1} adjustsFontSizeToFit minimumFontScale={0.85} maxFontSizeMultiplier={TextCap.app} style={{ ...Type.block.text.subhead, color: colors.textMuted }}>
          {greetByName(greeting, userName)}
        </Text>
      </Animated.View>

      <Animated.View
        entering={entering(Arrive.soft(Delay.sm))}
        style={{ marginLeft: Spacing['3'], flexDirection: 'row', alignItems: 'center', gap: Spacing['3'] }}
      >
        {quiet ? null : <StreakDisplay bare />}
        <View {...tourSpot}>
          <ProfileAvatar size={AVATAR} onPress={onAvatarPress} testID={avatarTestID} />
          <LitRing size={AVATAR} lit={hasReadToday} />
        </View>
      </Animated.View>
    </View>
  );
}
