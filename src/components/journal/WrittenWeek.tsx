import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { cancelAnimation, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { Breathing } from '@/components/light/Breathing';
import { LightPool } from '@/components/light/LightPool';
import { WeekThread } from '@/components/light/WeekThread';
import { useLight } from '@/components/light/useLight';
import { AppText as Text } from '@/components/ui/AppText';
import { PressFade } from '@/components/ui/PressFade';
import { Duration } from '@/constants/animations';
import { Glowing, LightMove } from '@/constants/light';
import { Radius } from '@/constants/radius';
import { Page, Size, Spacing, Stroke } from '@/constants/spacing';
import { Typography } from '@/constants/typography';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { Touch } from '@/lib/haptics';
import type { WrittenDay } from '@/lib/journal-days';
import { useTheme } from '@/lib/theme';

const COLUMN = Size.touch;
const MARK = Spacing['6'];
const FLAME = Spacing['2.5'];
const GLOW = Spacing['14'];

/** A written day. One that is written while the week is on screen is lit in front of the reader. */
function Flame({ lights }: { lights: boolean }) {
  const { colors } = useTheme();
  const { light, mode } = useLight();
  const { reducedMotion } = useAccessibleAnimation();
  const plays = lights && !reducedMotion;
  const lit = useSharedValue(plays ? 0 : 1);
  const ring = useSharedValue(plays ? 0 : 1);

  useEffect(() => {
    if (!plays) return;
    lit.value = withDelay(Duration.slow, withTiming(1, LightMove.kindle));
    ring.value = withDelay(Duration.slow, withTiming(1, LightMove.ring));
    const felt = setTimeout(() => void Touch.soft(), Duration.slow);
    return () => {
      clearTimeout(felt);
      cancelAnimation(lit);
      cancelAnimation(ring);
    };
  }, [lit, plays, ring]);

  const flame = useAnimatedStyle(() => ({ opacity: lit.value, transform: [{ scale: 0.4 + lit.value * 0.6 }] }));
  const out = useAnimatedStyle(() => ({ opacity: 0.7 * (1 - ring.value), transform: [{ scale: 1 + ring.value * 3 }] }));
  return (
    <>
      <Animated.View style={[styles.glow, flame]}><LightPool width={GLOW} color={light} strength={Glowing.mark[mode]} /></Animated.View>
      {plays ? <Animated.View style={[styles.waiting, styles.ring, { borderColor: light }, out]} /> : null}
      <Animated.View style={[styles.flame, { backgroundColor: colors.accent }, flame]} />
    </>
  );
}

/**
 * The last seven days, one light for each day that has writing. A lit day opens
 * what was written on it. Days without are left dark, and nothing is said about them.
 */
export function WrittenWeek({ days, onOpen }: { days: readonly WrittenDay[]; onOpen: (day: WrittenDay) => void }) {
  const { colors } = useTheme();
  const lit = days.map((day) => Boolean(day.entryId ?? day.noteId));
  const [litAtFirst] = useState(() => new Set(days.filter((_, index) => lit[index]).map(({ key }) => key)));
  return (
    <View style={styles.row}>
      <View pointerEvents="none" style={styles.thread}><WeekThread days={lit} dot={COLUMN} /></View>
      {days.map((day, index) => {
        const face = (
          <>
            <View style={styles.mark}>
              {lit[index] ? (
                <Flame lights={!litAtFirst.has(day.key)} />
              ) : day.isToday ? (
                <Breathing from={0.4} grow={0.2} style={[styles.waiting, { borderColor: colors.accent }]}>{null}</Breathing>
              ) : (
                <View style={[styles.dark, { backgroundColor: colors.textHint }]} />
              )}
            </View>
            <Text style={[styles.initial, { color: day.isToday ? colors.text : colors.textMuted }]}>{day.initial}</Text>
          </>
        );
        return lit[index] ? (
          <PressFade
            key={day.key}
            onPress={() => onOpen(day)}
            accessibilityRole="button"
            accessibilityLabel={`${day.isToday ? 'Today' : day.weekday}: open what you wrote`}
            style={styles.day}
          >
            {face}
          </PressFade>
        ) : (
          <View key={day.key} style={styles.day} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">{face}</View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between', marginHorizontal: Page.gutter - (COLUMN - MARK) / 2, marginTop: Spacing['4'] },
  thread: { position: 'absolute', left: 0, right: 0, top: Spacing['1'] - (COLUMN - MARK) / 2 },
  day: { width: COLUMN, minHeight: Size.touch, alignItems: 'center', paddingVertical: Spacing['1'], gap: Spacing['1'] },
  mark: { width: MARK, height: MARK, alignItems: 'center', justifyContent: 'center' },
  glow: { position: 'absolute', left: (MARK - GLOW) / 2, top: (MARK - GLOW) / 2 },
  flame: { width: FLAME, height: FLAME, borderRadius: Radius.full },
  waiting: { width: FLAME, height: FLAME, borderRadius: Radius.full, borderWidth: Stroke.strong },
  ring: { position: 'absolute', left: (MARK - FLAME) / 2, top: (MARK - FLAME) / 2 },
  dark: { width: Spacing['1.5'], height: Spacing['1.5'], borderRadius: Radius.full },
  initial: { ...Typography.cardMeta },
});
