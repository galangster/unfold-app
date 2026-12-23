import { useMemo, useState } from 'react';
import { View, TouchableOpacity, ScrollView, Switch, StyleSheet } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PAGE_FRAME } from '@/lib/adaptive-layout';
import Animated, { FadeIn, FadeInDown, FadeOut, useReducedMotion } from 'react-native-reanimated';
import { Duration, Ease, Delay } from '@/constants/animations';
import * as Haptics from 'expo-haptics';
import {
  CaretLeftIcon,
  SunDimIcon,
  SunIcon,
  SparkleIcon,
  StarIcon,
  SnowflakeIcon,
  CalendarIcon,
  InfoIcon,
} from '@/components/icons';
import { FontFamily, FontSize, Tracking, Leading } from '@/constants/fonts';
import { Radius } from '@/constants/radius';
import { Spacing, PressOpacity, IconSize } from '@/constants/spacing';
import { Typography } from '@/constants/typography';
import { alpha } from '@/components/ui';
import { useTheme } from '@/lib/theme';
import { useGuardedBack } from '@/hooks/useGuardedBack';
import { useCalendarNow } from '@/hooks/useCalendarNow';
import { useUnfoldStore } from '@/lib/store';
import { usePremiumAccessPolicy } from '@/hooks/usePremiumAccessPolicy';
import { hasReadDevotionalToday } from '@/lib/home-devotional-state';
import { STREAK_STARTS_TOMORROW_COPY, startsTomorrow } from '@/lib/streak-helpers';
import { Fixed } from '@/constants/colors';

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

type StatTooltipId = 'best' | 'freezes' | 'toFreeze';

export default function StreakSettingsScreen() {
  const guardedBack = useGuardedBack();
  const { colors, isDark } = useTheme();
  const reducedMotion = useReducedMotion();
  const [activeTooltip, setActiveTooltip] = useState<StatTooltipId | null>(null);

  const streak = useUnfoldStore((s) => s.streakCurrent);
  const longestStreak = useUnfoldStore((s) => s.streakLongest);
  const freezes = useUnfoldStore((s) => s.streakFreezes);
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
  const toggleWeekendAmnesty = useUnfoldStore((s) => s.toggleWeekendAmnesty);

  const handleBack = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    guardedBack();
  };

  const handleStatTap = (id: StatTooltipId) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setActiveTooltip((prev) => (prev === id ? null : id));
  };

  const handleToggleAmnesty = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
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
      <View style={[PAGE_FRAME, ssStyles.header]}>
        <TouchableOpacity activeOpacity={PressOpacity.default} onPress={handleBack} style={ssStyles.backButton} accessibilityLabel="Go back" accessibilityRole="button">
          <CaretLeftIcon size={IconSize['2xl']} color={colors.text} weight="light" />
        </TouchableOpacity>
        <Text style={[ssStyles.headerTitle, { color: colors.text }]}>
          Streak Settings
        </Text>
      </View>

      <ScrollView style={ssStyles.flex1} contentContainerStyle={[PAGE_FRAME, ssStyles.scrollContent]}>
        {/* Streak Society Tier Card */}
        <Animated.View
          entering={reducedMotion ? undefined : FadeInDown.duration(Duration.normal).easing(Ease.out)}
          style={[ssStyles.tierCard, { backgroundColor: colors.inputBackground, borderColor: isDark ? alpha(colors.accent, 0.2) : alpha(colors.accent, 0.12) }]}
        >
          {/* Top section: tier icon + name + streak count */}
          <View style={ssStyles.tierTopRow}>
            <View style={ssStyles.tierLeftGroup}>
              <View style={[ssStyles.tierIconCircle, { backgroundColor: isDark ? alpha(colors.accent, 0.1) : alpha(colors.accent, 0.08) }]}>
                <TierIcon
                  tier={currentTier}
                  size={IconSize['2xl']}
                  color={tierColor}
                  weight={streak >= 7 ? 'fill' : 'light'}
                />
              </View>
              <View>
                <Text style={[ssStyles.tierSocietyLabel, { color: colors.textMuted }]}>
                  Streak Society
                </Text>
                <Text style={[ssStyles.tierName, { color: tierColor }]}>
                  {currentTier.name}
                </Text>
              </View>
            </View>

            {/* Streak count */}
            <View style={ssStyles.streakCountRight}>
              <Text style={[ssStyles.streakCountNumber, { color: colors.text }]}>
                {streak}
              </Text>
              <Text style={[ssStyles.streakCountUnit, { color: colors.textMuted }]}>
                {streak === 1 ? 'day' : 'days'}
              </Text>
            </View>
          </View>

          {/* Progress bar to next tier */}
          {nextTier ? (
            <View style={ssStyles.progressSection}>
              <View style={[ssStyles.progressTrack, { backgroundColor: isDark ? alpha(colors.text, 0.08) : alpha(colors.text, 0.06) }]}>
                <View
                  style={[ssStyles.progressFill, { width: `${Math.max(tierProgress * 100, 2)}%`, backgroundColor: tierColor }]}
                />
              </View>
              <View style={ssStyles.progressLabelsRow}>
                <Text style={[ssStyles.progressLabel, { color: colors.textMuted }]}>
                  {nextTier.minDays - streak} days to {nextTier.name}
                </Text>
                <Text style={[ssStyles.progressLabel, { color: colors.textMuted }]}>
                  {nextTier.minDays} days
                </Text>
              </View>
            </View>
          ) : (
            <View style={ssStyles.legendarySection}>
              <Text style={[ssStyles.legendaryText, { color: tierColor }]}>
                Legendary status achieved
              </Text>
            </View>
          )}

          {/* Last read info */}
          <Text style={[ssStyles.lastReadText, { color: colors.textMuted }]}>
            {lastReadDate
              ? `Last devotional: ${new Date(lastReadDate).toLocaleDateString()}`
              : startsTomorrow(streak, hasReadToday)
                ? STREAK_STARTS_TOMORROW_COPY
                : 'Start your streak by completing a devotional'}
          </Text>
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
                style={[
                  ssStyles.tierRoadmapItem,
                  {
                    backgroundColor: isActive
                      ? (isDark ? alpha(colors.accent, 0.06) : alpha(colors.accent, 0.03))
                      : 'transparent',
                    borderWidth: isActive ? 1 : 0,
                    borderColor: isActive
                      ? (isDark ? alpha(colors.accent, 0.2) : alpha(colors.accent, 0.12))
                      : 'transparent',
                  },
                ]}
              >
                <TierIcon
                  tier={tier}
                  size={IconSize.lg}
                  color={iconColor}
                  weight={isActive || isPast ? 'fill' : 'light'}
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

        {/* Stats Grid */}
        <View style={ssStyles.statsGrid}>
          {/* Best Streak */}
          <View style={ssStyles.flex1}>
            <TouchableOpacity activeOpacity={PressOpacity.default}
              onPress={() => handleStatTap('best')}
              style={[
                ssStyles.statButton,
                {
                  backgroundColor: colors.inputBackground,
                  borderWidth: activeTooltip === 'best' ? 1 : 0,
                  borderColor: activeTooltip === 'best' ? colors.border : 'transparent',
                },
              ]}
            >
              <SunIcon size={IconSize['2xl']} color={colors.accent} weight="light" />
              <Text style={[ssStyles.statValue, { color: colors.text }]}>
                {longestStreak}
              </Text>
              <Text style={[ssStyles.statLabel, { color: colors.textMuted }]}>
                Best Streak
              </Text>
            </TouchableOpacity>
            {activeTooltip === 'best' && (
              <Animated.View
                entering={reducedMotion ? undefined : FadeIn.duration(Duration.normal).easing(Ease.out)}
                exiting={reducedMotion ? undefined : FadeOut.duration(Duration.fast).easing(Ease.out)}
                style={[ssStyles.tooltipBubble, { backgroundColor: colors.inputBackground, borderColor: colors.border }]}
              >
                <Text style={[ssStyles.tooltipText, { color: colors.textMuted }]}>
                  Your longest consecutive streak of daily devotionals
                </Text>
              </Animated.View>
            )}
          </View>

          {/* Freezes */}
          <View style={ssStyles.flex1}>
            <TouchableOpacity activeOpacity={PressOpacity.default}
              onPress={() => handleStatTap('freezes')}
              style={[
                ssStyles.statButton,
                {
                  backgroundColor: colors.inputBackground,
                  borderWidth: activeTooltip === 'freezes' ? 1 : 0,
                  borderColor: activeTooltip === 'freezes' ? colors.border : 'transparent',
                },
              ]}
            >
              <SnowflakeIcon size={IconSize['2xl']} color={colors.textSubtle} weight="light" />
              <Text style={[ssStyles.statValue, { color: colors.text }]}>
                {freezes}
              </Text>
              <Text style={[ssStyles.statLabel, { color: isPremium ? colors.textMuted : colors.textMuted }]}>
                {isPremium ? 'Freezes' : 'Premium'}
              </Text>
            </TouchableOpacity>
            {activeTooltip === 'freezes' && (
              <Animated.View
                entering={reducedMotion ? undefined : FadeIn.duration(Duration.normal).easing(Ease.out)}
                exiting={reducedMotion ? undefined : FadeOut.duration(Duration.fast).easing(Ease.out)}
                style={[ssStyles.tooltipBubble, { backgroundColor: colors.inputBackground, borderColor: colors.border }]}
              >
                <Text style={[ssStyles.tooltipText, { color: colors.textMuted }]}>
                  Freezes protect your streak if you miss a day. They're used automatically.
                </Text>
              </Animated.View>
            )}
          </View>

          {/* Days to Freeze */}
          <View style={ssStyles.flex1}>
            <TouchableOpacity activeOpacity={PressOpacity.default}
              onPress={() => handleStatTap('toFreeze')}
              style={[
                ssStyles.statButton,
                {
                  backgroundColor: colors.inputBackground,
                  borderWidth: activeTooltip === 'toFreeze' ? 1 : 0,
                  borderColor: activeTooltip === 'toFreeze' ? colors.border : 'transparent',
                },
              ]}
            >
              <CalendarIcon size={IconSize['2xl']} color={colors.textSubtle} weight="light" />
              <Text style={[ssStyles.statValue, { color: colors.text }]}>
                {daysUntilFreeze}
              </Text>
              <Text style={[ssStyles.statLabel, { color: colors.textMuted }]}>
                Till Freeze
              </Text>
            </TouchableOpacity>
            {activeTooltip === 'toFreeze' && (
              <Animated.View
                entering={reducedMotion ? undefined : FadeIn.duration(Duration.normal).easing(Ease.out)}
                exiting={reducedMotion ? undefined : FadeOut.duration(Duration.fast).easing(Ease.out)}
                style={[ssStyles.tooltipBubble, { backgroundColor: colors.inputBackground, borderColor: colors.border }]}
              >
                <Text style={[ssStyles.tooltipText, { color: colors.textMuted }]}>
                  Complete {daysUntilFreeze} more {daysUntilFreeze === 1 ? 'day' : 'days'} to earn your next streak freeze
                </Text>
              </Animated.View>
            )}
          </View>
        </View>

        {/* Weekend Amnesty Toggle */}
        <View style={[ssStyles.amnestyCard, { backgroundColor: colors.inputBackground }]}>
          <View style={ssStyles.amnestyRow}>
            <View style={ssStyles.flex1}>
              <Text style={[ssStyles.amnestyTitle, { color: colors.text }]}>
                Weekend Amnesty
              </Text>
              <Text style={[ssStyles.amnestyDescription, { color: colors.textMuted }]}>
                Saturdays and Sundays won't break your streak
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
              accessibilityLabel="Weekend amnesty"
              accessibilityState={{ checked: weekendAmnesty }}
            />
          </View>
        </View>

        {/* Info Section */}
        <View style={[ssStyles.infoCard, { backgroundColor: colors.inputBackground }]}>
          <InfoIcon size={IconSize.lg} color={colors.textMuted} weight="light" style={ssStyles.infoIcon} />
          <View style={ssStyles.flex1}>
            <Text style={[ssStyles.infoText, { color: colors.textMuted }]}>
              {isPremium
                ? 'Complete a 7-day streak to earn a freeze. Freezes automatically protect your streak if you miss a day.'
                : 'Freezes are a Premium feature.'}
            </Text>
          </View>
        </View>

        {/* Weekly grace day — everyone gets this, premium or not */}
        <View style={[ssStyles.infoCard, { backgroundColor: colors.inputBackground }]}>
          <CalendarIcon size={IconSize.lg} color={colors.textMuted} weight="light" style={ssStyles.infoIcon} />
          <View style={ssStyles.flex1}>
            <Text style={[ssStyles.infoText, { color: colors.textMuted }]}>
              Weekly grace day: one missed weekday per week is forgiven for everyone, on top of Weekend Amnesty.
            </Text>
          </View>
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
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing['4'],
    paddingVertical: Spacing['3'],
  },
  backButton: {
    padding: Spacing['2'],
  },
  headerTitle: {
    fontFamily: FontFamily.uiSemiBold,
    fontSize: FontSize.body,
    marginLeft: Spacing['3'],
  },
  scrollContent: {
    padding: Spacing['6'],
    paddingBottom: Spacing[24],
  },
  tierCard: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: Spacing['6'],
    marginBottom: Spacing['6'],
    overflow: 'hidden',
  },
  tierTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  tierLeftGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing['3'],
  },
  tierIconCircle: {
    width: 48,
    height: 48,
    borderRadius: Radius['2xl'],
    justifyContent: 'center',
    alignItems: 'center',
  },
  tierSocietyLabel: {
    ...Typography.cardMeta,
  },
  tierName: {
    fontFamily: FontFamily.display,
    fontSize: FontSize.title,
    marginTop: Spacing.px,
  },
  streakCountRight: {
    alignItems: 'flex-end',
  },
  streakCountNumber: {
    fontFamily: FontFamily.uiSemiBold,
    fontSize: FontSize.hero,
    letterSpacing: Tracking.display,
    fontVariant: ['tabular-nums'],
  },
  streakCountUnit: {
    fontFamily: FontFamily.ui,
    fontSize: FontSize.xs,
    marginTop: -Spacing['0.5'],
  },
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
    borderRadius: Radius.bar,
  },
  progressLabelsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: Spacing['1.5'],
  },
  progressLabel: {
    fontFamily: FontFamily.ui,
    fontSize: FontSize.micro,
  },
  legendarySection: {
    marginTop: Spacing['4'],
  },
  legendaryText: {
    fontFamily: FontFamily.uiMedium,
    fontSize: FontSize.footnote,
    textAlign: 'center',
  },
  lastReadText: {
    fontFamily: FontFamily.ui,
    fontSize: FontSize.xs,
    marginTop: Spacing['3'],
    textAlign: 'center',
  },
  tierRoadmapRow: {
    flexDirection: 'row',
    gap: Spacing['2'],
    marginBottom: Spacing['6'],
  },
  tierRoadmapItem: {
    flex: 1,
    alignItems: 'center',
    borderRadius: Radius.chip,
    paddingVertical: Spacing['2.5'],
  },
  tierRoadmapName: {
    fontSize: FontSize.micro,
    marginTop: Spacing[1],
  },
  tierRoadmapRange: {
    fontFamily: FontFamily.ui,
    fontSize: FontSize.micro,
    marginTop: Spacing.px,
  },
  statsGrid: {
    flexDirection: 'row',
    gap: Spacing['3'],
    marginBottom: Spacing['6'],
  },
  statButton: {
    borderRadius: Radius.md,
    padding: Spacing['4'],
    alignItems: 'center',
  },
  statValue: {
    fontFamily: FontFamily.uiSemiBold,
    fontSize: FontSize['2xl'],
    marginTop: Spacing['2'],
    fontVariant: ['tabular-nums'],
  },
  statLabel: {
    fontFamily: FontFamily.ui,
    fontSize: FontSize.xs,
  },
  tooltipBubble: {
    borderWidth: 1,
    borderRadius: Radius.chip,
    padding: Spacing['3'],
    marginTop: Spacing['2'],
  },
  tooltipText: {
    fontFamily: FontFamily.ui,
    fontSize: FontSize.xs,
    lineHeight: Leading[18],
  },
  amnestyCard: {
    borderRadius: Radius.lg,
    padding: Spacing['5'],
  },
  amnestyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing['4'],
  },
  amnestyTitle: {
    fontFamily: FontFamily.uiSemiBold,
    fontSize: FontSize.base,
  },
  amnestyDescription: {
    fontFamily: FontFamily.ui,
    fontSize: FontSize.footnote,
    marginTop: Spacing[1],
    lineHeight: Leading[18],
  },
  infoCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginTop: Spacing['6'],
    padding: Spacing['4'],
    borderRadius: Radius.md,
  },
  infoIcon: {
    marginRight: Spacing['3'],
    marginTop: Spacing['0.5'],
  },
  infoText: {
    fontFamily: FontFamily.ui,
    fontSize: FontSize.footnote,
    lineHeight: Leading[18],
  },
});
