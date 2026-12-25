import { useCallback, useEffect, useMemo } from 'react';
import { Gesture } from 'react-native-gesture-handler';
import { runOnJS, runOnUI, useFrameCallback, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { Flow } from '@/constants/light';
import type { Welcome } from '@/lib/welcome-back';
import { beginWelcomeScene, dragWelcome, liftWelcome, pressWelcome, skipWelcome, stepWelcome, type WelcomeAnswer, type WelcomePlace, type WelcomeState } from './welcome-touch';

/** Small enough that everything in it moves evenly (seconds). */
const STEP = 1 / 120;
/** After a pause it goes on from where it was instead of catching up (seconds). */
const LONGEST = 0.05;

/**
 * One welcome, running. Its state lives on the UI thread and is stepped there,
 * so the light stays under the finger whatever the rest of the app is doing. It
 * is changed in place, and `modify` tells whatever draws it.
 */
export function useWelcomeScene({ welcome, gone, place, still, active, flows, onAnswers }: {
  welcome: Welcome;
  gone: number;
  place: SharedValue<WelcomePlace>;
  still: boolean;
  /** The app is in front. */
  active: boolean;
  /** Its lines may flow by themselves. */
  flows: boolean;
  onAnswers: (answers: WelcomeAnswer[]) => void;
}) {
  // Later changes to the setting don't start it again.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const begun = useMemo(() => beginWelcomeScene(welcome, gone, still), []);
  const state = useSharedValue<WelcomeState>(begun);
  const flow = useSharedValue(Flow.still / 1000);
  const left = useSharedValue(0);

  const clock = useFrameCallback((info) => {
    'worklet';
    left.value = Math.min(LONGEST, left.value + (info.timeSincePreviousFrame ?? 0) / 1000);
    // Sixty times a second, on screens that ask for more too.
    if (left.value < (Flow.frame / 1000) * 0.75) return;
    if (state.value.phase === 'over') return;
    if (flows) flow.value += left.value;
    state.modify((s) => {
      'worklet';
      while (left.value >= STEP) {
        stepWelcome(s, place.value, STEP);
        left.value -= STEP;
      }
      if (s.answers.length) {
        runOnJS(onAnswers)(s.answers);
        s.answers = [];
      }
      return s;
    });
  }, false);

  useEffect(() => {
    clock.setActive(active);
    return () => clock.setActive(false);
  }, [active, clock]);

  const gesture = useMemo(() => Gesture.Pan()
    .minDistance(0)
    .maxPointers(1)
    .shouldCancelWhenOutside(false)
    .onBegin((event) => pressWelcome(state.value, place.value, event.x, event.y))
    .onUpdate((event) => dragWelcome(state.value, place.value, event.x, event.y))
    .onFinalize(() => liftWelcome(state.value)), [place, state]);

  const skip = useCallback(() => {
    runOnUI(() => {
      'worklet';
      skipWelcome(state.value);
    })();
  }, [state]);

  return { state, flow, gesture, skip };
}
