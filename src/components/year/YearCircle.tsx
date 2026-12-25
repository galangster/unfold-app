import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AlphaType, ColorType, FilterMode, ImageShader, MipmapMode, Skia, type SkImage } from '@shopify/react-native-skia';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { cancelAnimation, runOnJS, useAnimatedStyle, useDerivedValue, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { LightField } from '@/components/light/LightField';
import { calmly } from '@/components/light/sunrise';
import { useOpening } from '@/components/light/useFlow';
import { AppText as Text } from '@/components/ui/AppText';
import { YearMove } from '@/constants/light';
import { TextCap, Type } from '@/constants/typography';
import { DAYS_IN_RING, type RingLabel, type YearRing } from '@/lib/church-year';
import { ringLamps, ringPixels, type RingPlace, type YearLayout } from '@/lib/church-year-ring';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { Arrive, Leave } from '@/lib/arrive';
import { useTheme } from '@/lib/theme';
import { dayWidth, restingDay, ringBetween, thrown, touchedDay, turnedBy } from './ring-turn';
import { lampTips, yearEffect } from './year-shader';

const LABEL = { width: 120, height: 20 } as const;
/** Names on the lower half are turned about, so none stands on its head. They go out as they turn (cosine of the angle). */
const TURNS = { at: -0.3, over: 0.1 } as const;
/** On a ring this small the names would touch one another, so they go. */
const NAMED = { from: 78, over: 8 } as const;

/** A tap within these of the lines, over and under them, is a tap on a day (points). */
const REACH = { over: 24, under: 28 } as const;
/** The new ring is put in once the light has gone over to the one before it (ms). */
const CROSSED = YearMove.changes.duration + 60;

const pictureOf = (first: YearRing, second: YearRing): SkImage | null => Skia.Image.MakeImage(
  { width: DAYS_IN_RING, height: 4, alphaType: AlphaType.Opaque, colorType: ColorType.RGBA_8888 },
  Skia.Data.fromBytes(ringPixels(first, second)),
  DAYS_IN_RING * 4,
);

const Name = memo(function Name({ label, at, place, near, up, names, middle }: {
  label: RingLabel;
  at: SharedValue<number>;
  place: Readonly<{ value: RingPlace }>;
  near: SharedValue<number>;
  up: Readonly<{ value: number }>;
  names: number;
  middle: number;
}) {
  const { colors } = useTheme();
  const day = label.at;
  const stands = useAnimatedStyle(() => {
    const angle = ((day - at.value) / DAYS_IN_RING) * Math.PI * 2;
    const { radius, top, length } = place.value;
    const out = radius + length + names;
    const under = Math.cos(angle) - TURNS.at;
    const turning = Math.min(1, Math.abs(under) / TURNS.over);
    return {
      opacity: Math.max(0, 1 - near.value * 4) * Math.max(0, Math.min(1, up.value * 2 - 1)) * turning * Math.max(0, Math.min(1, (radius - NAMED.from) / NAMED.over)),
      transform: [
        { translateX: middle + Math.sin(angle) * out - LABEL.width / 2 },
        { translateY: top + radius - Math.cos(angle) * out - LABEL.height / 2 },
        { rotate: `${under < 0 ? angle + Math.PI : angle}rad` },
      ],
    };
  });
  return (
    <Animated.View style={[styles.name, stands]}>
      <Text numberOfLines={1} maxFontSizeMultiplier={TextCap.label} style={[styles.word, { color: colors.textMuted }]}>{label.name}</Text>
    </Animated.View>
  );
});

/**
 * The 365 lights, and the finger that turns them. `at` is the day at the top,
 * counted from today; the screen may set it too. `near` and `aside` say where
 * the ring stands. Another `ring` comes in over the one before it.
 */
export const YearCircle = memo(function YearCircle({ ring, layout, width, height, at, near, aside, live, still, turns, isNear, onTap }: {
  ring: YearRing;
  layout: YearLayout;
  width: number;
  height: number;
  at: SharedValue<number>;
  near: SharedValue<number>;
  aside: SharedValue<number>;
  /** How high the day at the top is. */
  live: SharedValue<number>;
  still: boolean;
  /** A finger can turn it. */
  turns: boolean;
  isNear: boolean;
  /** A tap in the middle of the whole ring. */
  onTap: () => void;
}) {
  const { entering, exiting } = useAccessibleAnimation();
  const { now, seconds } = useOpening(still, YearMove.comes);
  const up = useDerivedValue(() => calmly(now.value / YearMove.comes));

  // Two ways of keeping the year at a time. The new one is put where the one
  // that can't be seen was, so nothing jumps before the light goes over to it.
  // Someone who tries them quickly sees the last one next.
  const [pair, setPair] = useState({ rings: [ring, ring] as const, shows: 0 as 0 | 1 });
  const shown = useRef(ring);
  const [crosses, setCrosses] = useState(false);
  useEffect(() => {
    if (crosses || shown.current === ring) return;
    shown.current = ring;
    setCrosses(!still);
    setPair(({ rings, shows }) => (shows === 0 ? { rings: [rings[0], ring], shows: 1 } : { rings: [ring, rings[1]], shows: 0 }));
  }, [crosses, ring, still]);
  useEffect(() => {
    if (!crosses) return;
    const crossed = setTimeout(() => setCrosses(false), CROSSED);
    return () => clearTimeout(crossed);
  }, [crosses]);
  const mix = useSharedValue(0);
  useEffect(() => {
    mix.value = still ? pair.shows : withTiming(pair.shows, YearMove.changes);
  }, [mix, pair.shows, still]);
  const picture = useMemo(() => pictureOf(pair.rings[0], pair.rings[1]), [pair.rings]);
  const lamps = useMemo(() => [...ringLamps(pair.rings[0]), ...ringLamps(pair.rings[1])], [pair.rings]);

  const { whole, ask, day, wide, names, middle, half } = layout;
  const place = useDerivedValue(() => ringBetween(whole, ask, day, near.value, aside.value), [ask, day, whole]);
  const uniforms = useDerivedValue(() => {
    const { radius, top, length } = place.value;
    return {
      u_c: [middle, top + radius], u_R: radius, u_len: length, u_turn: at.value, u_near: near.value,
      u_up: up.value, u_live: live.value, u_mix: mix.value, u_half: half, u_wide: wide,
      u_tips: lampTips(lamps, place.value, middle, at.value, up.value, seconds.value),
    };
  }, [half, lamps, middle, wide]);

  const great = useMemo(() => ring.feasts.map((feast) => feast.at), [ring]);
  const { from, to } = ring;
  const touch = useMemo(() => {
    const pan = Gesture.Pan().enabled(turns).minDistance(4)
      .onStart(() => { cancelAnimation(at); })
      .onChange((event) => {
        const { radius, top } = place.value;
        // By the size it comes to, so a finger that is early doesn't turn it faster.
        const by = isNear ? -event.changeX / dayWidth(day.radius) : turnedBy(event.x - middle, event.y - top - radius, event.changeX, event.changeY, radius);
        at.value = Math.max(from, Math.min(to, at.value + by));
      })
      .onEnd((event) => {
        const { radius, top } = place.value;
        const goes = at.value + thrown(event.x - middle, event.y - top - radius, event.velocityX, event.velocityY, isNear, isNear ? day.radius : radius);
        const rests = restingDay(goes, great, from, to);
        at.value = still ? rests : withTiming(rests, YearMove.settles);
      });
    const tap = Gesture.Tap().enabled(turns).onEnd((event) => {
      const { radius, top, length } = place.value;
      const x = event.x - middle;
      const y = event.y - top - radius;
      if (isNear) {
        // Only a day that can be seen: not on the way there, and not through the words.
        if (near.value < 0.99 || Math.abs(x) > half || event.y < top - length - REACH.over || event.y > top + REACH.under) return;
        const goes = restingDay(at.value + x / dayWidth(radius), [], from, to);
        at.value = still ? goes : withTiming(goes, YearMove.settles);
        return;
      }
      if (near.value > 0.01) return;
      const away = Math.hypot(x, y);
      if (away < radius * 0.72) runOnJS(onTap)();
      else if (away < radius + length + names * 2) {
        const goes = restingDay(touchedDay(x, y, at.value, from, to), great, from, to);
        at.value = still ? goes : withTiming(goes, YearMove.returns);
      }
    });
    return Gesture.Exclusive(pan, tap);
  }, [at, day.radius, from, great, half, isNear, middle, names, near, onTap, place, still, to, turns]);

  const days = useMemo(() => (picture ? (
    <ImageShader image={picture} tx="repeat" ty="clamp" fit="none" rect={{ x: 0, y: 0, width: DAYS_IN_RING, height: 4 }} sampling={{ filter: FilterMode.Linear, mipmap: MipmapMode.None }} />
  ) : null), [picture]);

  return (
    <GestureDetector gesture={touch}>
      <View style={StyleSheet.absoluteFill} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID="year-circle">
        {days ? <LightField effect={yearEffect()} width={width} height={height} seconds={seconds} uniforms={uniforms}>{days}</LightField> : null}
        {ring.labels.map((label) => (
          <Animated.View key={`${label.name} ${label.at}`} entering={entering(Arrive.linger())} exiting={exiting(Leave.quick())} style={StyleSheet.absoluteFill}>
            <Name label={label} at={at} place={place} near={near} up={up} names={names} middle={middle} />
          </Animated.View>
        ))}
      </View>
    </GestureDetector>
  );
});

const styles = StyleSheet.create({
  name: { position: 'absolute', left: 0, top: 0, width: LABEL.width, height: LABEL.height, alignItems: 'center', justifyContent: 'center' },
  word: { ...Type.line.text.footnote },
});
