import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View, useWindowDimensions, type GestureResponderEvent, type LayoutChangeEvent } from 'react-native';
import Animated, { ReduceMotion, cancelAnimation, useAnimatedStyle, useDerivedValue, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { Ease } from '@/constants/animations';
import { Flow, Verses } from '@/constants/light';
import { Spacing } from '@/constants/spacing';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { useLowPowerMode } from '@/hooks/useLowPowerMode';
import { LightField } from './LightField';
import { between, calmly, share } from './sunrise';
import { inSteps } from './useFlow';
import { useLightSeen } from './useLightSeen';
import { useRipples } from './useRipples';
import { versePlace, verseSeat, verseUnder, type VerseView } from './verse-lights';
import { OWN_LIGHTS, QUIET_PLACES, verseLightsEffect } from './verse-lights-shader';

/** How a page looks at the field. */
export interface VerseSight {
  /** Points between lights on a phone 402 points wide. A wider page spreads them. */
  spacing: number;
  tilt: number;
  turn: number;
  /** Where its middle stands, as a share of the area's height, and of its width. */
  y: number;
  x?: number;
  /** Everything still in one light: 1. */
  one: number;
  /** How far the lights have come out of it. */
  out: number;
  /** How strong the field is. */
  field: number;
  /** The thread between the reader's own lights. */
  thread: number;
  /** The day that comes from the light in the middle. */
  day: number;
  /** 1 to hold the verse in `over` in the middle instead of the heart of the field. */
  held: number;
}

/** Where words stand, in the area's own points. The field goes quiet there. */
export interface WordsArea { x: number; y: number; width: number; height: number }

interface OwnLight { n: number; was: number; will: number; at: number }
/** One move from a view to the next. */
interface Move { from: VerseSight; to: VerseSight; began: number; lasts: number }
interface Scene {
  move: Move;
  /** The one before it. It goes on under the new one, so a page turned early never stops the field short. */
  before: Move;
  lights: OwnLight[];
  /** Middle and half size of each quiet place: this page's, then the last one's. */
  quiet: number[];
  quietAt: number;
  goneAt: number;
}

const HALF = QUIET_PLACES / 2;
const PHONE = 402;
const NEVER = -1e9;
/** The field's clock goes on where the last one left it, so one screen can hand the scene to the next. */
let lastClock = 0;
/** That clock while its field is still there: the next screen is drawn before the last one goes. */
let running: SharedValue<number> | null = null;

const strengthOf = (light: OwnLight, now: number) => {
  'worklet';
  const coming = light.will > light.was;
  return between(light.was, light.will, calmly(share(now, light.at, light.at + (coming ? Verses.kindles : Verses.fades))));
};

/** A part of the way between two views. The scale goes by even steps to the eye, so a long way in is one calm move. */
const meet = (from: VerseSight, to: VerseSight, at: number): VerseSight => {
  'worklet';
  return {
    spacing: Math.exp(between(Math.log(from.spacing), Math.log(to.spacing), at)),
    tilt: between(from.tilt, to.tilt, at),
    turn: between(from.turn, to.turn, at),
    y: between(from.y, to.y, at),
    x: between(from.x ?? 0.5, to.x ?? 0.5, at),
    one: between(from.one, to.one, at),
    out: between(from.out, to.out, at),
    field: between(from.field, to.field, at),
    thread: between(from.thread, to.thread, at),
    day: between(from.day, to.day, at),
    held: between(from.held, to.held, at),
  };
};

const along = ({ began, lasts }: Move, now: number) => {
  'worklet';
  return calmly(share(now, began, began + lasts));
};

/** The way the field is seen at this moment. */
const sightAt = ({ move, before }: Scene, now: number): VerseSight => {
  'worklet';
  return meet(meet(before.from, before.to, along(before, now)), move.to, along(move, now));
};

/** The same, in the area's points. */
const viewOf = (sight: VerseSight, over: number, width: number, height: number, wide: number): VerseView & { out: number } => {
  'worklet';
  const seat = verseSeat(over);
  // It glides to the held verse as the field grows, so the verse is never carried across the page.
  const near = Math.min(sight.held, calmly(share(Math.log(sight.spacing), Math.log(1.05), Math.log(9.45))));
  const ca = Math.cos(sight.turn);
  const sa = Math.sin(sight.turn);
  return {
    spacing: sight.spacing * wide,
    tilt: sight.tilt,
    turn: sight.turn,
    out: sight.out,
    x: width * (sight.x ?? 0.5),
    y: height * sight.y,
    overX: (seat.x * ca - seat.y * sa) * near,
    overY: (seat.x * sa + seat.y * ca) * near,
  };
};

const widen = (width: number, height: number) => Math.min(Verses.widest, Math.max(Verses.narrowest, Math.min(width, height * 0.56) / PHONE));

/** Where these verses stand once the page has come to rest, for names beside them. */
export function versePlaces(verses: readonly number[], sight: VerseSight, size: { width: number; height: number }, over = 0) {
  const view = viewOf(sight, over, size.width, size.height, widen(size.width, size.height));
  return verses.map((n) => ({ n, ...versePlace(n, view) }));
}

const standing = (sight: VerseSight): Move => ({ from: sight, to: sight, began: NEVER, lasts: 1 });
const unquiet = () => new Array<number>(QUIET_PLACES * 4).fill(0);

/**
 * Every verse of the Bible as one light, behind a run of pages. Each page has
 * its own way of seeing the field (`sight`), and the field moves from one to
 * the next without a cut. `lit` are the reader's own verses. The field is quiet
 * where `words` stand. With Reduce Motion each page's view fades in and stands.
 */
export function VerseLights({ page, sight, first, lasts = Verses.moves, lit = [], over = 0, words = [], rests = false, among, onVerse }: {
  /** A new one starts the move to a new `sight`. */
  page: string;
  sight: VerseSight;
  /** How the field is seen before the first page: the last screen's view, or the dark. */
  first: VerseSight;
  /** How long the move takes (ms). */
  lasts?: number;
  /** The reader's own verses, at most eight. */
  lit?: readonly number[];
  /** The verse a page can hold in its middle. */
  over?: number;
  words?: readonly WordsArea[];
  /** Nothing moves once this page has arrived, as behind a price. */
  rests?: boolean;
  /** The verses a finger can find. Without them the field does not answer. */
  among?: readonly number[];
  onVerse?: (n: number) => void;
}) {
  const { reducedMotion } = useAccessibleAnimation();
  const seen = useLightSeen(true);
  // Saving power, a page still opens and an answer still lights. Then everything holds still.
  const saving = useLowPowerMode() === true;
  // It fills the window, so it is drawn in place from the first frame. Its layout only corrects that.
  const windowSize = useWindowDimensions();
  const [size, setSize] = useState({ width: windowSize.width, height: windowSize.height });
  const [began] = useState(() => running?.value ?? lastClock);
  const clock = useSharedValue(began);
  const shown = useSharedValue(1);
  const { touches, listen } = useRipples();
  const [dark] = useState<Scene>(() => ({ move: standing(first), before: standing(first), lights: [], quiet: unquiet(), quietAt: NEVER, goneAt: NEVER }));
  const scene = useSharedValue(dark);
  /** The same on this side, where the pages change. */
  const held = useRef(dark);

  const set = (next: Partial<Scene>) => {
    held.current = { ...held.current, ...next };
    scene.value = held.current;
  };

  const litKey = lit.join();
  // The clock runs on for a while after anything that moves, and then rests.
  useEffect(() => {
    if (reducedMotion || !seen) return;
    const runs = rests || saving ? Math.max(lasts, Verses.kindles, Verses.hushes) + Verses.settles : Flow.lasts;
    clock.value = withTiming(clock.value + runs, { duration: runs, easing: Ease.steady });
    running = clock;
    return () => {
      cancelAnimation(clock);
      lastClock = clock.value;
      if (running === clock) running = null;
    };
  }, [clock, lasts, litKey, page, reducedMotion, rests, saving, seen]);

  const shownPage = useRef<string | null>(null);
  useEffect(() => {
    if (shownPage.current === page) {
      // Reduce Motion was turned on during a move: the page is there at once.
      const { move, before } = held.current;
      // The window took another shape, and the page's middle went with it.
      if (move.to.y !== sight.y) set({ move: { ...move, to: { ...move.to, y: sight.y } } });
      if (reducedMotion) set({ move: { ...held.current.move, began: NEVER }, before: { ...before, began: NEVER }, quietAt: NEVER, goneAt: NEVER });
      return;
    }
    shownPage.current = page;
    const now = clock.value;
    const quiet = unquiet();
    held.current.quiet.slice(0, HALF * 4).forEach((value, i) => { quiet[HALF * 4 + i] = value; });
    const { move: last, before } = held.current;
    set({
      // The move before that one is all but over, so it stands where it is.
      before: { ...last, from: meet(before.from, before.to, along(before, now)) },
      move: { from: last.to, to: sight, began: reducedMotion ? NEVER : now, lasts },
      quiet,
      quietAt: reducedMotion ? NEVER : now,
      goneAt: reducedMotion ? NEVER : now,
    });
    if (reducedMotion) {
      shown.value = 0;
      // A page that only fades is what Reduce Motion asks for. Left alone, Reanimated would leave the fade out too.
      shown.value = withTiming(1, { duration: Verses.fades, easing: Ease.out, reduceMotion: ReduceMotion.Never });
    }
    // `sight` belongs to its page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lasts, page, reducedMotion, sight.y]);

  const wordsKey = words.map(({ x, y, width, height }) => [x, y, width, height].map(Math.round).join()).join('/');
  useEffect(() => {
    const quiet = [...held.current.quiet];
    for (let i = 0; i < HALF; i += 1) {
      const area = words[i];
      const half = area ? [area.width / 2, area.height / 2] : [0, 0];
      quiet.splice(i * 4, 4, ...(area ? [area.x + half[0], area.y + half[1], Math.max(1, half[0]), Math.max(1, half[1])] : [0, 0, 0, 0]));
    }
    set({ quiet });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, wordsKey]);

  useEffect(() => {
    const now = reducedMotion ? 0 : clock.value;
    const at = reducedMotion ? NEVER : now;
    const kept = held.current.lights
      .map((light) => {
        const will = lit.includes(light.n) ? 1 : 0;
        if (will === light.will) return reducedMotion ? { ...light, at: NEVER } : light;
        return { n: light.n, was: strengthOf(light, now), will, at };
      })
      .filter((light) => light.will === 1 || (!reducedMotion && now - light.at < Verses.fades));
    const fresh = lit.filter((n) => !kept.some((light) => light.n === n)).map((n) => ({ n, was: 0, will: 1, at }));
    // Around the heart, so the thread between them never crosses itself. One that is going makes room for one that comes.
    const all = [...kept, ...fresh].sort((a, b) => b.will - a.will).slice(0, OWN_LIGHTS);
    set({ lights: all.sort((a, b) => angleOf(a.n) - angleOf(b.n)) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clock, litKey, reducedMotion]);

  const now = useDerivedValue(() => inSteps(clock.value, Flow.frame));
  const seconds = useDerivedValue(() => ((reducedMotion ? Flow.still : now.value) / 1000) * Flow.pace);
  const { width, height } = size;
  const wide = widen(width, height);
  const uniforms = useDerivedValue(() => {
    const { lights, quiet, quietAt, goneAt } = scene.value;
    const at = now.value;
    const seenAs = sightAt(scene.value, at);
    const view = viewOf(seenAs, over, width, height, wide);
    const own: number[] = [];
    for (let i = 0; i < OWN_LIGHTS; i += 1) {
      const light = lights[i];
      if (!light) {
        own.push(0, 0, 0, 1);
        continue;
      }
      const place = versePlace(light.n, view);
      own.push(place.x, place.y, strengthOf(light, at) * (1 - seenAs.day), 1);
    }
    const still: number[] = [];
    for (let i = 0; i < QUIET_PLACES; i += 1) {
      const there = quiet[i * 4 + 2] > 0 ? 1 : 0;
      still.push(there * (i < HALF ? calmly(share(at, quietAt, quietAt + Verses.hushes)) : 1 - calmly(share(at, goneAt, goneAt + Verses.wakes))));
    }
    const dawn = versePlace(over, view);
    const hand = touches.map(({ x, y, gone }) => [x.value, y.value, gone.value >= 1 ? 1 : gone.value]);
    return {
      u_view: [view.spacing, view.tilt, view.turn, view.out],
      u_middle: [view.x, view.y, view.overX, view.overY],
      u_mood: [seenAs.one, seenAs.day, seenAs.thread, seenAs.field],
      u_dawn: [dawn.x, dawn.y],
      u_own: own,
      u_quiet: quiet,
      u_still: still,
      u_touch0: hand[0],
      u_touch1: hand[1],
      u_touch2: hand[2],
      u_touch3: hand[3],
      u_hush: reducedMotion ? 1 : 0,
    };
  });

  const onLayout = ({ nativeEvent: { layout } }: LayoutChangeEvent) => {
    setSize((was) => (was.width === layout.width && was.height === layout.height ? was : { width: layout.width, height: layout.height }));
  };
  const find = ({ nativeEvent: { locationX, locationY } }: GestureResponderEvent) => {
    if (!among) return;
    const at = reducedMotion ? 0 : clock.value;
    const found = verseUnder(locationX, locationY, viewOf(sightAt(held.current, at), over, width, height, wide), among, Spacing['16']);
    if (found !== null) onVerse?.(found);
  };
  const fading = useAnimatedStyle(() => ({ opacity: shown.value }));

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents={among ? 'box-only' : 'none'} onLayout={onLayout} testID="verse-lights" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" onStartShouldSetResponder={() => among !== undefined} onResponderGrant={listen.onTouchStart} onResponderMove={listen.onTouchMove} onResponderRelease={find}>
      <Animated.View style={[StyleSheet.absoluteFill, fading]} pointerEvents="none">
        <LightField effect={verseLightsEffect()} width={width} height={height} seconds={seconds} uniforms={uniforms} />
      </Animated.View>
    </View>
  );
}

const angleOf = (n: number) => {
  const { x, y } = verseSeat(n);
  return Math.atan2(y, x);
};
