import { useMemo } from 'react';
import { View, ScrollView, Switch, StyleSheet } from 'react-native';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { AppText as Text } from '@/components/ui/AppText';
import { getSettingsCardStyle } from '@/components/settings/SettingsSectionHeader';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PAGE_FRAME } from '@/lib/adaptive-layout';
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated';
import { Duration, Ease, Delay } from '@/constants/animations';
import { useRouter } from 'expo-router';
import { format } from 'date-fns';
import {
  CheckIcon,
  SunDimIcon,
  SunIcon,
  SparkleIcon,
  StarIcon,
} from '@/components/icons';
import { FontFamily, FontSize, Leading } from '@/constants/fonts';
import { Corner, Radius } from '@/constants/radius';
import { Spacing, IconSize, IconWeight, Stroke, Size } from '@/constants/spacing';
import { Typography } from '@/constants/typography';
import { alpha, Button } from '@/components/ui';
import { accentFillInk } from '@/constants/contrast';
import { useTheme } from '@/lib/theme';
import { useGuardedBack } from '@/hooks/useGuardedBack';
import { useCalendarNow } from '@/hooks/useCalendarNow';
import { formatRelativeDate } from '@/lib/format-relative-date';
import { useUnfoldStore } from '@/lib/store';
import { usePremiumAccessPolicy } from '@/hooks/usePremiumAccessPolicy';
import { getReadingWeek, hasReadDevotionalToday, hasReadTodayGlobal, type ReadingWeekDay } from '@/lib/home-devotional-state';
import { STREAK_STARTS_TOMORROW_COPY } from '@/lib/streak-helpers';
import { Fixed } from '@/constants/colors';
import { Touch } from '@/lib/haptics';
import { Tint } from '@/constants/tint';

// --- Streak Society Tiers ---

interface StreakTier {
  id: string;
  name: string;
  minDays: number;
  maxDays: number; // exclusive upper bound (Infinity for top tier)
  accentColor: string;
  accentColorLight: string;
  iconComponent: 'sundim' | 'sun' | 'sparkle' | 'star';
}

const STREAK_TIERS: StreakTier[] = [
  {
    id: 'spark',
    name: 'Spark',
    minDays: 0,
    maxDays: 7,
    accentColor: '', // uses theme accent
    accentColorLight: '',
    iconComponent: 'sundim',
  },
  {
    id: 'glow',
    name: 'Glow',
    minDays: 7,
    maxDays: 30,
    accentColor: '',
    accentColorLight: '',
    iconComponent: 'sun',
  },
  {
    id: 'shine',
    name: 'Shine',
    minDays: 30,
    maxDays: 90,
    accentColor: '',
    accentColorLight: '',
    iconComponent: 'sparkle',
  },
  {
    id: 'radiance',
    name: 'Radiance',
    minDays: 90,
    maxDays: Infinity,
    accentColor: '',
    accentColorLight: '',
    iconComponent: 'star',
  },
];

function getCurrentTier(streak: number): StreakTier {
  for (let i = STREAK_TIERS.length - 1; i >= 0; i--) {
    if (streak >= STREAK_TIERS[i].minDays) {
      return STREAK_TIERS[i];
    }
  }
  return STREAK_TIERS[0];
}

function getNextTier(currentTier: StreakTier): StreakTier | null {
  const index = STREAK_TIERS.findIndex((t) => t.id === currentTier.id);
  if (index < STREAK_TIERS.length - 1) {
    return STREAK_TIERS[index + 1];
  }
  return null;
}

function getTierProgress(streak: number, tier: StreakTier): number {
  const nextTier = getNextTier(tier);
  if (!nextTier) return 1; // Top tier, always full
  const range = nextTier.minDays - tier.minDays;
  const progress = streak - tier.minDays;
  return Math.min(progress / range, 1);
}

/** Renders the correct icon for a tier */
function TierIcon({
  tier,
  size,
  color,
  weight,
}: {
  tier: StreakTier;
  size: number;
  color: string;
  weight: 'light' | 'fill';
}) {
  switch (tier.iconComponent) {
    case 'sundim':
      return <SunDimIcon size={size} color={color} weight={weight} />;
    case 'sun':
      return <SunIcon size={size} color={color} weight={weight} />;
    case 'sparkle':
      return <SparkleIcon size={size} color={color} weight={weight} />;
    case 'star':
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

/** Seven labels share one row, so they stop growing before they touch. */
const WEEK_LABEL_MAX_SCALE = 1.8;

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
            maxFontSizeMultiplier={WEEK_LABEL_MAX_SCALE}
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
  const { colors, isDark } = useTheme();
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

  // Streak Society tier calculations
  const currentTier = useMemo(() => getCurrentTier(streak), [streak]);
  const nextTier = useMemo(() => getNextTier(currentTier), [currentTier]);
  const tierProgress = useMemo(() => getTierProgress(streak, currentTier), [streak, currentTier]);
  const tierColor = colors.accent;

  return (
    <SafeAreaView style={[ssStyles.flex1, { backgroundColor: colors.background }]} edges={['top', 'bottom', 'left', 'right']}>
      {/* Header */}
      <ScreenHeader title="Your streak" onBack={handleBack} />

      <ScrollView style={ssStyles.flex1} contentContainerStyle={[PAGE_FRAME, ssStyles.scrollContent]}>
        {/* No streak yet, or one that ended: one invitation, and no zeros to look at. */}
        {streak === 0 ? (
          <Animated.View
            entering={reducedMotion ? undefined : FadeInDown.duration(Duration.normal).easing(Ease.out)}
            style={[ssStyles.tierCard, { backgroundColor: colors.backgroundElevated, borderColor: isDark ? alpha(colors.accent, Tint.line) : alpha(colors.accent, Tint.firm) }]}
          >
            <View style={[ssStyles.tierIconCircle, { backgroundColor: isDark ? alpha(colors.accent, Tint.fill) : alpha(colors.accent, Tint.soft) }]}>
              <TierIcon tier={currentTier} size={IconSize['2xl']} color={tierColor} weight={IconWeight.base} />
            </View>
            <Text style={[ssStyles.inviteTitle, { color: colors.text }]}>
              {hasReadToday ? STREAK_STARTS_TOMORROW_COPY : longestStreak > 0 ? 'Start again with one reading.' : 'It starts with one reading.'}
            </Text>
            <Text style={[ssStyles.inviteBody, { color: colors.textMuted }]}>
              {lastReadDate && !hasReadToday
                ? `Last reading: ${formatRelativeDate(lastReadDate, calendarNow)}`
                : 'A missed day now and then won’t end it.'}
            </Text>
            {!hasReadToday ? (
              <Button
                size="md"
                label="Go to Today"
                onPress={() => router.dismissTo('/(tabs)/(today)')}
                style={ssStyles.startButton}
              />
            ) : null}
          </Animated.View>
        ) : (
          <>
            {/* Streak Society Tier Card */}
            <Animated.View
              entering={reducedMotion ? undefined : FadeInDown.duration(Duration.normal).easing(Ease.out)}
              style={[ssStyles.tierCard, { backgroundColor: colors.backgroundElevated, borderColor: isDark ? alpha(colors.accent, Tint.line) : alpha(colors.accent, Tint.firm) }]}
            >
              {/* The day count leads; the level sits under it. */}
              <View style={ssStyles.tierTopRow}>
                <View
                  accessible
                  accessibilityLabel={`${days(streak)} in a row. ${currentTier.name}`}
                  style={ssStyles.flex1}
                >
                  <Text style={[ssStyles.streakCount, { color: colors.text }]}>{days(streak)}</Text>
                  <Text style={[ssStyles.streakLevel, { color: tierColor }]}>{currentTier.name}</Text>
                </View>
                <View style={[ssStyles.tierIconCircle, { backgroundColor: isDark ? alpha(colors.accent, Tint.fill) : alpha(colors.accent, Tint.soft) }]}>
                  <TierIcon
                    tier={currentTier}
                    size={IconSize['2xl']}
                    color={tierColor}
                    weight={streak >= 7 ? IconWeight.on : IconWeight.base}
                  />
                </View>
              </View>

              {/* After a reinstall the streak can come before the readings; show no empty week then. */}
              {week.some((day) => day.read) ? <WeekRow week={week} /> : null}

              {/* Progress bar to next tier */}
              {nextTier ? (
                <View style={ssStyles.progressSection}>
                  <View style={[ssStyles.progressTrack, { backgroundColor: isDark ? alpha(colors.text, Tint.soft) : alpha(colors.text, Tint.faint) }]}>
                    <View
                      style={[ssStyles.progressFill, { width: `${Math.max(tierProgress * 100, 2)}%`, backgroundColor: tierColor }]}
                    />
                  </View>
                  <View style={ssStyles.progressLabelsRow}>
                    <Text style={[ssStyles.progressLabel, { color: colors.textMuted }]}>
                      {`${days(nextTier.minDays - streak)} to ${nextTier.name}`}
                    </Text>
                    <Text style={[ssStyles.progressLabel, { color: colors.textMuted }]}>
                      {hasReadToday || week[6].read || hasReadTodayGlobal({ streakLastReadDate: lastReadDate, now: calendarNow }) ? 'Read today' : 'Not read yet today'}
                    </Text>
                  </View>
                </View>
              ) : (
                <View style={ssStyles.legendarySection}>
                  <Text style={[ssStyles.legendaryText, { color: tierColor }]}>
                    You've reached the last milestone
                  </Text>
                </View>
              )}
            </Animated.View>

            {/* Tier roadmap - all 4 tiers shown as a row */}
            <Animated.View entering={reducedMotion ? undefined : FadeInDown.duration(Duration.normal).delay(Delay.sm).easing(Ease.out)} style={ssStyles.tierRoadmapRow}>
              {STREAK_TIERS.map((tier) => {
                const isActive = tier.id === currentTier.id;
                const isPast = tier.minDays < currentTier.minDays;
                const iconColor = isActive || isPast ? colors.accent : colors.textHint;

                return (
                  <View
                    key={tier.id}
                    accessible
                    accessibilityLabel={`${tier.name}, ${tier.maxDays === Infinity ? `${tier.minDays} days or more` : `${tier.minDays} to ${tier.maxDays - 1} days`}${isActive ? ', where you are now' : isPast ? ', reached' : ''}`}
                    style={[
                      ssStyles.tierRoadmapItem,
                      {
                        backgroundColor: isActive
                          ? (isDark ? alpha(colors.accent, Tint.faint) : alpha(colors.accent, Tint.whisper))
                          : 'transparent',
                        borderWidth: isActive ? Stroke.line : 0,
                        borderColor: isActive
                          ? (isDark ? alpha(colors.accent, Tint.line) : alpha(colors.accent, Tint.firm))
                          : 'transparent',
                      },
                    ]}
                  >
                    <TierIcon
                      tier={tier}
                      size={IconSize.lg}
                      color={iconColor}
                      weight={isActive || isPast ? IconWeight.on : IconWeight.base}
                    />
                    <Text
                      numberOfLines={1}
                      maxFontSizeMultiplier={TIER_LABEL_MAX_SCALE}
                      style={[
                        ssStyles.tierRoadmapName,
                        {
                          fontFamily: isActive ? FontFamily.uiSemiBold : FontFamily.ui,
                          color: isActive ? colors.text : isPast ? colors.textMuted : colors.textMuted,
                        },
                      ]}
                    >
                      {tier.name}
                    </Text>
                    <Text numberOfLines={1} maxFontSizeMultiplier={TIER_LABEL_MAX_SCALE} style={[ssStyles.tierRoadmapRange, { color: colors.textMuted }]}>
                      {tier.maxDays === Infinity ? `${tier.minDays}+` : `${tier.minDays}-${tier.maxDays - 1}`}
                    </Text>
                  </View>
                );
              })}
            </Animated.View>
          </>
        )}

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
            <Switch
              value={weekendAmnesty}
              onValueChange={handleToggleAmnesty}
              trackColor={{ false: colors.border, true: colors.accent }}
              thumbColor={Fixed.white}
              // Web only: the ON thumb otherwise falls back to RN-web's teal.
              activeThumbColor={Fixed.white}
              accessibilityRole="switch"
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

/** Four levels share one row, so their names stop growing before they touch. */
const TIER_LABEL_MAX_SCALE = 1.35;

const ssStyles = StyleSheet.create({
  flex1: {
    flex: 1,
  },
  scrollContent: {
    padding: Spacing['6'],
    paddingBottom: Spacing[24],
  },
  tierCard: {
    borderRadius: Corner.cardPanel,
    borderWidth: Stroke.line,
    padding: Spacing['6'],
    marginBottom: Spacing['6'],
    overflow: 'hidden',
  },
  inviteTitle: { fontFamily: FontFamily.display, fontSize: FontSize.headline, marginTop: Spacing['4'] },
  inviteBody: { fontFamily: FontFamily.ui, fontSize: FontSize.subhead, marginTop: Spacing['1'] },
  tierTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  tierIconCircle: {
    width: Size.large,
    height: Size.large,
    borderRadius: Radius.full,
    justifyContent: 'center',
    alignItems: 'center',
  },
  streakCount: {
    fontFamily: FontFamily.display,
    fontSize: FontSize.display,
    lineHeight: Leading[48],
    fontVariant: ['tabular-nums'],
  },
  streakLevel: { fontFamily: FontFamily.uiMedium, fontSize: FontSize.subhead },
  weekRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: Spacing['5'] },
  weekDay: { alignItems: 'center', gap: Spacing['1'] },
  weekDot: {
    width: 26,
    height: 26,
    borderRadius: Radius.full,
    borderWidth: Stroke.strong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekLabel: { fontFamily: FontFamily.uiMedium, fontSize: FontSize.xs },
  progressSection: {
    marginTop: Spacing['5'],
  },
  progressTrack: {
    height: 4,
    borderRadius: Radius.full,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: Corner.track,
  },
  progressLabelsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    columnGap: Spacing['3'],
    marginTop: Spacing['2'],
  },
  progressLabel: {
    fontFamily: FontFamily.ui,
    fontSize: FontSize.xs, lineHeight: Leading[16],
  },
  legendarySection: {
    marginTop: Spacing['4'],
  },
  legendaryText: {
    fontFamily: FontFamily.uiMedium,
    fontSize: FontSize.footnote,
    textAlign: 'center',
  },
  startButton: {
    marginTop: Spacing['4'],
  },
  tierRoadmapRow: {
    flexDirection: 'row',
    gap: Spacing['2'],
    marginBottom: Spacing['6'],
  },
  tierRoadmapItem: {
    flex: 1,
    alignItems: 'center',
    borderRadius: Corner.row,
    paddingVertical: Spacing['2.5'],
  },
  tierRoadmapName: {
    fontSize: FontSize.xs,
    marginTop: Spacing[1],
  },
  tierRoadmapRange: {
    fontFamily: FontFamily.ui,
    fontSize: FontSize.xs,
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
    fontFamily: FontFamily.uiMedium,
    fontSize: FontSize.subhead,
  },
  factDetail: {
    fontFamily: FontFamily.ui,
    fontSize: FontSize.footnote,
    lineHeight: Leading[18],
    marginTop: Spacing['0.5'],
  },
  factValue: {
    fontFamily: FontFamily.uiMedium,
    fontSize: FontSize.subhead,
    fontVariant: ['tabular-nums'],
  },
});
