/** @jsxImportSource react */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Gesture, GestureDetector, type NativeGesture } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation, runOnJS, useAnimatedStyle, useSharedValue, withDelay, withSequence, withSpring, withTiming, type SharedValue,
} from 'react-native-reanimated';
import { useLight } from '@/components/light/useLight';
import { alpha } from '@/components/ui';
import { Duration, Ease, SpringConfig, beat } from '@/constants/animations';
import { Glowing } from '@/constants/light';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { FIRST_CHAPTER, LAST_CHAPTER } from '@/lib/bible-chapter-order';
import { chapterSwipeMetrics } from '@/lib/adaptive-layout';
import { pageTurnDirection } from '@/lib/bible-page-turn';
import { useTheme } from '@/lib/theme';

/**
 * The page takes a sideways drag this early, and lets a scroll have it this early.
 * A thumb's arc still turns the page: up to about 40 degrees counts as sideways.
 */
const SWIPE_ACTIVATE_X = 12;
const SWIPE_FAIL_Y = 10;
/** The edge of the screen belongs to the way back. */
const BACK_EDGE = 20;
/** How much of a drag shows where there is no chapter to turn to. */
const EDGE_RESISTANCE = 4;
/** The page beneath moves this share of the way, and dims, as one lies over it. */
const BENEATH_TRAVEL = 0.28;
const BENEATH_DIM = 0.55;
/** The light along the edge of a page as it is turned. */
const EDGE_LIGHT = 40;
const AFTER_TURN_MS = 380;
/** How far the next page looks in, once, the first time the reader is opened. */
const PEEK = 0.16;

export interface ChapterPagerHandle {
  turn: (direction: -1 | 1) => void;
}

interface ChapterPagerProps {
  ref?: React.Ref<ChapterPagerHandle>;
  /** The chapter being read, by its number. Mount a new pager to jump to a chapter further away. */
  number: number;
  width: number;
  /** The reader turned to the chapter beside this one. */
  onTurn: (direction: -1 | 1) => void;
  /** Shows that pages turn. */
  peeks: boolean;
  onPeeked: () => void;
  renderPage: (page: { number: number; active: boolean; settled: boolean; scrollGesture: NativeGesture }) => React.ReactNode;
}

const inBible = (number: number) => number >= FIRST_CHAPTER && number <= LAST_CHAPTER;

/**
 * The chapters as pages in a stack. The page under the finger follows it, the next
 * one comes in over it with light along its edge, and nothing is swapped at the end:
 * the page that slid in is the page being read.
 */
export function ChapterPager({ ref, number, width, onTurn, peeks, onPeeked, renderPage }: ChapterPagerProps) {
  const { reducedMotion } = useAccessibleAnimation();
  const { distanceThreshold } = chapterSwipeMetrics(width);
  // Where the reader is, in chapters. Between two whole numbers a page is being turned.
  const at = useSharedValue(number);
  const from = useSharedValue(number);
  // The chapter the page is on its way to. It runs ahead of `number` until React has caught up.
  const heading = useSharedValue(number);
  const caught = useSharedValue(false);
  useEffect(() => { heading.value = number; }, [heading, number]);

  const scrollGestures = useRef(new Map<number, NativeGesture>());
  const gestureFor = (page: number) => {
    const known = scrollGestures.current.get(page);
    if (known) return known;
    const made = Gesture.Native();
    scrollGestures.current.set(page, made);
    return made;
  };

  // The pages beside this one are built once it has come to rest, or as soon as a finger asks for them.
  const [rested, setRested] = useState<number | null>(null);
  const [kept, setKept] = useState<number[]>([number]);
  const settled = rested === number;
  useEffect(() => {
    if (settled) return;
    const timer = setTimeout(() => {
      setRested(number);
      setKept([number - 1, number, number + 1]);
      for (const page of scrollGestures.current.keys()) if (Math.abs(page - number) > 2) scrollGestures.current.delete(page);
    }, AFTER_TURN_MS);
    return () => clearTimeout(timer);
  }, [number, settled]);
  const bringBeside = useCallback(() => {
    setKept((pages) => (pages.includes(number - 1) && pages.includes(number + 1)
      ? pages
      : [...new Set([...pages, number - 1, number, number + 1])]));
  }, [number]);
  const pages = [...new Set([...kept, number])].filter((page) => inBible(page) && Math.abs(page - number) <= 2).sort((a, b) => a - b);

  const turnTo = useCallback((direction: -1 | 1) => {
    if (inBible(number + direction)) onTurn(direction);
  }, [number, onTurn]);

  const turn = useCallback((direction: -1 | 1) => {
    if (!inBible(number + direction)) return;
    bringBeside();
    heading.value = number + direction;
    at.value = reducedMotion ? number + direction : withSpring(number + direction, SpringConfig.smooth);
    onTurn(direction);
  }, [at, bringBeside, heading, number, onTurn, reducedMotion]);
  React.useImperativeHandle(ref, () => ({ turn }), [turn]);

  const canGoBack = inBible(number - 1);
  const canGoOn = inBible(number + 1);
  const pan = useMemo(() => Gesture.Pan()
    // The page's own scroll waits until this has let go. A thumb's arc would
    // otherwise be taken by the scroll, which read as "swiping does nothing".
    .blocksExternalGesture(gestureFor(number))
    .hitSlop({ left: -BACK_EDGE })
    .activeOffsetX([-SWIPE_ACTIVATE_X, SWIPE_ACTIVATE_X])
    .failOffsetY([-SWIPE_FAIL_Y, SWIPE_FAIL_Y])
    .onStart(() => {
      'worklet';
      // A page can be caught while it is still turning, once the chapter it goes to is open.
      caught.value = heading.value === number;
      if (!caught.value) return;
      cancelAnimation(at);
      from.value = at.value;
      runOnJS(bringBeside)();
    })
    .onUpdate((event) => {
      'worklet';
      if (!caught.value) return;
      let to = from.value - event.translationX / width;
      if (!canGoBack && to < number) to = number + (to - number) / EDGE_RESISTANCE;
      if (!canGoOn && to > number) to = number + (to - number) / EDGE_RESISTANCE;
      at.value = Math.min(number + 1, Math.max(number - 1, to));
    })
    .onEnd((event) => {
      'worklet';
      if (!caught.value) return;
      const speed = -event.velocityX;
      const direction = pageTurnDirection({
        gone: (at.value - number) * width, dragged: (at.value - from.value) * width, speed, threshold: distanceThreshold, canGoOn, canGoBack,
      });
      heading.value = number + direction;
      at.value = reducedMotion
        ? number + direction
        : withSpring(number + direction, { ...SpringConfig.smooth, velocity: speed / width });
      if (direction !== 0) runOnJS(turnTo)(direction);
    }),
  [at, bringBeside, canGoBack, canGoOn, caught, distanceThreshold, from, heading, number, reducedMotion, turnTo, width]);

  useEffect(() => {
    if (!peeks || !settled || heading.value !== number) return;
    onPeeked();
    const direction = canGoOn ? 1 : -1;
    at.value = withDelay(beat(1), withSequence(
      withTiming(number + direction * PEEK, { duration: Duration.slow, easing: Ease.out }),
      withDelay(beat(1), withTiming(number, { duration: Duration.slow, easing: Ease.out })),
    ));
  }, [at, canGoOn, heading, number, onPeeked, peeks, settled]);

  return (
    <GestureDetector gesture={pan}>
      <View style={styles.stack} collapsable={false}>
        {pages.map((page) => (
          <Page key={page} number={page} at={at} width={width} active={page === number}>
            {renderPage({ number: page, active: page === number, settled: settled && page === number, scrollGesture: gestureFor(page) })}
          </Page>
        ))}
      </View>
    </GestureDetector>
  );
}

function Page({ number, at, width, active, children }: {
  number: number;
  at: SharedValue<number>;
  width: number;
  active: boolean;
  children: React.ReactNode;
}) {
  const { colors } = useTheme();
  const { light, mode } = useLight();
  const placed = useAnimatedStyle(() => {
    const away = number - at.value;
    return {
      transform: [{ translateX: away >= 0 ? away * width : away * width * BENEATH_TRAVEL }],
    };
  });
  const beneath = useAnimatedStyle(() => {
    const away = number - at.value;
    // Fully covered: nothing to draw.
    if (away <= -1) return { opacity: 0 };
    return { opacity: away < 0 ? 1 + away * BENEATH_DIM : 1 };
  });
  const edge = useAnimatedStyle(() => {
    const away = number - at.value;
    return { opacity: away > 0 && away < 1 ? Math.sin(away * Math.PI) ** 0.6 : 0 };
  });
  return (
    <Animated.View
      pointerEvents={active ? 'auto' : 'none'}
      accessibilityElementsHidden={!active}
      importantForAccessibility={active ? 'auto' : 'no-hide-descendants'}
      style={[StyleSheet.absoluteFill, { backgroundColor: colors.background }, placed]}
    >
      <Animated.View style={[styles.fill, beneath]}>{children}</Animated.View>
      <Animated.View pointerEvents="none" style={[styles.edge, edge]}>
        <LinearGradient
          colors={[alpha(light, Glowing.tab[mode]), alpha(light, 0)]}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={StyleSheet.absoluteFill}
        />
        <View style={[styles.line, { backgroundColor: light }]} />
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  stack: { flex: 1, overflow: 'hidden' },
  fill: { flex: 1 },
  edge: { position: 'absolute', left: 0, top: 0, bottom: 0, width: EDGE_LIGHT },
  line: { position: 'absolute', left: 0, top: 0, bottom: 0, width: StyleSheet.hairlineWidth },
});
