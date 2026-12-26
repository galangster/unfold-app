import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useSharedValue } from 'react-native-reanimated';
import { DayFinish } from '@/components/light/DayFinish';
import { PressFade } from '@/components/ui/PressFade';
import { PressOpacity } from '@/constants/spacing';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { LEFT_FADE, useFinishSound } from '@/hooks/useFinishSound';
import type { LandName } from '@/lib/day-lands';
import { Touch } from '@/lib/haptics';
import { TOUR_FIGURE } from '@/lib/sky-figures';
import { useTheme } from '@/lib/theme';
import { soundFreeIn, type SceneProps } from './scene';
import { useVeil } from './useVeil';

/** Some of the places a day can end in, each quite unlike the one before. */
const SHOWN: readonly LandName[] = ['path', 'sea', 'aurora', 'field', 'storm', 'lilies', 'stars', 'falls'];
/** A series of seven days, with the fifth just read. */
const SERIES = [true, true, true, true, true, false, false];
const TODAY = 4;

function Finish({ area, land }: Pick<SceneProps, 'area'> & { land: LandName }) {
  const { reducedMotion } = useAccessibleAnimation();
  const clock = useSharedValue(0);
  useFinishSound(land, reducedMotion);
  return <DayFinish frame={area} figure={TOUR_FIGURE} land={land} kept={SERIES} day={TODAY} last={false} clock={clock} hurried={false} settled={reducedMotion} />;
}

/** The end of a day, as it is after a reading. A tap brings another day's. */
export function TodayScene({ area }: SceneProps) {
  const { colors } = useTheme();
  const [shown, setShown] = useState(0);
  const { through, style } = useVeil();
  const another = useCallback(() => {
    Touch.soft();
    through(() => setShown((now) => now + 1));
  }, [through]);
  useEffect(() => () => soundFreeIn(LEFT_FADE), []);
  return (
    <View style={StyleSheet.absoluteFill}>
      <Finish key={shown} area={area} land={SHOWN[shown % SHOWN.length]} />
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.background }, style]} />
      <PressFade
        surface
        activeOpacity={PressOpacity.none}
        testID="whats-new-another-day"
        accessibilityRole="button"
        accessibilityLabel="The sun comes up at the end of a day"
        accessibilityHint="Shows another day"
        onPress={another}
        style={[styles.touch, { left: area.x, top: area.y, width: area.width, height: area.height }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({ touch: { position: 'absolute' } });
