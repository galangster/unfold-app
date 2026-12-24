import { useEffect, useRef } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation, interpolate, useAnimatedStyle, useSharedValue, withTiming, type SharedValue,
} from 'react-native-reanimated';
import { Ease, Narrative } from '@/constants/animations';
import { Daybreak, Glowing } from '@/constants/light';
import { Radius } from '@/constants/radius';
import { Stroke } from '@/constants/spacing';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { Touch } from '@/lib/haptics';
import type { SkyFrame } from '@/lib/today-sky-frame';
import { planSky, skyGeometry, type SkyFigure } from '@/lib/sky-figures';
import { useTheme } from '@/lib/theme';
import type { LandName } from '@/lib/day-lands';
import { DayLand } from './DayLand';
import { DaySky } from './DaySky';
import { LightPool } from './LightPool';
import { useLight } from './useLight';

const CORE = 190;
/** The white of the sun. */
const HEART = 84;
/** How far over the horizon the light falls, both ways. */
const SPILL = 420;
const RINGS = [0, 1, 2];
const RING_STEP = 260;
const RING_LASTS = 1500;
/** Quick to leave, long to settle. */
const reachOut = (at: number) => {
  'worklet';
  return 1 - (1 - at) ** 4;
};
/** Leaves and arrives at rest. */
const travel = (at: number) => {
  'worklet';
  return at * at * at * (at * (at * 6 - 15) + 10);
};

const share = (at: number, from: number, to: number) => {
  'worklet';
  return interpolate(at, [from, to], [0, 1], 'clamp');
};

function Ring({ index, clock, color, size }: { index: number; clock: SharedValue<number>; color: string; size: number }) {
  const from = Daybreak.crowns + index * RING_STEP;
  const style = useAnimatedStyle(() => {
    const at = share(clock.value, from, from + RING_LASTS);
    return { opacity: at === 0 ? 0 : 0.55 * (1 - at) ** 1.5, transform: [{ scale: 0.1 + reachOut(at) * 0.9 }] };
  });
  return <Animated.View style={[styles.ring, { width: size, height: size, marginLeft: -size / 2, marginTop: -size / 2, borderColor: color }, style]} />;
}

/** What the hand feels: a pulse that quickens under the rise, the sun, then the star. */
const PULSES: readonly { at: number; feel: 'tap' | 'soft' | 'press' | 'success' }[] = [
  { at: Daybreak.rises, feel: 'soft' },
  { at: Daybreak.rises + 340, feel: 'soft' },
  { at: Daybreak.rises + 590, feel: 'tap' },
  { at: Daybreak.rises + 770, feel: 'tap' },
  { at: Daybreak.crowns, feel: 'press' },
  { at: Daybreak.lands, feel: 'success' },
];

/**
 * The end of a day's reading. The sun that waited under Today's horizon comes
 * up, the page is full of light, and then it climbs to its place in the
 * series' sky and stays there as a star, on the same spot where Today keeps it.
 * On the last day of a series the whole picture then lights up.
 */
export function DayFinish({ frame, figure, land, kept, day, last, clock, hurried, settled }: {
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
  /** Milliseconds into the scene; the words around it follow the same clock. */
  clock: SharedValue<number>;
  /** The reader has seen enough: go to the end. */
  hurried: boolean;
  /** The scene is over: the sky holds still. The wind over the land drops by itself a little later. */
  settled: boolean;
}) {
  const { light, mode } = useLight();
  const { colors } = useTheme();
  const { reducedMotion } = useAccessibleAnimation();
  const end = last ? Daybreak.pictured : Daybreak.over;
  const landed = useSharedValue(reducedMotion ? 1 : 0);
  const answer = useSharedValue(0);
  const whole = useSharedValue(reducedMotion && last ? 1 : 0);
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
      const quick = { duration: Narrative.settle, easing: Ease.out };
      clock.value = withTiming(end, quick);
      landed.value = withTiming(1, quick);
      answer.value = withTiming(0, quick);
      if (last) whole.value = withTiming(1, quick);
      return;
    }
    clock.value = 0;
    clock.value = withTiming(end, { duration: end, easing: Ease.steady });
    const timers = [setTimeout(() => {
      landed.value = withTiming(1, { duration: Daybreak.over - Daybreak.lands, easing: Ease.out });
      answer.value = withTiming(1, { duration: Daybreak.answers, easing: Ease.out }, (done) => {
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
    };
  }, [answer, clock, end, hurried, landed, last, reducedMotion, whole]);

  // Skipping still ends on the touch that says it is done.
  useEffect(() => {
    if (!hurried || felt.current) return;
    felt.current = true;
    void Touch.success();
  }, [hurried]);

  const { horizon, place } = skyGeometry(frame.width, frame.height, frame.y);
  const plan = planSky(figure, kept.length);
  const star = plan.stars[day] ? place(plan.stars[day]) : { x: frame.width / 2, y: frame.y };
  const rest = { x: frame.width / 2, y: frame.y + (horizon - frame.y) * 0.5 };
  const halo = frame.width * 2.4;

  const moving = useAnimatedStyle(() => {
    const up = reachOut(share(clock.value, Daybreak.rises, Daybreak.climbs - 300));
    const over = travel(share(clock.value, Daybreak.climbs, Daybreak.lands));
    // It leaves upward and falls into place, the way a thrown thing does.
    const lift = Math.sin(over * Math.PI) * -36;
    return {
      transform: [
        { translateX: rest.x + (star.x - rest.x) * over },
        { translateY: horizon + 90 + (rest.y - horizon - 90) * up + (star.y - rest.y) * over + lift },
      ],
    };
  });
  const haloStyle = useAnimatedStyle(() => {
    const up = reachOut(share(clock.value, Daybreak.rises, Daybreak.climbs - 300));
    const over = travel(share(clock.value, Daybreak.climbs, Daybreak.lands));
    return { opacity: (0.35 + up * 0.65) * (1 - over * 0.9) * (clock.value >= Daybreak.lands ? 0 : 1), transform: [{ scale: (0.35 + up * 0.65) * (1 - over * 0.86) }] };
  });
  const coreStyle = useAnimatedStyle(() => {
    const up = share(clock.value, Daybreak.rises, Daybreak.crowns);
    const over = travel(share(clock.value, Daybreak.climbs, Daybreak.lands));
    return { opacity: up * (1 - share(clock.value, Daybreak.lands, Daybreak.lands + 200)), transform: [{ scale: (0.5 + up * 0.5) * (1 - over * 0.74) }] };
  });
  const flash = useAnimatedStyle(() => ({
    opacity: interpolate(clock.value, [Daybreak.crowns - 500, Daybreak.crowns, Daybreak.climbs], [0, 1, 0], 'clamp'),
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
            <View style={[styles.point, { left: rest.x, top: rest.y }]}>
              {RINGS.map((index) => <Ring key={index} index={index} clock={clock} color={light} size={halo * 0.8} />)}
            </View>
          </>
        )}
        <DayLand name={land} width={frame.width} height={frame.height} above={frame.y} still={reducedMotion} hurried={hurried} />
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
  ring: { position: 'absolute', left: 0, top: 0, borderRadius: Radius.full, borderWidth: Stroke.line },
});
