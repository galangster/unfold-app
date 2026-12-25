import { memo, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Line } from 'react-native-svg';
import { AppText as Text } from '@/components/ui/AppText';
import { PressFade } from '@/components/ui/PressFade';
import { LightMove, StarPreview } from '@/constants/light';
import { Radius } from '@/constants/radius';
import { Page, Size, Spacing, Stroke } from '@/constants/spacing';
import { TextCap, Type } from '@/constants/typography';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { useScreenReaderEnabled } from '@/hooks/useScreenReaderEnabled';
import { Arrive, Leave } from '@/lib/arrive';
import { Touch } from '@/lib/haptics';
import type { SkyPlace, TouchSky } from '@/lib/sky-figures';
import { smartQuotes } from '@/lib/smart-quotes';
import type { StarDay } from '@/lib/star-days';
import { useTheme } from '@/lib/theme';
import { LightPool } from './LightPool';
import { useLight } from './useLight';

/** How far from a star a finger still means it. */
const REACH = 36;
/** How far a finger may stray and still have tapped. */
const SLOP = 10;
const GLOW = 92;
const RING = 72;
const HEART = 7;
/** Between a star and what it says. */
const GAP = Spacing['5'];
const WORDS = 232;
/** What the words need, with a title of two lines. */
const ROOM = 126;
/** How far they may reach over what stands under the sky. */
const SPILL = 48;
/** The page behind the words, so no star or line runs through them. */
const CALM = { width: WORDS * 1.7, height: 210 };

/** The star a finger means, or -1. */
export function nearestStar(stars: readonly SkyPlace[], shown: readonly boolean[], x: number, y: number): number {
  'worklet';
  let near = -1;
  let least = REACH;
  for (let i = 0; i < stars.length; i += 1) {
    const away = Math.hypot(stars[i].x - x, stars[i].y - y);
    if (shown[i] && away <= least) { near = i; least = away; }
  }
  return near;
}

/** The words go where the star's own lines don't, as long as there is room for them on both sides. */
function wordsAbove(star: SkyPlace, neighbours: readonly SkyPlace[], height: number): boolean {
  const over = star.y - ROOM - GAP;
  const under = height + SPILL - star.y - ROOM - GAP;
  if (over < 0 || under < 0) return over > under;
  return neighbours.reduce((sum, { y }) => sum + y - star.y, 0) > 0;
}

interface StarTouchProps extends TouchSky {
  width: number;
  height: number;
  /** What a day has to say, asked only of the star that is touched. */
  dayOf: (day: number) => StarDay;
  onOpen: (day: number) => void;
  /** A tap on the sky itself, with nothing open. */
  onSky?: () => void;
  /** The page under the sky, where it isn't the app's own. */
  ground?: string;
}

/**
 * Lets a finger ask a star which day it is. The sky steps back, a light gathers
 * on the star and in the lines that hold it, and its day is said beside it. A
 * finger that stays down can go from star to star, and the light goes with it.
 * It lies over a sky of the same size, and a quick swipe still scrolls the page.
 * A screen reader has the list of days instead, and a sky that stays a button.
 */
export const StarTouch = memo(function StarTouch(props: StarTouchProps) {
  return useScreenReaderEnabled() ? null : <Stars {...props} />;
});

function Stars({ width, height, stars, shown, threads, dayOf, onOpen, onSky, ground }: StarTouchProps) {
  const { colors, isDark } = useTheme();
  const page = ground ?? colors.background;
  const { light } = useLight();
  const { reducedMotion, entering, exiting } = useAccessibleAnimation();
  const [chosen, setChosen] = useState(-1);
  const at = useSharedValue(-1);
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const lit = useSharedValue(0);
  /** A finger that stayed down and has not found another star. */
  const resting = useSharedValue(false);
  const ring = useSharedValue(1);
  const star = stars[chosen];
  const day = useMemo(() => (chosen < 0 ? undefined : dayOf(chosen + 1)), [chosen, dayOf]);
  const open = day !== undefined && star !== undefined;

  useEffect(() => {
    at.value = open ? chosen : -1;
    if (!open) {
      lit.value = withTiming(0, LightMove.release);
      return;
    }
    // Another star is lit already: the light goes over to this one.
    const goes = lit.value > 0 && !reducedMotion;
    x.value = goes ? withTiming(star.x, LightMove.gather) : star.x;
    y.value = goes ? withTiming(star.y, LightMove.gather) : star.y;
    lit.value = withTiming(1, LightMove.gather);
    if (reducedMotion) return;
    ring.value = 0;
    ring.value = withTiming(1, LightMove.ring);
  }, [at, chosen, lit, open, reducedMotion, ring, star, x, y]);

  const touch = useMemo(() => {
    const choose = (next: number, tapped: boolean) => {
      if (next >= 0) void (tapped ? Touch.soft() : Touch.select());
      setChosen(next);
    };
    const tapped = (next: number) => {
      'worklet';
      if (next < 0 && at.value < 0) {
        if (onSky) runOnJS(onSky)();
        return;
      }
      // The same star again lets it go.
      at.value = next === at.value ? -1 : next;
      runOnJS(choose)(at.value, true);
    };
    const tap = Gesture.Tap().maxDuration(StarPreview.hold).onEnd((event) => tapped(nearestStar(stars, shown, event.x, event.y)));
    const slide = Gesture.Pan().activateAfterLongPress(StarPreview.hold)
      .onStart((event) => {
        const next = nearestStar(stars, shown, event.x, event.y);
        resting.value = next < 0 || next === at.value;
        if (next < 0 || next === at.value) return;
        at.value = next;
        runOnJS(choose)(next, true);
      })
      .onUpdate((event) => {
        const next = nearestStar(stars, shown, event.x, event.y);
        if (next < 0 || next === at.value) return;
        resting.value = false;
        at.value = next;
        runOnJS(choose)(next, false);
      })
      // A slow tap is still a tap: on the sky, or on the star that is lit.
      .onEnd((event) => {
        if (resting.value && Math.hypot(event.translationX, event.translationY) < SLOP) tapped(nearestStar(stars, shown, event.x, event.y));
      });
    return Gesture.Exclusive(slide, tap);
  }, [at, onSky, resting, shown, stars]);

  const veil = useAnimatedStyle(() => ({ opacity: lit.value * StarPreview.veil }));
  const glow = useAnimatedStyle(() => ({ opacity: lit.value, transform: [{ translateX: x.value }, { translateY: y.value }, { scale: 0.7 + lit.value * 0.3 }] }));
  const going = useAnimatedStyle(() => ({ opacity: 1.6 * ring.value * (1 - ring.value), transform: [{ translateX: x.value }, { translateY: y.value }, { scale: 0.3 + ring.value * 0.7 }] }));

  const above = open && wordsAbove(star, threads[chosen] ?? [], height);
  const left = open ? Math.max(Page.gutter / 2, Math.min(width - WORDS - Page.gutter / 2, star.x - WORDS / 2)) : 0;
  const place = open ? { left, ...(above ? { bottom: height - star.y + GAP } : { top: star.y + GAP }) } : null;

  return (
    <View style={[styles.over, { width, height }]} pointerEvents="box-none">
      <GestureDetector gesture={touch}>
        <View testID="star-touch" collapsable={false} style={StyleSheet.absoluteFill}>
          <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: page }, veil]} />
          {open ? (
            <Animated.View key={chosen} pointerEvents="none" entering={entering(Arrive.page())} exiting={exiting(Leave.quick())} style={StyleSheet.absoluteFill}>
              <Svg width={width} height={height}>
                {threads[chosen].map((end) => (
                  <Line key={`${end.x}-${end.y}`} x1={star.x} y1={star.y} x2={end.x} y2={end.y} stroke={light} strokeWidth={Stroke.strong} strokeLinecap="round" />
                ))}
              </Svg>
            </Animated.View>
          ) : null}
          <Animated.View pointerEvents="none" style={[styles.middle, going]}><View style={[styles.ring, { borderColor: light }]} /></Animated.View>
          <Animated.View pointerEvents="none" style={[styles.middle, glow]}>
            <View style={styles.pool}><LightPool width={GLOW} color={light} strength={0.9} /></View>
            <View style={[styles.heart, { backgroundColor: isDark ? colors.text : light }]} />
          </Animated.View>
        </View>
      </GestureDetector>
      {open ? (
        <Animated.View key={`says-${chosen}`} testID="star-says" entering={entering(Arrive.page())} exiting={exiting(Leave.quick())} style={[styles.words, place]} pointerEvents="box-none">
          <View pointerEvents="none" style={styles.calm}><LightPool width={CALM.width} height={CALM.height} color={page} strength={1} /></View>
          <PressFade
            onPress={() => { setChosen(-1); if (day.canOpen) onOpen(day.day); }}
            accessibilityRole="button"
            accessibilityState={{ disabled: !day.canOpen }}
            accessibilityLabel={[`Day ${day.day}`, day.title, day.reference, day.line].filter(Boolean).join('. ')}
            style={styles.press}
          >
            <Text maxFontSizeMultiplier={TextCap.label} style={[styles.small, { color: colors.textMuted }]}>{[`Day ${day.day}`, day.reference].filter(Boolean).join(' · ')}</Text>
            {day.title ? <Text numberOfLines={2} maxFontSizeMultiplier={TextCap.label} style={[styles.title, { color: colors.text }]}>{smartQuotes(day.title)}</Text> : null}
            <Text maxFontSizeMultiplier={TextCap.label} style={[styles.small, { color: day.canOpen ? colors.accent : colors.textMuted }]}>{day.line}</Text>
          </PressFade>
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  over: { position: 'absolute', left: 0, top: 0 },
  // A point: what it holds is centered on the star.
  middle: { position: 'absolute', left: 0, top: 0, width: 0, height: 0, alignItems: 'center', justifyContent: 'center' },
  pool: { position: 'absolute', left: -GLOW / 2, top: -GLOW / 2 },
  heart: { position: 'absolute', left: -HEART / 2, top: -HEART / 2, width: HEART, height: HEART, borderRadius: Radius.full },
  ring: { position: 'absolute', left: -RING / 2, top: -RING / 2, width: RING, height: RING, borderRadius: Radius.full, borderWidth: Stroke.line },
  words: { position: 'absolute', width: WORDS, alignItems: 'center', justifyContent: 'center' },
  calm: { position: 'absolute' },
  press: { minHeight: Size.touch, alignItems: 'center', justifyContent: 'center', gap: Spacing['1'], paddingVertical: Spacing['1'] },
  small: { ...Type.line.text.footnote, textAlign: 'center' },
  title: { ...Type.block.title.lg, textAlign: 'center' },
});
