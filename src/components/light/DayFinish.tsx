import { useEffect, useRef } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation, useAnimatedStyle, useSharedValue, withTiming, type SharedValue,
} from 'react-native-reanimated';
import { Ease, Move, Narrative } from '@/constants/animations';
import { Daybreak, Glowing } from '@/constants/light';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { Touch } from '@/lib/haptics';
import type { SkyFrame } from '@/lib/today-sky-frame';
import { planSky, skyGeometry, type SkyFigure } from '@/lib/sky-figures';
import { useTheme } from '@/lib/theme';
import type { LandName } from '@/lib/day-lands';
import { DayLand } from './DayLand';
import { DaySky } from './DaySky';
import { landEffect } from './land-shaders';
import { calmly, goneOver, risen, share, sunHeight, sunRest } from './sunrise';
import { LightPool } from './LightPool';
import { useLight } from './useLight';
import type { Rippling } from './useRipples';

const CORE = 190;
/** The white of the sun. */
const HEART = 84;
/** How far over the horizon the light falls, both ways. */
const SPILL = 420;

/** What the hand feels: the sun leaving, the sun whole, then the star. */
const PULSES: readonly { at: number; feel: 'soft' | 'success' }[] = [
  { at: Daybreak.rises, feel: 'soft' },
  { at: Daybreak.crowns, feel: 'soft' },
  { at: Daybreak.lands, feel: 'success' },
];

/**
 * The end of a day's reading. The sun that waited under Today's horizon comes
 * up, the page is full of light, and then it climbs to its place in the
 * series' sky and stays there as a star, on the same spot where Today keeps it.
 * On the last day of a series the whole picture then lights up.
 */
export function DayFinish({ frame, figure, land, kept, day, last, clock, hurried, settled, touches }: {
  /** Today's sky, in window points. */
  frame: SkyFrame;
  figure: SkyFigure;
  /** Today's own land, which the sun lights as it comes up. */
  land: LandName;
  /** Which days have been read, with this one. */
  kept: readonly boolean[];
  /** The day that was just read, from 0. */
  day: number;
  /** The series is finished. */
  last: boolean;
  /** Milliseconds into the scene; the words around it follow the same clock. It stops where it is at a tap to the end. */
  clock: SharedValue<number>;
  /** The reader has seen enough: go to the end. */
  hurried: boolean;
  /** The star is in its place: the sky holds still. The land's lines go on, and rest by themselves later. */
  settled: boolean;
  /** A finger on the land, from `useRipples`. */
  touches?: readonly Rippling[];
}) {
  const { light, mode } = useLight();
  const { colors } = useTheme();
  const { reducedMotion } = useAccessibleAnimation();
  const end = last ? Daybreak.pictured : Daybreak.over;
  const landed = useSharedValue(reducedMotion ? 1 : 0);
  const answer = useSharedValue(0);
  const whole = useSharedValue(reducedMotion && last ? 1 : 0);
  const sun = useSharedValue(1);
  const felt = useRef(false);

  useEffect(() => {
    if (reducedMotion) {
      clock.value = end;
      landed.value = 1;
      answer.value = 0;
      whole.value = last ? 1 : 0;
      return;
    }
    if (hurried) {
      // The sun goes out where it is and the star comes up in its place, so nothing races across the sky.
      sun.value = withTiming(0, Move.settle);
      const quick = { duration: Narrative.linger, easing: Ease.loop };
      landed.value = withTiming(1, quick);
      answer.value = withTiming(0, quick);
      if (last) whole.value = withTiming(1, quick);
      return;
    }
    clock.value = 0;
    clock.value = withTiming(end, { duration: end, easing: Ease.steady });
    const timers = [setTimeout(() => {
      landed.value = withTiming(1, { duration: Daybreak.over - Daybreak.lands, easing: Ease.loop });
      answer.value = withTiming(1, { duration: Daybreak.answers, easing: Ease.loop }, (done) => {
        if (done) answer.value = withTiming(0, { duration: Daybreak.answers * 3, easing: Ease.loop });
      });
      if (last) whole.value = withTiming(1, { duration: Daybreak.pictured - Daybreak.lands, easing: Ease.loop });
    }, Daybreak.lands)];
    PULSES.forEach(({ at, feel }) => {
      timers.push(setTimeout(() => {
        if (at === Daybreak.lands) felt.current = true;
        if (AppState.currentState === 'active') void Touch[feel]();
      }, at));
    });
    return () => {
      timers.forEach(clearTimeout);
      cancelAnimation(clock);
      cancelAnimation(landed);
      cancelAnimation(answer);
      cancelAnimation(whole);
      cancelAnimation(sun);
    };
  }, [answer, clock, end, hurried, landed, last, reducedMotion, sun, whole]);

  // Skipping still ends on the touch that says it is done.
  useEffect(() => {
    if (!hurried || felt.current) return;
    felt.current = true;
    void Touch.success();
  }, [hurried]);

  const { horizon, place } = skyGeometry(frame.width, frame.height, frame.y);
  const plan = planSky(figure, kept.length);
  const star = plan.stars[day] ? place(plan.stars[day]) : { x: frame.width / 2, y: frame.y };
  const rest = { x: frame.width / 2, y: sunRest(horizon, frame.y) };
  const halo = frame.width * 2.4;

  const moving = useAnimatedStyle(() => {
    const up = risen(clock.value);
    const over = goneOver(clock.value);
    return {
      opacity: sun.value,
      transform: [
        { translateX: rest.x + (star.x - rest.x) * over },
        { translateY: sunHeight(up, horizon, rest.y) + (star.y - rest.y) * over },
      ],
    };
  });
  const haloStyle = useAnimatedStyle(() => {
    const up = risen(clock.value);
    const over = goneOver(clock.value);
    return { opacity: (0.35 + up * 0.65) * (1 - over), transform: [{ scale: (0.35 + up * 0.65) * (1 - over * 0.86) }] };
  });
  const coreStyle = useAnimatedStyle(() => {
    // It is whole as it crosses the horizon. Under it, some lands have no ground to hide it.
    const up = calmly(share(risen(clock.value), 0.2, 0.7));
    const over = goneOver(clock.value);
    // It gives its light to the star that comes up in the same place.
    const given = calmly(share(clock.value, Daybreak.lands, Daybreak.over));
    return { opacity: up * (1 - given), transform: [{ scale: (0.7 + up * 0.3) * (1 - over * 0.74) }] };
  });
  const flash = useAnimatedStyle(() => ({
    opacity: calmly(share(clock.value, Daybreak.rises, Daybreak.crowns + 400)) * (1 - calmly(share(clock.value, Daybreak.crowns + 400, Daybreak.climbs + 1200))) * sun.value,
  }));

  return (
    <View testID="day-finish" pointerEvents="none" style={[styles.sky, { left: frame.x }]}>
      <DaySky
        width={frame.width}
        height={frame.height}
        above={frame.y}
        figure={figure}
        kept={kept}
        dawn="rests"
        still={settled}
        open={landEffect(land) !== null}
        landing={{ day, at: landed }}
        answer={answer}
        whole={last ? whole : undefined}
      >
        {reducedMotion ? null : (
          <>
            <Animated.View style={[styles.point, { left: frame.width / 2 - halo / 2, top: horizon - halo / 2 }, flash]}>
              <LightPool width={halo} color={light} strength={Glowing.mark[mode]} />
            </Animated.View>
            <Animated.View style={[styles.point, moving]}>
              <Animated.View style={[styles.point, { left: -halo / 2, top: -halo / 2 }, haloStyle]}>
                <LightPool width={halo} color={light} strength={Glowing.sun[mode]} />
              </Animated.View>
              <Animated.View style={[styles.point, { left: -CORE / 2, top: -CORE / 2 }, coreStyle]}>
                <LightPool width={CORE} color={light} strength={1} />
                <View style={[styles.point, { left: (CORE - HEART) / 2, top: (CORE - HEART) / 2 }]}>
                  <LightPool width={HEART} color={mode === 'dark' ? colors.text : colors.background} strength={0.95} />
                </View>
              </Animated.View>
            </Animated.View>
          </>
        )}
        <DayLand name={land} width={frame.width} height={frame.height} above={frame.y} still={reducedMotion} hurried={hurried} touches={touches} />
      </DaySky>
      {/* The light reaches over the horizon, onto the page the words stand on. */}
      {reducedMotion ? null : (
        <Animated.View style={[styles.point, { left: frame.width * -0.25, top: horizon - SPILL / 2 }, flash]}>
          <LightPool width={frame.width * 1.5} height={SPILL} color={light} strength={Glowing.passage[mode]} />
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  sky: { position: 'absolute', top: 0 },
  point: { position: 'absolute', left: 0, top: 0 },
});
