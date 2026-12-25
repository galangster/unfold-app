import { useCallback, useEffect, useMemo } from 'react';
import { Gesture } from 'react-native-gesture-handler';
import { runOnJS, runOnUI, useFrameCallback, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { Flow } from '@/constants/light';
import type { Reveal } from '@/lib/reveal-variant';
import {
  beginReveal,
  isResting,
  liftReveal,
  moveReveal,
  openReveal,
  pressReveal,
  stepReveal,
  type RevealAnswer,
  type RevealPlace,
  type RevealState,
} from './reveal-touch';

/** Small enough that every spring in it is steady (seconds). */
const STEP = 1 / 240;
/** After a pause it goes on from where it was instead of catching up (seconds). */
const LONGEST = 0.05;

/**
 * One way of opening the day, running. Its state lives on the UI thread and is
 * stepped there, so the light stays under the finger whatever the rest of the
 * app is doing. It is changed in place, so `state.modify()` is what tells the
 * drawing that there is something new in it.
 */
export function useReveal({ name, place, still, active, flowing, enabled, ready, onAnswers }: {
  name: Reveal;
  place: SharedValue<RevealPlace>;
  still: boolean;
  /** Its screen is in front. */
  active: boolean;
  /** Its lines may flow by themselves. */
  flowing: boolean;
  /** It can be touched. */
  enabled: boolean;
  /** The reading can be shown. */
  ready: SharedValue<boolean>;
  onAnswers: (answers: RevealAnswer[]) => void;
}) {
  // The place it starts with is all it needs to begin.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const begun = useMemo(() => beginReveal(name, place.value, still), []);
  const state = useSharedValue<RevealState>(begun);
  const flow = useSharedValue(still ? Flow.still / 1000 : 0);
  const left = useSharedValue(0);

  const clock = useFrameCallback((info) => {
    'worklet';
    left.value = Math.min(LONGEST, left.value + (info.timeSincePreviousFrame ?? 0) / 1000);
    // Sixty times a second, on screens that ask for more too.
    if (left.value < (Flow.frame / 1000) * 0.75) return;
    const s = state.value;
    if (s.phase === 'read' && !s.answers.length) return;
    const flows = flowing && s.t * 1000 < Flow.lasts;
    if (flows) flow.value += left.value;
    while (left.value >= STEP) {
      stepReveal(s, place.value, STEP, ready.value, flows);
      left.value -= STEP;
    }
    if (s.answers.length) {
      runOnJS(onAnswers)(s.answers);
      s.answers = [];
    }
    if (flows || !isResting(s)) state.modify();
  }, false);

  useEffect(() => {
    clock.setActive(active);
    return () => clock.setActive(false);
  }, [active, clock]);

  const gesture = useMemo(() => Gesture.Manual()
    .enabled(enabled)
    .onTouchesDown((event, manager) => {
      manager.activate();
      event.changedTouches.forEach((touch) => pressReveal(state.value, place.value, touch.id, touch.x, touch.y));
    })
    .onTouchesMove((event) => {
      event.changedTouches.forEach((touch) => moveReveal(state.value, place.value, touch.id, touch.x, touch.y));
    })
    .onTouchesUp((event, manager) => {
      event.changedTouches.forEach((touch) => liftReveal(state.value, touch.id, false));
      if (event.numberOfTouches === 0) manager.end();
    })
    .onTouchesCancelled((event, manager) => {
      event.changedTouches.forEach((touch) => liftReveal(state.value, touch.id, true));
      if (event.numberOfTouches === 0) manager.end();
    }), [enabled, place, state]);

  /** Opens it without a gesture. */
  const open = useCallback(() => {
    runOnUI(() => {
      'worklet';
      openReveal(state.value);
    })();
  }, [state]);

  return { state, flow, gesture, open };
}
