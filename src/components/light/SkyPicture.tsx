import { memo, useEffect, useId, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { cancelAnimation, useAnimatedStyle, useSharedValue, withDelay, withTiming, type WithTimingConfig } from 'react-native-reanimated';
import Svg, { Circle, Defs, Path, RadialGradient, Stop } from 'react-native-svg';
import { Delay } from '@/constants/animations';
import { FALLOFF, Glowing, LightMove, LightStep } from '@/constants/light';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { figureOutline, pictureGeometry, PICTURE_BOX, planSky, type SkyFigure } from '@/lib/sky-figures';
import { LightPool } from './LightPool';
import { useLight } from './useLight';

/** The stars come out in this many groups, one after another. */
const GROUPS = 5;
/** The gap between two groups: twice that of days in a row, so the eye can follow them. */
const GAP = LightStep.day * 2;

/** One layer of the picture, coming up at its turn. */
function Layer({ turn, move, still, children }: { turn: number; move: WithTimingConfig; still: boolean; children: React.ReactNode }) {
  const lit = useSharedValue(still ? 1 : 0);
  useEffect(() => {
    lit.value = still ? 1 : withDelay(Delay.md + turn * GAP, withTiming(1, move));
    return () => cancelAnimation(lit);
  }, [lit, move, still, turn]);
  const style = useAnimatedStyle(() => ({ opacity: lit.value }));
  return <Animated.View style={[StyleSheet.absoluteFill, style]}>{children}</Animated.View>;
}

/** Some of a figure's stars, each in its own light. */
function Stars({ points, width, height }: { points: SkyFigure['points']; width: number; height: number }) {
  const { light, mode } = useLight();
  const glow = `picture-star-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  return (
    <Svg width={width} height={height} viewBox={PICTURE_BOX}>
      <Defs>
        <RadialGradient id={glow} cx="50%" cy="50%" r="50%">
          {FALLOFF.map(([offset, share]) => <Stop key={offset} offset={offset} stopColor={light} stopOpacity={share * Glowing.mark[mode]} />)}
        </RadialGradient>
      </Defs>
      {points.map(([x, y]) => <Circle key={`glow-${x}-${y}`} cx={x} cy={y} r={7} fill={`url(#${glow})`} />)}
      {points.map(([x, y]) => <Circle key={`star-${x}-${y}`} cx={x} cy={y} r={1.5} fill={light} />)}
    </Svg>
  );
}

/**
 * The picture that the days of a finished series drew: its stars come out a
 * few at a time, then the lines between them. For a reader who has read every
 * day, since the picture is a surprise until then, and for the first run, which
 * has a picture of its own.
 */
export const SkyPicture = memo(function SkyPicture({ figure, width, days, still = false }: {
  figure: SkyFigure;
  width: number;
  /** One star for each day of the series, in its order. Without it, the figure's own. */
  days?: number;
  /** One of many on a page: it is there at once, and drawn in fewer layers. */
  still?: boolean;
}) {
  const { light, mode } = useLight();
  const { reducedMotion } = useAccessibleAnimation();
  const { height } = pictureGeometry(width);
  const stars = useMemo(() => (days ? planSky(figure, days).stars.map(({ x, y }) => [x, y] as const) : figure.points), [days, figure]);
  const groups = still
    ? [stars]
    : Array.from({ length: GROUPS }, (_, group) => stars.filter((_point, at) => Math.floor((at * GROUPS) / stars.length) === group));

  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width, height }}>
      <Layer turn={GROUPS} move={LightMove.travel} still={still || reducedMotion}>
        <LightPool width={width} height={height} color={light} strength={Glowing.passage[mode]} />
        <Svg width={width} height={height} viewBox={PICTURE_BOX} style={StyleSheet.absoluteFill}>
          <Path d={figureOutline(figure)} fill="none" stroke={light} strokeWidth={0.7} strokeLinecap="round" />
        </Svg>
      </Layer>
      {groups.map((points, group) => (
        <Layer key={group} turn={group} move={LightMove.kindle} still={still || reducedMotion}>
          <Stars points={points} width={width} height={height} />
        </Layer>
      ))}
    </View>
  );
});
