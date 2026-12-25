import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Gesture } from 'react-native-gesture-handler';
import { cancelAnimation, runOnJS, useAnimatedReaction, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { Hold } from '@/constants/animations';
import { LightMove, Study } from '@/constants/light';
import { Touch } from '@/lib/haptics';

/** A flick this fast goes on to the next step (points a second). */
const FLICK = 400;
/** This near the last step it has arrived (a share of a step). */
const AT_REST = 0.04;

export interface StepsOptions {
  count: number;
  /** Which way the finger moves to go on. */
  way: 'left' | 'right' | 'up' | 'down';
  /** How far it moves for one step (points). */
  reach: number;
  /** Reduce Motion, as the reader page has it from `useAccessibleAnimation`: nothing leans, and a step is taken at once. */
  still: boolean;
  /** The last step has been reached, for the first time or again. */
  onEnd?: () => void;
}

/**
 * One finger that goes through a method a step at a time, by a drag, a flick or
 * a tap. `at` is where it is in between, for everything that is drawn; `step` is
 * the nearest whole one, for the words. Until somebody touches it, it leans
 * toward the next step now and then, to show which way it goes.
 */
export function useSteps({ count, way, reach, still, onEnd }: StepsOptions) {
  const at = useSharedValue(0);
  const from = useSharedValue(0);
  const [step, setStep] = useState(0);
  const [touched, setTouched] = useState(false);
  const [done, setDone] = useState(false);
  const last = count - 1;
  const sideways = way === 'left' || way === 'right';
  const sign = way === 'left' || way === 'up' ? -1 : 1;
  const ended = useRef(onEnd);
  ended.current = onEnd;
  const where = useRef(0);
  /** It has come to its end, which the hand is told once each time through. */
  const landed = useRef(false);

  useEffect(() => {
    if (still || touched) return;
    at.value = withRepeat(withSequence(withDelay(Hold.pause, withTiming(Study.lean, LightMove.travel)), withTiming(0, LightMove.travel)), 3);
  }, [at, still, touched]);
  // Only on the way out: a touch starts its own move at once, and stopping the lean then would stop that instead.
  useEffect(() => () => cancelAnimation(at), [at]);

  const back = useRef(false);
  const reached = useCallback((next: number) => {
    if (where.current === next) return;
    where.current = next;
    setStep(next);
    // Going back to the start passes every step, but it is one move. A last step taken at once is there already.
    if (!back.current && !(still && next === last && !landed.current)) Touch.notch(next / last);
    if (next === 0) back.current = false;
  }, [last, still]);
  const finished = useCallback(() => {
    setDone(true);
    if (!landed.current) Touch.arrives();
    landed.current = true;
    ended.current?.();
  }, []);
  useAnimatedReaction(
    () => Math.min(count - 1, Math.max(0, Math.round(at.value))),
    (now, before) => { if (before !== null && now !== before) runOnJS(reached)(now); },
    [count, reached],
  );
  // The end is where it comes to rest, not halfway there with a finger still on it.
  useAnimatedReaction(
    () => at.value > last - AT_REST,
    (now, before) => { if (now && !before) runOnJS(finished)(); },
    [finished, last],
  );

  const taken = useCallback(() => {
    back.current = false;
    setTouched(true);
  }, []);

  const go = useCallback((to: number) => {
    const next = Math.min(last, Math.max(0, to));
    setTouched(true);
    at.value = still ? next : withTiming(next, LightMove.travel);
  }, [at, last, still]);
  const next = useCallback(() => go(Math.round(at.value) + 1), [at, go]);
  const previous = useCallback(() => go(Math.round(at.value) - 1), [at, go]);
  const again = useCallback(() => {
    setDone(false);
    landed.current = false;
    back.current = where.current !== 0;
    go(0);
  }, [go]);

  const pan = useMemo(() => {
    const drag = Gesture.Pan();
    const near: [number, number] = [-8, 8];
    const off: [number, number] = [-20, 20];
    return (sideways ? drag.activeOffsetX(near).failOffsetY(off) : drag.activeOffsetY(near).failOffsetX(off))
      .onStart(() => {
        cancelAnimation(at);
        from.value = at.value;
        runOnJS(taken)();
      })
      .onUpdate((event) => {
        const to = from.value + (sign * (sideways ? event.translationX : event.translationY)) / reach;
        // One drag is one step, however long, so nothing to read is passed over.
        const start = Math.round(from.value);
        const least = Math.max(0, start - 1);
        const most = Math.min(last, start + 1);
        // Past them it gives, but less and less.
        at.value = to < least ? least - 0.2 * (1 - Math.exp(to - least)) : to > most ? most + 0.2 * (1 - Math.exp(most - to)) : to;
      })
      .onEnd((event, whole) => {
        const speed = sign * (sideways ? event.velocityX : event.velocityY);
        const start = Math.round(from.value);
        const near_ = Math.round(at.value);
        const flicked = whole && Math.abs(speed) > FLICK && near_ === start ? start + Math.sign(speed) : near_;
        const rests = Math.min(last, Math.max(0, flicked));
        at.value = still ? rests : withTiming(rests, LightMove.gather);
      });
  }, [at, from, last, reach, sideways, sign, still, taken]);
  const tap = useMemo(() => Gesture.Tap().maxDuration(400).onEnd((_event, whole) => { if (whole) runOnJS(next)(); }), [next]);
  const gesture = useMemo(() => Gesture.Race(pan, tap), [pan, tap]);

  return { at, step, touched, done, setDone, go, next, previous, again, gesture, count };
}
export type Steps = ReturnType<typeof useSteps>;
