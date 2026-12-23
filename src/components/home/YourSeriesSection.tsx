import React from 'react';
import { View, TouchableOpacity, StyleSheet } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { useRouter } from 'expo-router';
import Animated, { FadeIn, useReducedMotion } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { CaretRightIcon } from '@/components/icons';
import { FontFamily, FontSize, Leading } from '@/constants/fonts';
import { useTheme } from '@/lib/theme';
import { Radius } from '@/constants/radius';
import { Spacing, PressOpacity, IconSize } from '@/constants/spacing';
import { Delay, Duration, Ease } from '@/constants/animations';
import { useUnfoldStore, type Devotional } from '@/lib/store';
import { Typography } from '@/constants/typography';
import { GlassSurface } from '@/components/ui/GlassSurface';

function SeriesCard({
  devotional,
  colors,
  onPress,
}: {
  devotional: Devotional;
  colors: ReturnType<typeof useTheme>['colors'];
  onPress: () => void;
}) {
  const completedDays = (devotional.days ?? []).filter((d) => d.isRead).length;
  const progress = devotional.totalDays > 0 ? (completedDays / devotional.totalDays) * 100 : 0;

  return (
    <TouchableOpacity
      activeOpacity={PressOpacity.default}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${devotional.title}, Day ${devotional.currentDay} of ${devotional.totalDays}`}
    >
      <GlassSurface radius={Radius.md} style={styles.seriesCard}>
        <Text
          style={[styles.seriesTitle, { color: colors.text }]}
          numberOfLines={1}
        >
          {devotional.title}
        </Text>

        <Text
          style={[styles.seriesDayLabel, { color: colors.textMuted }]}
        >
          Day {devotional.currentDay} of {devotional.totalDays}
        </Text>

        {/* Progress bar */}
        <View style={[styles.progressTrack, { backgroundColor: colors.border }]}>
          <View
            style={[
              styles.progressFill,
              {
                backgroundColor: colors.accent,
                width: `${Math.min(progress, 100)}%`,
              },
            ]}
          />
        </View>
      </GlassSurface>
    </TouchableOpacity>
  );
}

export function YourSeriesSection() {
  const router = useRouter();
  const { colors } = useTheme();
  const reducedMotion = useReducedMotion();
  const devotionals = useUnfoldStore((s) => s.devotionals);
  const setCurrentDevotional = useUnfoldStore((s) => s.setCurrentDevotional);

  if (devotionals.length === 0) return null;

  // Deduplicate by series title — keep the one with most progress (highest currentDay).
  // This prevents showing the same series twice when multiple devotionals share a title.
  const uniqueSeries = Object.values(
    devotionals.reduce<Record<string, Devotional>>((acc, d) => {
      if (!acc[d.title] || d.currentDay > acc[d.title].currentDay) {
        acc[d.title] = d;
      }
      return acc;
    }, {}),
  );

  // Sort by createdAt descending — show all unique series on home
  const recentSeries = uniqueSeries
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const handleSeriesPress = (id: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setCurrentDevotional(id);
    router.push('/(tabs)/(today)/reading');
  };

  const handleSeeAll = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.push({ pathname: '/(tabs)/(today)/past-devotionals' as any, params: { from: 'home' } });
  };

  return (
    <Animated.View
      entering={reducedMotion ? undefined : FadeIn.duration(Duration.normal).delay(Delay.md).easing(Ease.out)}
      style={styles.wrapper}
    >
      {/* Section header */}
      <View style={styles.headerRow}>
        <View style={styles.headerLeft}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>
            Your devotionals
          </Text>
        </View>

        {uniqueSeries.length > 4 && (
          <TouchableOpacity
            activeOpacity={PressOpacity.default}
            onPress={handleSeeAll}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            accessibilityRole="link"
            accessibilityLabel="See all studies"
          >
            <View style={styles.seeAllRow}>
              <Text style={[styles.seeAllText, { color: colors.textMuted }]}>
                See all
              </Text>
              <CaretRightIcon size={IconSize.xs} color={colors.textMuted} weight="bold" />
            </View>
          </TouchableOpacity>
        )}
      </View>

      {/* Series cards */}
      {recentSeries.map((devotional) => (
        <SeriesCard
          key={devotional.id}
          devotional={devotional}
          colors={colors}
          onPress={() => handleSeriesPress(devotional.id)}
        />
      ))}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    paddingHorizontal: Spacing['6'],
    marginTop: Spacing['5'],
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing['3'],
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing['1.5'],
  },
  sectionTitle: {
    ...Typography.sectionHeader,
  },
  seeAllRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing['0.5'],
  },
  seeAllText: {
    fontFamily: FontFamily.uiMedium,
    fontSize: FontSize.footnote,
  },
  seriesCard: {
    padding: Spacing['3.5'],
    marginBottom: Spacing['2'],
  },
  seriesTitle: {
    fontFamily: FontFamily.display,
    fontSize: FontSize.subhead,
    lineHeight: Leading[20],
    marginBottom: Spacing[1],
  },
  seriesDayLabel: {
    fontFamily: FontFamily.ui,
    fontSize: FontSize.xs,
    marginBottom: Spacing['2.5'],
  },
  progressTrack: {
    height: 3,
    borderRadius: Radius.full,
  },
  progressFill: {
    height: '100%',
    borderRadius: Radius.bar,
  },
});
