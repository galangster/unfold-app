import { useMemo } from 'react';
import { View, TouchableOpacity, StyleSheet } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { CheckIcon, SunIcon } from '@/components/icons';
import Animated, { FadeIn, useReducedMotion } from 'react-native-reanimated';
import { FontFamily, FontSize, Leading, Tracking } from '@/constants/fonts';
import { useTheme } from '@/lib/theme';
import { Spacing, PressOpacity, IconSize, IconWeight, Stroke, Size } from '@/constants/spacing';
import { Corner, Radius } from '@/constants/radius';
import { Delay, Duration, Ease } from '@/constants/animations';
import { alpha } from '@/components/ui';
import { GlassSurface } from '@/components/ui/GlassSurface';
import { useUnfoldStore, type Devotional } from '@/lib/store';
import { STREAK_STARTS_TOMORROW_COPY, startsTomorrow } from '@/lib/streak-helpers';
import { rhythmLine } from '@/constants/daily-copy';
import { copySeed } from '@/lib/copy-variation';
import { dayIndexFor } from '@/lib/variation-bag';
import { useCalendarNow } from '@/hooks/useCalendarNow';
import { Tint } from '@/constants/tint';

interface DayData {
  day: string;
  completed: boolean;
  isToday: boolean;
}

interface StreakBoxProps {
  streakCount: number;
  hasReadToday?: boolean;
  onPress?: () => void;
}

const DISPLAY_TEXT_MAX_SCALE = 1.16;
const BODY_TEXT_MAX_SCALE = 1.24;
const LABEL_TEXT_MAX_SCALE = 1.14;

/** A line per streak tier, drawn by local day so a long streak keeps finding new words. */
function getRhythmCopy(streak: number, hasReadToday: boolean, dayIndex: number): string {
  if (startsTomorrow(streak, hasReadToday)) return STREAK_STARTS_TOMORROW_COPY;
  return rhythmLine(streak, { seed: copySeed(), dayIndex });
}

/** Local calendar-day key (not a UTC one) — matches how a person thinks about "today". */
function dayKey(date: Date): string {
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

/** Every calendar day with at least one devotional day actually marked read. */
function collectReadDayKeys(devotionals: Devotional[]): Set<string> {
  const keys = new Set<string>();
  for (const devotional of devotionals) {
    for (const day of devotional.days ?? []) {
      if (!day.isRead || !day.readAt) continue;
      const readDate = new Date(day.readAt);
      if (Number.isNaN(readDate.getTime())) continue;
      keys.add(dayKey(readDate));
    }
  }
  return keys;
}

/**
 * When real per-day read timestamps are available, the strip reflects what
 * was actually read on each of the last 7 calendar days — not a positional
 * fill derived from the streak count, which can light up a day nothing was
 * read on (e.g. a day a freeze or grace day covered). Falls back to the old
 * count-based fill only when there is no read history to draw from at all
 * (e.g. a brand-new account) — callers should caption that case as showing
 * the streak, not a calendar of read days.
 */
function generateDaysData(
  streakCount: number,
  hasReadToday: boolean,
  readDayKeys: Set<string>,
): { days: DayData[]; fromRealReads: boolean } {
  const days = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
  const today = new Date().getDay();
  const todayIndex = today === 0 ? 6 : today - 1;
  const reorderedDays = [
    ...days.slice(todayIndex + 1),
    ...days.slice(0, todayIndex + 1),
  ];
  const fromRealReads = readDayKeys.size > 0;

  const daysData = reorderedDays.map((day, index) => {
    const isToday = index === 6;
    const daysFromToday = 6 - index;
    let completed: boolean;
    if (fromRealReads) {
      const date = new Date();
      date.setDate(date.getDate() - daysFromToday);
      completed = readDayKeys.has(dayKey(date));
    } else {
      completed = hasReadToday
        ? streakCount > 0 && daysFromToday < streakCount
        : streakCount > 0 && daysFromToday > 0 && daysFromToday <= streakCount;
    }
    return { day, completed, isToday };
  });

  return { days: daysData, fromRealReads };
}

export function StreakBox({ streakCount, hasReadToday = false, onPress }: StreakBoxProps) {
  const { colors } = useTheme();
  const reducedMotion = useReducedMotion();
  const devotionals = useUnfoldStore((s) => s.devotionals);
  const readDayKeys = useMemo(() => collectReadDayKeys(devotionals), [devotionals]);
  const { days: daysData, fromRealReads } = useMemo(
    () => generateDaysData(streakCount, hasReadToday, readDayKeys),
    [streakCount, hasReadToday, readDayKeys],
  );
  // The local day moves at midnight and on resume, so a Today left mounted
  // overnight draws the next day's line even when the streak stays put.
  const calendarNow = useCalendarNow();
  const rhythmDay = dayIndexFor(calendarNow);
  const rhythmCopy = useMemo(
    () => getRhythmCopy(streakCount, hasReadToday, rhythmDay),
    [streakCount, hasReadToday, rhythmDay],
  );
  const streakLabel = streakCount === 1 ? 'day' : 'days';
  const todayStatus = startsTomorrow(streakCount, hasReadToday)
    ? STREAK_STARTS_TOMORROW_COPY
    : hasReadToday ? 'Today is complete.' : 'Today is not complete yet.';

  return (
    <Animated.View entering={reducedMotion ? undefined : FadeIn.duration(Duration.normal).delay(Delay.sm).easing(Ease.out)}>
      <TouchableOpacity
        activeOpacity={PressOpacity.default}
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`${streakCount} ${streakLabel} devotional rhythm. ${todayStatus} Open streak settings`}
      >
        <GlassSurface radius={Corner.cardPanel} style={styles.card}>
          <View style={styles.headerRow}>
            <View style={styles.headerLeft}>
              <View style={[styles.iconShell, { backgroundColor: alpha(colors.accent, streakCount > 0 ? Tint.wash : Tint.soft) }]}>
                <SunIcon
                  size={IconSize.lg}
                  color={streakCount > 0 ? colors.accent : colors.textMuted}
                  weight={streakCount >= 7 ? IconWeight.on : IconWeight.base}
                />
              </View>
              <View style={styles.copyColumn}>
                <Text style={[styles.motivationText, { color: colors.textMuted }]} numberOfLines={2} maxFontSizeMultiplier={BODY_TEXT_MAX_SCALE}>
                  {rhythmCopy}
                </Text>
              </View>
            </View>

            <View style={styles.streakCountRow}>
              <Text style={[styles.streakNumber, { color: streakCount > 0 ? colors.accent : colors.text }]} maxFontSizeMultiplier={DISPLAY_TEXT_MAX_SCALE}>
                {streakCount}
              </Text>
              <Text style={[styles.streakUnit, { color: colors.textMuted }]} maxFontSizeMultiplier={LABEL_TEXT_MAX_SCALE}>{streakLabel}</Text>
            </View>
          </View>

          <View style={styles.calendarStrip}>
            {daysData.map((day, index) => {
              const filled = day.completed;
              return (
                <View key={`${day.day}-${index}`} style={styles.dayColumn}>
                  <View
                    style={[
                      styles.dayDot,
                      {
                        backgroundColor: filled ? colors.accent : alpha(colors.text, Tint.soft),
                        borderColor: day.isToday ? alpha(colors.accent, Tint.heavy) : 'transparent',
                      },
                    ]}
                  >
                    {/* A check means a finished reading, so not when the row only counts the streak. */}
                    {filled && fromRealReads ? <CheckIcon size={IconSize.xs} color={colors.background} weight={IconWeight.small} /> : null}
                  </View>
                  <Text style={[styles.dayLabel, { color: day.isToday ? colors.text : colors.textMuted }]} maxFontSizeMultiplier={LABEL_TEXT_MAX_SCALE}>
                    {day.day}
                  </Text>
                </View>
              );
            })}
          </View>

          {!fromRealReads && streakCount > 0 && (
            <Text
              style={[styles.calendarCaption, { color: colors.textMuted }]}
              maxFontSizeMultiplier={LABEL_TEXT_MAX_SCALE}
            >
              Shows your streak, not which days you read
            </Text>
          )}
        </GlassSurface>
      </TouchableOpacity>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    paddingVertical: Spacing['4'],
    paddingHorizontal: Spacing['4'],
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing['4'],
  },
  headerLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing['3'],
  },
  iconShell: {
    width: Size.compact,
    height: Size.compact,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  copyColumn: {
    flex: 1,
  },
  motivationText: {
    fontFamily: FontFamily.body,
    fontSize: FontSize.footnote,
    lineHeight: Leading[18],
  },
  streakCountRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: Spacing[1],
  },
  streakNumber: {
    fontFamily: FontFamily.display,
    fontSize: FontSize.headline,
    lineHeight: Leading[36],
    letterSpacing: Tracking.snug,
  },
  streakUnit: {
    fontFamily: FontFamily.ui,
    fontSize: FontSize.xs,
  },
  calendarStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: Spacing['4'],
    paddingTop: Spacing['3'],
  },
  dayColumn: {
    alignItems: 'center',
    gap: Spacing['1.5'],
  },
  dayDot: {
    width: 18,
    height: 18,
    borderRadius: Radius.full,
    borderWidth: Stroke.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayLabel: {
    fontFamily: FontFamily.ui,
    fontSize: FontSize.xs,
  },
  calendarCaption: {
    fontFamily: FontFamily.ui,
    fontSize: FontSize.xs,
    textAlign: 'center',
    marginTop: Spacing['2'],
  },
});
