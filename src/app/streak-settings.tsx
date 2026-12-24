import { Arrive } from '@/lib/arrive';
import { useMemo } from 'react';
import { View, ScrollView, StyleSheet } from 'react-native';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { StreakSky } from '@/components/light/StreakSky';
import { Toggle } from '@/components/ui/Toggle';
import { AppText as Text } from '@/components/ui/AppText';
import { getSettingsCardStyle } from '@/components/settings/SettingsSectionHeader';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PAGE_FRAME } from '@/lib/adaptive-layout';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { useRouter } from 'expo-router';
import { format } from 'date-fns';
import {
  CheckIcon,
  SunDimIcon,
  SunIcon,
  SparkleIcon,
  StarIcon,
} from '@/components/icons';
import { FontFamily } from '@/constants/fonts';
import { Radius } from '@/constants/radius';
import { Spacing, IconSize, IconWeight, Stroke, Size } from '@/constants/spacing';
import { Type, Typography, TextCap } from '@/constants/typography';
import { Button } from '@/components/ui';
import { accentFillInk } from '@/constants/contrast';
import { useTheme } from '@/lib/theme';
import { useGuardedBack } from '@/hooks/useGuardedBack';
import { useCalendarNow } from '@/hooks/useCalendarNow';
import { formatRelativeDate } from '@/lib/format-relative-date';
import { useUnfoldStore } from '@/lib/store';
import { usePremiumAccessPolicy } from '@/hooks/usePremiumAccessPolicy';
import { getReadingWeek, hasReadDevotionalToday, hasReadTodayGlobal, type ReadingWeekDay } from '@/lib/home-devotional-state';
import { STREAK_LEVELS, STREAK_STARTS_TOMORROW_COPY, type StreakLevel } from '@/lib/streak-helpers';
import { Touch } from '@/lib/haptics';

const levelAt = (streak: number) => STREAK_LEVELS.filter((level) => streak >= level.minDays).length - 1;

/** A small light for each level, growing. */
function LevelIcon({
  level,
  size,
  color,
  weight,
}: {
  level: StreakLevel;
  size: number;
  color: string;
  weight: 'light' | 'fill';
}) {
  switch (level.id) {
    case 'spark':
      return <SunDimIcon size={size} color={color} weight={weight} />;
    case 'glow':
      return <SunIcon size={size} color={color} weight={weight} />;
    case 'shine':
      return <SparkleIcon size={size} color={color} weight={weight} />;
    case 'radiance':
      return <StarIcon size={size} color={color} weight={weight} />;
  }
}

const days = (count: number) => `${count} ${count === 1 ? 'day' : 'days'}`;

/** One fact per row, with its name first, so nothing needs a tap to explain it. */
function FactRow({ label, detail, value, divided }: { label: string; detail?: string; value?: string; divided?: boolean }) {
  const { colors } = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={[label, value, detail].filter(Boolean).join('. ')}
      style={[ssStyles.factRow, divided && { borderTopWidth: Stroke.hair, borderTopColor: colors.border }]}
    >
      <View style={ssStyles.flex1}>
        <Text style={[ssStyles.factLabel, { color: colors.text }]}>{label}</Text>
        {detail ? <Text style={[ssStyles.factDetail, { color: colors.textMuted }]}>{detail}</Text> : null}
      </View>
      {value ? <Text style={[ssStyles.factValue, { color: colors.text }]}>{value}</Text> : null}
    </View>
  );
}

/** The last seven days, today last and ringed. A gold dot is a day with a finished reading. */
function WeekRow({ week }: { week: ReadingWeekDay[] }) {
  const { colors } = useTheme();
  const readDays = week.filter((day) => day.read).map((day) => (day.isToday ? 'today' : format(day.date, 'EEEE')));
  return (
    <View
      accessible
      accessibilityLabel={`Read in the last seven days: ${readDays.join(', ')}`}
      style={ssStyles.weekRow}
    >
      {week.map((day) => (
        <View key={day.key} style={ssStyles.weekDay}>
          <View
            style={[
              ssStyles.weekDot,
              { backgroundColor: day.read ? colors.accent : 'transparent', borderColor: day.read || day.isToday ? colors.accent : colors.border },
            ]}
          >
            {day.read ? <CheckIcon size={IconSize.xs} color={accentFillInk(colors.accent, colors.background)} weight={IconWeight.small} /> : null}
          </View>
          <Text
            maxFontSizeMultiplier={TextCap.app}
            style={[ssStyles.weekLabel, { color: day.isToday ? colors.text : colors.textMuted }]}
          >
            {format(day.date, 'EEEEE')}
          </Text>
        </View>
      ))}
    </View>
  );
}

export default function StreakSettingsScreen() {
  const guardedBack = useGuardedBack();
  const { colors } = useTheme();
  const reducedMotion = useReducedMotion();

  const streak = useUnfoldStore((s) => s.streakCurrent);
  const longestStreak = useUnfoldStore((s) => s.streakLongest);
  const freezes = useUnfoldStore((s) => s.streakFreezes);
  const router = useRouter();
  const premiumPolicy = usePremiumAccessPolicy();
  const isPremium = premiumPolicy === 'granted';
  const weekendAmnesty = useUnfoldStore((s) => s.streakWeekendAmnesty);
  const lastReadDate = useUnfoldStore((s) => s.streakLastReadDate);
  const devotionals = useUnfoldStore((s) => s.devotionals);
  const currentDevotionalId = useUnfoldStore((s) => s.currentDevotionalId);
  // The calendar clock moves at local midnight and on foreground, so a screen
  // left open overnight stops counting yesterday's reading as today's.
  const calendarNow = useCalendarNow();
  const hasReadToday = useMemo(
    () => hasReadDevotionalToday({ devotionals, currentDevotionalId, now: calendarNow }),
    [devotionals, currentDevotionalId, calendarNow],
  );
  const week = useMemo(() => getReadingWeek(devotionals, calendarNow), [devotionals, calendarNow]);
  const toggleWeekendAmnesty = useUnfoldStore((s) => s.toggleWeekendAmnesty);

  const handleBack = () => {
    Touch.tap();
    guardedBack();
  };

  const handleToggleAmnesty = () => {
    Touch.tap();
    toggleWeekendAmnesty();
  };

  // Days until the next 7-day milestone. 7 - (streak % 7) is already 1..7, so a
  // streak sitting exactly on a milestone reports a full 7 without a special case.
  const daysUntilFreeze = streak > 0 ? 7 - (streak % 7) : 7;

  const at = levelAt(streak);
  const nextLevel = at + 1 < STREAK_LEVELS.length ? STREAK_LEVELS[at + 1] : null;
  // Any series counts, and a streak that came back after a reinstall knows its last day by itself.
  const readToday = hasReadToday || week[6].read || (streak > 0 && hasReadTodayGlobal({ streakLastReadDate: lastReadDate, now: calendarNow }));
  // Past the last level, the next hundred is what's ahead.
  const toward = nextLevel?.minDays ?? (Math.floor(streak / 100) + 1) * 100;
  const ahead = `${days(toward - streak)} to ${nextLevel?.name ?? `day ${toward}`}`;

  return (
    <SafeAreaView style={[ssStyles.flex1, { backgroundColor: colors.background }]} edges={['top', 'bottom', 'left', 'right']}>
      {/* Header */}
      <ScreenHeader title="Your streak" onBack={handleBack} />

      <ScrollView style={ssStyles.flex1} contentContainerStyle={[PAGE_FRAME, ssStyles.scrollContent]}>
        <Animated.View entering={reducedMotion ? undefined : Arrive.rise()} style={ssStyles.scene}>
          <StreakSky days={streak} toward={toward} waits={!readToday} />
          {/* No streak yet, or one that ended: one invitation, and no zeros to look at. */}
          {streak === 0 ? (
            <>
              <Text style={[ssStyles.inviteTitle, { color: colors.text }]}>
                {readToday ? STREAK_STARTS_TOMORROW_COPY : longestStreak > 0 ? 'Start again with one reading.' : 'It starts with one reading.'}
              </Text>
              <Text style={[ssStyles.line, { color: colors.textMuted }]}>
                {lastReadDate && !readToday
                  ? `Last reading: ${formatRelativeDate(lastReadDate, calendarNow)}`
                  : 'A missed day now and then won’t end it.'}
              </Text>
            </>
          ) : (
            <View
              accessible
              accessibilityLabel={`${days(streak)} in a row. ${STREAK_LEVELS[at].name}. ${ahead}. ${readToday ? 'Read today' : 'Not read yet today'}`}
              style={ssStyles.told}
            >
              <Text style={[ssStyles.streakCount, { color: colors.text }]}>{days(streak)}</Text>
              <Text style={[ssStyles.line, { color: colors.textMuted }]}>{ahead}</Text>
            </View>
          )}
          {!readToday ? (
            <Button
              size="lg"
              label="Go to Today"
              onPress={() => router.dismissTo('/(tabs)/(today)')}
              style={ssStyles.startButton}
            />
          ) : streak > 0 ? (
            <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={ssStyles.done}>
              <CheckIcon size={IconSize.xs} color={colors.accent} weight={IconWeight.small} />
              <Text style={[ssStyles.doneText, { color: colors.textMuted }]}>Read today</Text>
            </View>
          ) : null}
        </Animated.View>

        {/* After a reinstall the streak can come before the readings; show no empty week then. */}
        {streak > 0 && week.some((day) => day.read) ? <WeekRow week={week} /> : null}

        {/* The four levels: a small light, growing. */}
        {streak > 0 ? (
          <View style={ssStyles.levels}>
            {STREAK_LEVELS.map((level, index) => {
              const isActive = index === at;
              const reached = index <= at;
              const last = index + 1 < STREAK_LEVELS.length ? STREAK_LEVELS[index + 1].minDays - 1 : null;
              return (
                <View
                  key={level.id}
                  accessible
                  accessibilityLabel={`${level.name}, ${last === null ? `${level.minDays} days or more` : `${level.minDays} to ${last} days`}${isActive ? ', where you are now' : reached ? ', reached' : ''}`}
                  style={ssStyles.level}
                >
                  <LevelIcon
                    level={level}
                    size={IconSize.lg}
                    color={reached ? colors.accent : colors.textHint}
                    weight={reached ? IconWeight.on : IconWeight.base}
                  />
                  <Text
                    numberOfLines={1}
                    maxFontSizeMultiplier={TextCap.control}
                    style={[
                      ssStyles.levelName,
                      { fontFamily: isActive ? FontFamily.uiSemiBold : FontFamily.ui, color: isActive ? colors.text : colors.textMuted },
                    ]}
                  >
                    {level.name}
                  </Text>
                  <Text numberOfLines={1} maxFontSizeMultiplier={TextCap.control} style={[ssStyles.levelRange, { color: colors.textMuted }]}>
                    {last === null ? `${level.minDays}+` : `${level.minDays}-${last}`}
                  </Text>
                </View>
              );
            })}
          </View>
        ) : null}

        {/* Before the first streak these would all be zeros. */}
        {longestStreak > 0 || freezes > 0 ? (
          <View style={[getSettingsCardStyle(colors), ssStyles.factCard]}>
            <FactRow label="Best streak" value={days(longestStreak)} />
            {isPremium || freezes > 0 ? <FactRow divided label="Freezes saved" value={String(freezes)} /> : null}
            {isPremium ? <FactRow divided label="Next freeze" value={`In ${days(daysUntilFreeze)}`} /> : null}
          </View>
        ) : null}

        <Text accessibilityRole="header" style={[ssStyles.sectionTitle, { color: colors.text }]}>
          If you miss a day
        </Text>
        <View style={[getSettingsCardStyle(colors), ssStyles.factCard]}>
          <View style={ssStyles.factRow}>
            <View style={ssStyles.flex1}>
              <Text style={[ssStyles.factLabel, { color: colors.text }]}>Weekends off</Text>
              <Text style={[ssStyles.factDetail, { color: colors.textMuted }]}>
                Missing Saturday or Sunday won't end your streak.
              </Text>
            </View>
            <Toggle
              value={weekendAmnesty}
              onValueChange={handleToggleAmnesty}
              accessibilityLabel="Weekends off"
              accessibilityHint="Missing Saturday or Sunday won't end your streak"
              accessibilityState={{ checked: weekendAmnesty }}
            />
          </View>
          <FactRow divided label="Weekly grace day" detail="One missed weekday each week is forgiven." />
          <FactRow
            divided
            label="Freezes"
            detail={
              isPremium
                ? 'You earn one every 7 days in a row. It covers another missed day on its own.'
                : 'With Premium, you earn one every 7 days in a row. It covers another missed day on its own.'
            }
          />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const ssStyles = StyleSheet.create({
  flex1: {
    flex: 1,
  },
  scrollContent: {
    padding: Spacing['6'],
    paddingBottom: Spacing[24],
  },
  scene: { alignItems: 'center', marginBottom: Spacing['8'] },
  told: { alignItems: 'center' },
  inviteTitle: { ...Type.block.title.headline, marginTop: Spacing['4'], textAlign: 'center' },
  line: { ...Type.block.text.subhead, marginTop: Spacing['1'], textAlign: 'center' },
  streakCount: {
    ...Type.block.title.display,
    marginTop: Spacing['4'],
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
  },
  weekRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: Spacing['8'] },
  weekDay: { alignItems: 'center', gap: Spacing['1'] },
  weekDot: {
    width: 26,
    height: 26,
    borderRadius: Radius.full,
    borderWidth: Stroke.strong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekLabel: { ...Type.line.medium.xs },
  done: { flexDirection: 'row', alignItems: 'center', gap: Spacing['1.5'], marginTop: Spacing['4'] },
  doneText: { ...Type.line.text.sm },
  startButton: {
    marginTop: Spacing['6'],
  },
  levels: {
    flexDirection: 'row',
    gap: Spacing['1'],
    marginBottom: Spacing['8'],
  },
  level: {
    flex: 1,
    alignItems: 'center',
  },
  levelName: {
    ...Type.line.text.xs,
    marginTop: Spacing[1],
  },
  levelRange: {
    ...Type.line.text.xs,
    marginTop: Spacing.px,
  },
  sectionTitle: {
    ...Typography.sectionHeader,
    marginBottom: Spacing['3'],
  },
  factCard: {
    paddingHorizontal: Spacing['5'],
  },
  factRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing['4'],
    minHeight: Size.field,
    paddingVertical: Spacing['3.5'],
  },
  factLabel: {
    ...Type.line.medium.subhead,
  },
  factDetail: {
    ...Type.block.text.footnote,
    marginTop: Spacing['0.5'],
  },
  factValue: {
    ...Type.line.medium.subhead,
    fontVariant: ['tabular-nums'],
  },
});
