import { Arrive } from '@/lib/arrive';
import { useMemo } from 'react';
import { View, useWindowDimensions } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import Animated from 'react-native-reanimated';
import { Spacing, Page } from '@/constants/spacing';
import { Delay } from '@/constants/animations';
import { useTheme } from '@/lib/theme';
import { StreakDisplay } from '@/components/StreakDisplay';
import { ProfileEntryButton } from '@/components/ProfileEntryButton';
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

/** The largest text size at which the greeting is kept to one line. */
const ONE_LINE_UP_TO = 1.2;

interface Props {
  /**
   * Today's clock (HomeScreen's clockNow). It ticks each minute and moves at
   * local midnight and on resume, so the greeting follows the hour and the
   * day while Today stays mounted.
   */
  now: Date;
  /** Draws a ring around the reader's picture. */
  hasReadToday?: boolean;
  /** With no series, the invitation below leads, so the streak steps aside. */
  quiet?: boolean;
  /** Said in gold under the greeting, all through the day a reader comes back after days away. */
  kept?: string | null;
}

export function GreetingRow({ now, hasReadToday = false, quiet = false, kept = null }: Props) {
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
      <Animated.View entering={entering(Arrive.soft())} style={[{ flex: 1, minWidth: 0 }, kept ? { marginVertical: -Spacing['3'] } : null]}>
        {/* One line, so the sky under it stands in the same place all day. Large text may need two.
            Past the app limit the sky would start lower than the finish can follow. A second line reaches into the row's own
            padding, so larger text doesn't move the sky either. */}
        <Text numberOfLines={fontScale > ONE_LINE_UP_TO && !kept ? 2 : 1} adjustsFontSizeToFit minimumFontScale={0.85} maxFontSizeMultiplier={TextCap.app} style={{ ...Type.block.text.subhead, color: colors.textMuted }}>
          {greeting}
        </Text>
        {kept ? <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} maxFontSizeMultiplier={TextCap.label} style={{ ...Type.block.text.footnote, color: colors.accent }}>{kept}</Text> : null}
      </Animated.View>

      <Animated.View
        entering={entering(Arrive.soft(Delay.sm))}
        style={{ marginLeft: Spacing['3'], flexDirection: 'row', alignItems: 'center', gap: Spacing['3'] }}
      >
        {quiet ? null : <StreakDisplay bare />}
        <View {...tourSpot}>
          <ProfileEntryButton from="home" testID="home-avatar-button" lit={hasReadToday} />
        </View>
      </Animated.View>
    </View>
  );
}
