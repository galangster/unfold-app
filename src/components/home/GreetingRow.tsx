import { Arrive } from '@/lib/arrive';
import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import Animated from 'react-native-reanimated';
import { Spacing, Page } from '@/constants/spacing';
import { Delay } from '@/constants/animations';
import { useTheme } from '@/lib/theme';
import { ProfileEntryButton } from '@/components/ProfileEntryButton';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { useTourSpot } from '@/hooks/useTourSpot';
import { todayGreeting } from '@/constants/daily-copy';
import { copySeed } from '@/lib/copy-variation';
import { dayIndexFor } from '@/lib/variation-bag';
import { englishDate } from '@/lib/english-date';
import { TextCap, Type } from '@/constants/typography';

/** Chosen by the hour, worded by the bag: each part of the day has its own small pool. */
export function getGreeting(hour: number, dayIndex: number): string {
  return todayGreeting(hour, { seed: copySeed(), dayIndex });
}

interface Props {
  /**
   * Today's clock (HomeScreen's clockNow). It ticks each minute and moves at
   * local midnight and on resume, so the greeting follows the hour and the
   * day while Today stays mounted.
   */
  now: Date;
  /** Draws a ring around the reader's picture. */
  hasReadToday?: boolean;
  /** Said in gold in place of the date, all through the day a reader comes back after days away. */
  kept?: string | null;
}

export function GreetingRow({ now, hasReadToday = false, kept = null }: Props) {
  const { colors } = useTheme();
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
      <Animated.View entering={entering(Arrive.soft())} style={styles.words}>
        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} maxFontSizeMultiplier={TextCap.label} style={{ ...Type.block.text.footnote, color: kept ? colors.accent : colors.textMuted }}>
          {kept ?? englishDate(now, { weekday: 'long', month: 'long', day: 'numeric' })}
        </Text>
        <Text accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} maxFontSizeMultiplier={TextCap.display} style={{ ...Type.block.title.lg, color: colors.text }}>
          {greeting}
        </Text>
      </Animated.View>

      <Animated.View
        entering={entering(Arrive.soft(Delay.sm))}
        style={{ marginLeft: Spacing['3'] }}
      >
        <View {...tourSpot}>
          <ProfileEntryButton from="home" testID="home-avatar-button" lit={hasReadToday} />
        </View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  // Both lines reach into the row's own padding and end at the app's limits for larger text, so the
  // sky under the row stands in the same place on every day and at every size.
  words: { flex: 1, minWidth: 0, marginVertical: -Spacing['3'] },
});
