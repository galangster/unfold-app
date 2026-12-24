import { LinearGradient } from 'expo-linear-gradient';
import type { ComponentProps, ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type TextProps, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useDerivedValue, type SharedValue } from 'react-native-reanimated';
import { NIGHT, ramp } from '../motion';
import { RADIUS, SPACE } from '../space';
import { GLOW, type Sunrise, type Theme } from '../theme';

/**
 * The page of a reading that begins at night and ends in the morning. The light comes up it from the bottom, as it does over a hill:
 * `front` is how far down the screen the light has reached, and `soft` how tall its edge is. Below it is the day, above it still the night.
 * `morning` is the same from 0 to 1, for what stands in one place.
 */
export type Turn = { night: Theme; day: Theme; /** The colors of the light's edge. */ edge: Sunrise; morning: SharedValue<number>; front: SharedValue<number>; soft: number };

/** The least a view can show and still be reached by a screen reader. */
export const LEAST = 0.02;
/** Taller than any page of a reading. */
const TALL = 6000;
/** The words turn a little below the middle of the light's edge, where both inks read as well as each other. Over the open sky, whose dawn is brighter than its edge, they turn above it. */
const TURNS = { page: 0.03, sky: -0.44 };

/** The line a point on the page falls in goes to one side of it whole, never cut through. `by` is how much of a line past the point still goes with what is above. */
function whole(rows: Rows, at: number, by: number) {
  'worklet';
  for (const r of rows) if (at > r.y && at < r.y + r.h) return r.y + Math.floor((at - r.y) / r.line + by) * r.line;
  return at;
}

/** A line gone by is left out only while this much of it, at most, is past the solid paper, where what is left of it can't be seen to go. */
const COVERED = 0.3;

/** Lines of words down a page: where they start, how tall one is, and where they end. */
export type Rows = { y: number; line: number; h: number }[];

/** Paper thinning into the sky, at a page's top or foot. The light is at the foot first. */
export function Fade({ night, day, morning, bare, up, plain, locations, style }: Omit<Turn, 'edge' | 'front' | 'soft'> & { /** Only the day's, where the night's own paper reaches past it. */ plain?: boolean; /** Only its room, where the light behind is the paper. */ bare?: boolean; /** The paper is at the top and thins downward. */ up?: boolean; locations?: readonly [number, number]; style?: StyleProp<ViewStyle> }) {
  const nightS = useAnimatedStyle(() => ({ opacity: up ? 1 - ramp(0.5, 0.8, morning.value) : 1 - ramp(0.08, 0.34, morning.value) }), [up]);
  const dayS = useAnimatedStyle(() => ({ opacity: ramp(0.5, 1, morning.value) }));
  const layer = (t: { paper: string; paper0: string }, s?: ComponentProps<typeof Animated.View>['style']) => (
    <Animated.View style={[StyleSheet.absoluteFill, s]}><LinearGradient colors={up ? [t.paper, t.paper0] : [t.paper0, t.paper]} locations={locations} style={StyleSheet.absoluteFill} /></Animated.View>
  );
  if (bare) return <View style={style} />;
  return <View style={style}>{night === day ? layer(day) : <>{layer(day, dayS)}{plain ? null : layer(night, nightS)}</>}</View>;
}

/** Where a sun that comes up the page is on the screen, and how large. */
export type Climb = { x: SharedValue<number>; y: SharedValue<number>; size: SharedValue<number>; /** How much of a kept verse's gold it carries. */ gold: SharedValue<number> };

/** The plain disc is a little larger, so it goes as the gold comes, or it would show as a ring. Each has a glow of its own, from its own edge. */
function Disc({ edge, gold, glows }: { edge: Sunrise; gold: SharedValue<number>; glows?: boolean }) {
  const goldS = useAnimatedStyle(() => ({ opacity: gold.value }));
  const plainS = useAnimatedStyle(() => ({ opacity: 1 - gold.value }));
  return (
    <>
      <Animated.View style={[StyleSheet.absoluteFill, styles.round, { backgroundColor: edge.disc }, glows && { boxShadow: edge.glow }, plainS]} />
      <Animated.View style={[styles.gold, glows && { boxShadow: `${GLOW.kindled}, ${edge.glow}` }, goldS]}><LinearGradient colors={edge.gold} style={[StyleSheet.absoluteFill, styles.round]} /></Animated.View>
    </>
  );
}

/** How much of the page's sun is left as the sky's takes over. */
const seated = (m: number) => { 'worklet'; return 1 - ramp(NIGHT.seat[0], NIGHT.seat[1], m); };

/** The same sun again, over the page's top, which would dim it. Its light stays on the page, under the words. `on` is how much of it there is. */
export function Sun({ edge, morning, sun, on }: { edge: Sunrise; morning: SharedValue<number>; sun: Climb; on: SharedValue<number> }) {
  const s = useAnimatedStyle(() => ({
    opacity: on.value * seated(morning.value),
    transform: [{ translateX: sun.x.value }, { translateY: sun.y.value }, { scale: sun.size.value }],
  }));
  return <Animated.View pointerEvents="none" style={[styles.sun, s]}><Disc edge={edge} gold={sun.gold} /></Animated.View>;
}

/**
 * A reading's page. `words` draws them in a theme. While there is a night to leave, they are there twice, and the light's edge is where the one gives way to the other.
 * `top` is where the page starts on the screen.
 */
export function Paper({ night, day, edge, morning, front, soft, top, rows, fade, past = 0, bare, head = 0, sun, style, words }: Turn & { /** The sun, if it comes up this page. */ sun?: Climb; top: SharedValue<number>; /** A line turns all at once, never half of it. */ rows: SharedValue<Rows>; /** The words change where they stand, for a screen reader, which finds nothing where a view is cut off, and for reduced motion. */ fade?: boolean; /** How far below its own words the night's paper goes. */ past?: number; bare?: boolean; /** How far down the screen the paper covers the lines gone by. While night turns to morning that paper is thin, so they are left out. */ head?: number; style?: StyleProp<ViewStyle>; words: (theme: Theme, night: boolean) => ReactNode }) {
  const dayS = useAnimatedStyle(() => ({ opacity: ramp(0.5, 1, morning.value) }));
  // Nothing here moves while the page is out of sight, or once it is morning.
  const nightS = useAnimatedStyle(() => ({ transform: [{ translateY: morning.value === 1 ? 0 : Math.max(0, front.value - top.value + soft / 2) }] }), [soft]);
  const turns = useDerivedValue(() => {
    if (fade || morning.value === 1) return 0;
    return whole(rows.value, Math.max(0, front.value - top.value + soft * (bare ? TURNS.sky : TURNS.page)), 0.5);
  }, [bare, fade, soft]);
  const gone = useDerivedValue(() => {
    const last = rows.value[rows.value.length - 1];
    if (fade || !head || !last || morning.value === 0 || morning.value === 1) return 0;
    return whole(rows.value, Math.max(0, Math.min(last.y + last.h, head - top.value)), COVERED);
  }, [fade, head]);
  const from = useDerivedValue(() => Math.max(turns.value, gone.value));
  const under = useAnimatedStyle(() => ({ transform: [{ translateY: gone.value }] }));
  const underIn = useAnimatedStyle(() => ({ transform: [{ translateY: -gone.value }] }));
  const lit = useAnimatedStyle(() => ({ opacity: fade ? Math.max(LEAST, morning.value) : 1, transform: [{ translateY: from.value }] }), [fade]);
  const litIn = useAnimatedStyle(() => ({ transform: [{ translateY: -from.value }] }));
  const dark = useAnimatedStyle(() => ({ opacity: fade ? 1 - morning.value : 1, transform: [{ translateY: fade ? TALL : turns.value }] }), [fade]);
  const darkIn = useAnimatedStyle(() => ({ transform: [{ translateY: fade ? -TALL : -turns.value }] }), [fade]);
  const sunS = useAnimatedStyle(() => {
    if (!sun || morning.value === 1) return { opacity: 0, transform: [{ translateX: 0 }, { translateY: 0 }, { scale: 1 }] };
    return { opacity: seated(morning.value), transform: [{ translateX: sun.x.value }, { translateY: sun.y.value - top.value }, { scale: sun.size.value }] };
  }, [sun]);
  return (
    <View>
      {bare ? null : (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.clip, { bottom: -past }]}>
          <Animated.View style={[StyleSheet.absoluteFill, { bottom: past, backgroundColor: day.paper }, dayS]} />
          <Animated.View style={[styles.above, { height: TALL + soft, top: -TALL - soft }, nightS]}>
            {/* One point longer than its place, so no seam shows where the light's edge begins. */}
            <View style={[styles.above, { top: 0, height: TALL + 1, backgroundColor: night.paper }]} />
            <LinearGradient colors={[night.paper, edge.first, edge.plum, edge.rose, edge.rose0]} locations={[0, 0.2, 0.45, 0.65, 1]} style={[styles.above, { bottom: 0, height: soft }]} />
          </Animated.View>
          {sun ? <Animated.View style={[styles.sun, sunS]}><Disc edge={edge} gold={sun.gold} glows /></Animated.View> : null}
        </View>
      )}
      <Animated.View style={[fade ? null : styles.clip, lit]}><Animated.View style={[style, litIn]}>{words(day, false)}</Animated.View></Animated.View>
      <Animated.View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden style={[StyleSheet.absoluteFill, styles.clip, under]}>
        <Animated.View style={[StyleSheet.absoluteFill, underIn]}>
          <Animated.View style={[styles.above, styles.clip, { height: TALL, top: -TALL }, dark]}>
            <Animated.View style={[styles.above, { top: TALL }, style, darkIn]}>{words(night, true)}</Animated.View>
          </Animated.View>
        </Animated.View>
      </Animated.View>
    </View>
  );
}

/** Words that wait to be told. */
export function Told({ told, comes = [0, 1], spoken, style, ...rest }: TextProps & { told?: SharedValue<number>; /** When in that they come, from 0 to 1. */ comes?: readonly [number, number]; /** A screen reader is on. It passes over what can't be seen at all. */ spoken: boolean }) {
  const s = useAnimatedStyle(() => ({ opacity: told ? Math.max(spoken ? LEAST : 0, ramp(comes[0], comes[1], told.value)) : 1 }), [told, spoken]);
  return <Animated.Text {...rest} style={[style, s]} />;
}

/** The sun on the page, as wide as the sky's own. */
const SUN = 44;
const styles = StyleSheet.create({
  sun: { position: 'absolute', left: -SUN / 2, top: -SUN / 2, width: SUN, height: SUN, borderRadius: RADIUS.full },
  gold: { position: 'absolute', left: SPACE[1], right: SPACE[1], top: SPACE[1], bottom: SPACE[1], borderRadius: RADIUS.full },
  round: { borderRadius: RADIUS.full },
  clip: { overflow: 'hidden' },
  above: { position: 'absolute', left: 0, right: 0 },
});
