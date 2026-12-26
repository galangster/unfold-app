import { memo, useEffect, useId, useMemo, type ReactNode } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Svg, { Circle, Defs, Line, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import Animated, { ReduceMotion, cancelAnimation, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { FALLOFF, Glowing, LightMove } from '@/constants/light';
import { Radius } from '@/constants/radius';
import { Stroke } from '@/constants/spacing';
import { frac } from '@/lib/frac';
import { horizonDrop, planSky, skyGeometry, type SkyFigure, type SkyPlace } from '@/lib/sky-figures';
import { useTheme } from '@/lib/theme';
import { Breathing } from './Breathing';
import { LightPool } from './LightPool';
import { useLight } from './useLight';

const DUST = 42;
const DUST_LAYERS = [0, 1];

/** The far stars: never the same brightness, never in the way. */
const Dust = memo(function Dust({ width, height, color, strength, still }: { width: number; height: number; color: string; strength: number; still: boolean }) {
  return (
    <>
      {DUST_LAYERS.map((layer) => (
        <Breathing key={layer} from={0.45 + layer * 0.18} grow={0} still={still} style={StyleSheet.absoluteFill}>
          <Svg width={width} height={height}>
            {Array.from({ length: DUST / DUST_LAYERS.length }, (_, i) => {
              const at = i * DUST_LAYERS.length + layer;
              const chance = frac(at * 0.6180339887);
              return (
                <Circle
                  key={at}
                  cx={frac(0.37 + at * 0.7548776662) * width}
                  cy={frac(0.11 + at * 0.5698402909) * height}
                  r={0.5 + chance * 0.7}
                  fill={color}
                  opacity={(0.25 + chance * 0.6) * strength}
                />
              );
            })}
          </Svg>
        </Breathing>
      ))}
    </>
  );
});

/** A line that is drawn from one star to the next. */
function Reach({ from, to, color, at }: { from: SkyPlace; to: SkyPlace; color: string; at: SharedValue<number> }) {
  const long = Math.hypot(to.x - from.x, to.y - from.y);
  const turn = Math.atan2(to.y - from.y, to.x - from.x);
  const drawn = useAnimatedStyle(() => ({
    opacity: Math.min(1, at.value * 4) * LINE,
    transform: [{ rotate: `${turn}rad` }, { scaleX: at.value }],
  }));
  return <Animated.View style={[styles.reach, { left: from.x, top: from.y, width: long, backgroundColor: color }, drawn]} />;
}

/** A star that comes up in its place, with one faint ring of light. */
function Landing({ star, color, at }: { star: SkyPlace; color: string; at: SharedValue<number> }) {
  const arriving = useAnimatedStyle(() => ({
    opacity: at.value,
    transform: [{ scale: 0.8 + at.value * 0.2 }],
  }));
  const ring = useAnimatedStyle(() => ({ opacity: 1.6 * at.value * (1 - at.value), transform: [{ scale: 0.4 + at.value * 0.6 }] }));
  return (
    <View style={[styles.star, { left: star.x - RING / 2, top: star.y - RING / 2 }]}>
      <Animated.View style={[styles.ring, { borderColor: color }, ring]} />
      <Animated.View style={[styles.middle, arriving]}>
        <LightPool width={NEW_STAR} color={color} strength={0.9} />
        <View style={[styles.dot, { backgroundColor: color }]} />
      </Animated.View>
    </View>
  );
}

/** The empty place the next day will fill. */
function NextPlace({ star, color }: { star: SkyPlace; color: string }) {
  return (
    <View style={[styles.star, { left: star.x - RING / 2, top: star.y - RING / 2 }]}>
      <Breathing from={0.35} grow={0.25} style={styles.middle}>
        <View style={[styles.empty, { borderColor: color }]} />
      </Breathing>
    </View>
  );
}

/**
 * The light behind the land comes up after the land has. The land is drawn by the
 * graphics chip, a frame or more after the rest, and would let it through until then.
 */
function LandLight({ after, ready, low = false, children }: { after: boolean; /** The land is there. */ ready: boolean; /** Lies along the horizon. */ low?: boolean; children: ReactNode }) {
  const up = useSharedValue(after ? 0 : 1);
  useEffect(() => {
    if (after && !ready) {
      up.value = 0;
      return;
    }
    // A fade is not movement: skipped, it would let the light through again.
    up.value = withTiming(1, { ...LightMove.rise, reduceMotion: ReduceMotion.Never });
    return () => cancelAnimation(up);
  }, [after, ready, up]);
  const coming = useAnimatedStyle(() => ({ opacity: up.value, transform: [{ scaleY: low ? 0.4 : 1 }] }));
  return <Animated.View testID="last-light" style={coming}>{children}</Animated.View>;
}

interface DaySkyProps {
  width: number;
  /** The width its stars and horizon are placed by, where the sky itself is drawn wider. */
  column?: number;
  /** From the top of the sky to where the words begin. */
  height: number;
  /** Page above the sky that the light may still reach, such as a header. */
  above?: number;
  figure: SkyFigure;
  /** One for each day of the series: finished or not. */
  kept: readonly boolean[];
  /** The day that is next, from 0. Its place is an empty ring. */
  next?: number | null;
  /**
   * What stands behind the horizon: a reading that `waits` glows and breathes,
   * and the last of the light `rests` there once it is read.
   */
  dawn: 'waits' | 'rests' | 'none';
  /** The star landing now, and how far along it is. */
  landing?: { day: number; at: SharedValue<number> };
  /** The finished picture coming up in full. */
  whole?: SharedValue<number>;
  /** The other stars brightening in answer. */
  answer?: SharedValue<number>;
  /** The land draws its own ground, so the sky has no horizon of its own. */
  open?: boolean;
  /** Nothing in the sky keeps moving. */
  still?: boolean;
  /** Behind the ground, in front of the stars: the sun. */
  children?: ReactNode;
}

/**
 * The sky on Today. The day's light is under the horizon, and above it is one
 * star for each day of the series that has been read, joined into a picture
 * that is only whole on the last day.
 */
export function DaySky({ width, column = width, height, above = 0, figure, kept, next = null, dawn, landing, whole, answer, still = false, open = false, children }: DaySkyProps) {
  const { colors, isDark } = useTheme();
  const { light, mode } = useLight();
  // In a column narrower than the window the light has to end before the column does.
  const inColumn = width < useWindowDimensions().width;
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const total = kept.length;
  const plan = useMemo(() => planSky(figure, total), [figure, total]);
  const tall = above + height;
  const { horizon, place, scale } = skyGeometry(width, height, above, column);
  const stars = plan.stars.map(place);
  const lit = (day: number) => kept[day] === true && day !== landing?.day;
  // A long series has many stars, so each is a little smaller.
  const size = total > 45 ? 0.6 : total > 21 ? 0.8 : 1;
  const latest = kept.reduce((last, read, day) => (read && day !== landing?.day ? day : last), -1);
  const drop = horizonDrop(width);
  const edge = `M0 ${horizon + drop} Q${width / 2} ${horizon - drop} ${width} ${horizon + drop}`;
  const wholeStyle = useAnimatedStyle(() => ({ opacity: whole ? whole.value : 0 }));
  const pathStyle = useAnimatedStyle(() => ({ opacity: whole ? 1 - whole.value : 1 }));
  const answerStyle = useAnimatedStyle(() => ({ opacity: answer ? answer.value : 0 }));
  // On paper a dark speck is dust, and a gold one is still a star.
  const dust = isDark ? colors.text : colors.accent;

  const drawnStars = (glow: number) => (
    <Svg width={width} height={tall} style={StyleSheet.absoluteFill}>
      <Defs>
        <RadialGradient id={`star-${id}`} cx="50%" cy="50%" r="50%">
          {FALLOFF.map(([offset, share]) => <Stop key={offset} offset={offset} stopColor={light} stopOpacity={share * glow} />)}
        </RadialGradient>
      </Defs>
      {stars.map((star, day) => (lit(day) ? <Circle key={`glow-${day}`} cx={star.x} cy={star.y} r={(day === latest ? 20 : 14) * size} fill={`url(#star-${id})`} /> : null))}
      {stars.map((star, day) => (lit(day) ? <Circle key={`star-${day}`} cx={star.x} cy={star.y} r={(day === latest ? 3 : 2.2) * size} fill={light} /> : null))}
    </Svg>
  );

  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.clip, { width, height: tall }]}
    >
      <Dust width={width} height={horizon} color={dust} strength={isDark ? 0.5 : 0.4} still={still} />
      {whole ? (
        <Animated.View style={[StyleSheet.absoluteFill, wholeStyle]}>
          <View style={[styles.star, { left: width / 2 - 100 * scale, top: place({ x: 0, y: 35 }).y - 70 * scale }]}>
            <LightPool width={200 * scale} height={140 * scale} color={light} strength={Glowing.passage[mode]} />
          </View>
          <Svg width={width} height={tall} style={StyleSheet.absoluteFill}>
            {figure.lines.map(([a, b]) => {
              const from = place({ x: figure.points[a][0], y: figure.points[a][1] });
              const to = place({ x: figure.points[b][0], y: figure.points[b][1] });
              return <Line key={`${a}-${b}`} x1={from.x} y1={from.y} x2={to.x} y2={to.y} stroke={light} strokeWidth={Stroke.strong} strokeLinecap="round" />;
            })}
          </Svg>
        </Animated.View>
      ) : null}
      {/* The way from star to star gives way to the picture it was leading to. */}
      <Animated.View style={[StyleSheet.absoluteFill, pathStyle]}>
        <Svg width={width} height={tall} style={StyleSheet.absoluteFill}>
          {plan.lines.map(({ from, to }) => (lit(from) && lit(to) ? (
            <Line key={`${from}-${to}`} x1={stars[from].x} y1={stars[from].y} x2={stars[to].x} y2={stars[to].y} stroke={light} strokeOpacity={LINE} strokeWidth={Stroke.line} />
          ) : null))}
        </Svg>
      </Animated.View>
      {drawnStars(Glowing.mark[mode])}
      {answer ? <Animated.View style={[StyleSheet.absoluteFill, answerStyle]}>{drawnStars(1)}</Animated.View> : null}
      {next !== null && stars[next] && next !== landing?.day ? <NextPlace star={stars[next]} color={light} /> : null}
      {landing && stars[landing.day] ? (
        <>
          <Animated.View style={[StyleSheet.absoluteFill, pathStyle]}>
            {plan.lines.map(({ from, to }) => {
              const other = from === landing.day ? to : to === landing.day ? from : -1;
              return other >= 0 && lit(other) ? <Reach key={other} from={stars[other]} to={stars[landing.day]} color={light} at={landing.at} /> : null;
            })}
          </Animated.View>
          <Landing star={stars[landing.day]} color={light} at={landing.at} />
        </>
      ) : null}
      {dawn === 'none' ? null : (
        <View style={[styles.star, { left: width * -0.35, top: horizon - height * 0.44 }]}>
          {dawn === 'waits' ? (
            <LandLight after={open} ready={children != null}>
              <Breathing from={0.72} grow={0.06}>
                <LightPool width={width * 1.7} height={height * 0.96} color={light} strength={Glowing.sun[mode]} />
                <View style={[styles.star, { left: width * 0.4, top: height * 0.31 }]}>
                  <LightPool width={width * 0.9} height={height * 0.34} color={light} strength={Glowing.sun[mode]} />
                </View>
              </Breathing>
            </LandLight>
          ) : (
            <LandLight low after={open} ready={children != null}>
              <LightPool width={width * 1.7} height={height * 0.96} color={light} strength={Glowing.passage[mode]} />
            </LandLight>
          )}
        </View>
      )}
      {children}
      <Svg width={width} height={tall} style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id={`edge-${id}`} x1="0" y1="0" x2="1" y2="0">
            <Stop offset={0} stopColor={light} stopOpacity={0} />
            <Stop offset={0.5} stopColor={light} stopOpacity={0.9} />
            <Stop offset={1} stopColor={light} stopOpacity={0} />
          </LinearGradient>
          <LinearGradient id={`side-${id}`} x1="0" y1="0" x2="1" y2="0">
            {SIDES.map(([offset, share]) => <Stop key={offset} offset={offset} stopColor={colors.background} stopOpacity={share} />)}
          </LinearGradient>
        </Defs>
        {inColumn ? <Rect testID="sky-sides" width={width} height={tall} fill={`url(#side-${id})`} /> : null}
        {open ? null : (
          <>
            <Path d={`${edge} V${tall + 1} H0 Z`} fill={colors.background} />
            <Path d={edge} fill="none" stroke={`url(#edge-${id})`} strokeWidth={Stroke.line} />
          </>
        )}
      </Svg>
    </View>
  );
}

const LINE = 0.42;
/** How the light goes out toward both sides of a column. */
const SIDES = [[0, 1], [0.05, 0.78], [0.12, 0.35], [0.22, 0], [0.78, 0], [0.88, 0.35], [0.95, 0.78], [1, 1]] as const;
const RING = 120;
const NEW_STAR = 54;

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  star: { position: 'absolute', minWidth: 0 },
  reach: { position: 'absolute', height: Stroke.line, transformOrigin: 'left' },
  ring: { width: RING, height: RING, borderRadius: Radius.full, borderWidth: Stroke.line },
  middle: { position: 'absolute', left: 0, top: 0, width: RING, height: RING, alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', width: 7, height: 7, borderRadius: Radius.full },
  empty: { width: 9, height: 9, borderRadius: Radius.full, borderWidth: Stroke.line },
});
