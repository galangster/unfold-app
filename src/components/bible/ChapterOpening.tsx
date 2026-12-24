import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { LightPool } from '@/components/light/LightPool';
import { LitRule } from '@/components/light/LitRule';
import { useLight } from '@/components/light/useLight';
import { AppText as Text } from '@/components/ui/AppText';
import { PressScale } from '@/components/ui/PressScale';
import { Tracking } from '@/constants/fonts';
import { Glowing, LightMove } from '@/constants/light';
import { Spacing, Stroke } from '@/constants/spacing';
import { TextCap, Type } from '@/constants/typography';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { useTheme } from '@/lib/theme';

const POOL = 360;

/** How a chapter begins: the book, its number in the light, and the words that stand above a psalm. */
export function ChapterOpening({ bookName, chapter, translation, title, fontFamily, arrived, onPress }: {
  bookName: string;
  chapter: number;
  translation: string;
  /** The words above a psalm. */
  title: string | null;
  fontFamily: string;
  /** The page has come to rest, so its light comes up. */
  arrived: boolean;
  /** Opens the books and chapters. */
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const { light, mode } = useLight();
  const { reducedMotion } = useAccessibleAnimation();
  const up = useSharedValue(0);

  useEffect(() => {
    if (arrived) up.value = reducedMotion ? 1 : withTiming(1, LightMove.rise);
  }, [arrived, reducedMotion, up]);

  const rising = useAnimatedStyle(() => ({
    opacity: up.value,
    transform: [{ translateY: (1 - up.value) * Spacing['10'] }, { scale: 0.8 + up.value * 0.2 }],
  }));

  return (
    <View style={styles.opening}>
      <Animated.View pointerEvents="none" style={[styles.pool, rising]}>
        <LightPool width={POOL} height={POOL * 0.7} color={light} strength={Glowing.passage[mode]} />
      </Animated.View>
      <PressScale
        onPress={onPress}
        accessibilityRole="header"
        accessibilityLabel={`${bookName} ${chapter} ${translation}`}
        accessibilityHint="Opens the books and chapters"
        style={styles.name}
      >
        <Text maxFontSizeMultiplier={0} style={[styles.book, { color: colors.textMuted }]}>{bookName}</Text>
        <Text maxFontSizeMultiplier={TextCap.display} style={[styles.numeral, { color: colors.text }]}>{chapter}</Text>
        <Text maxFontSizeMultiplier={0} style={[styles.translation, { color: colors.textMuted }]}>{translation}</Text>
      </PressScale>
      <View style={styles.rule}>{arrived ? <LitRule gap={0} /> : null}</View>
      {title ? <Text maxFontSizeMultiplier={0} style={[styles.title, { color: colors.textMuted, fontFamily }]}>{title}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  opening: { alignItems: 'center', paddingTop: Spacing['5'], paddingBottom: Spacing['2'] },
  pool: { position: 'absolute', top: -Spacing['16'] },
  name: { alignItems: 'center' },
  book: { ...Type.block.title.xl },
  numeral: { ...Type.block.title['7xl'], letterSpacing: Tracking.display },
  translation: { ...Type.line.medium.xs, letterSpacing: Tracking.wider },
  rule: { width: Spacing['9'], height: Stroke.strong, marginTop: Spacing['3'] },
  title: { ...Type.read.text.sm, textAlign: 'center', marginTop: Spacing['5'] },
});
