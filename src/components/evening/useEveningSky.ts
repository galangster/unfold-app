import { useCallback, useEffect, useMemo, useRef } from 'react';
import { Gesture } from 'react-native-gesture-handler';
import { runOnJS, runOnUI, useDerivedValue, useFrameCallback, useSharedValue } from 'react-native-reanimated';
import { channels } from '@/components/light/LightField';
import { useLightSeen } from '@/components/light/useLightSeen';
import { Flow, Moonlit, Sunlit } from '@/constants/light';
import { useLowPowerMode } from '@/hooks/useLowPowerMode';
import {
  beginEvening,
  brightness,
  eveningRests,
  glideAt,
  liftEvening,
  moveEvening,
  pressEvening,
  sendLight,
  showLights,
  sleepSky,
  stepEvening,
  turnSky,
  type EveningAnswer,
  type EveningPage,
  type EveningState,
} from '@/lib/evening-sky';

/** After a pause it goes on from where it was instead of catching up (seconds). */
const LONGEST = 0.05;

/**
 * The evening's sky, running. Its state lives on the UI thread and is stepped
 * there, so a light stays under the finger whatever the rest of the app is
 * doing. `onAnswers` hears what the finger did.
 */
export function useEveningSky({ page, still, enabled, onAnswers }: {
  page: EveningPage;
  still: boolean;
  /** The lights can be lifted. */
  enabled: boolean;
  onAnswers: (answers: EveningAnswer[]) => void;
}) {
  // While the phone saves power a light still climbs. Only what never ends holds still.
  const seen = useLightSeen(true);
  const saving = useLowPowerMode() === true;
  const begun = useRef<EveningState | null>(null);
  begun.current ??= beginEvening(page, still);
  const state = useSharedValue<EveningState>(begun.current);
  const place = useSharedValue(page);
  const owed = useSharedValue(0);
  /** The page is another one since it was last drawn. */
  const replaced = useSharedValue(false);

  const heard = useRef(onAnswers);
  heard.current = onAnswers;
  const tell = useCallback((answers: EveningAnswer[]) => heard.current(answers), []);

  useEffect(() => {
    runOnUI(() => {
      'worklet';
      place.value = page;
      replaced.value = true;
      state.modify((s) => {
        'worklet';
        s.still = still;
        return s;
      });
    })();
  }, [page, place, state, still, replaced]);

  const stop = useRef(() => {});
  const end = useCallback(() => stop.current(), []);
  const clock = useFrameCallback(({ timeSincePreviousFrame }) => {
    'worklet';
    const s = state.value;
    owed.value = Math.min(LONGEST, owed.value + (timeSincePreviousFrame ?? 0) / 1000);
    // Sixty times a second, on screens that ask for more too.
    if (owed.value < (Flow.frame / 1000) * 0.75) return;
    const passed = owed.value;
    owed.value = 0;
    if (s.answers.length) {
      runOnJS(tell)(s.answers);
      s.answers = [];
    }
    const rested = eveningRests(s, place.value);
    stepEvening(s, place.value, passed, !saving && s.idle * 1000 < Flow.lasts);
    // The state is changed in place, so its readers have to be told.
    if (!rested || replaced.value) state.modify();
    replaced.value = false;
    // The black page needs no clock.
    if (rested && s.sleep.to === 1) runOnJS(end)();
  }, false);
  useEffect(() => {
    stop.current = () => clock.setActive(false);
    clock.setActive(seen);
    return () => clock.setActive(false);
  }, [clock, seen]);

  const gesture = useMemo(() => Gesture.Manual()
    .enabled(enabled)
    .onTouchesDown((event, manager) => {
      const touch = event.changedTouches[0];
      if (!touch) return;
      if (pressEvening(state.value, touch.id, touch.x, touch.y)) manager.activate();
      // A finger beside the lights is free to swipe back.
      else if (state.value.finger === null) manager.fail();
    })
    .onTouchesMove((event) => {
      event.changedTouches.forEach((touch) => moveEvening(state.value, touch.id, touch.x, touch.y));
    })
    .onTouchesUp((event, manager) => {
      event.changedTouches.forEach((touch) => liftEvening(state.value, place.value, touch.id, false));
      if (event.numberOfTouches === 0) manager.end();
    })
    .onTouchesCancelled((event, manager) => {
      event.changedTouches.forEach((touch) => liftEvening(state.value, place.value, touch.id, true));
      if (event.numberOfTouches === 0) manager.end();
    }), [enabled, place, state]);

  const asks = useMemo(() => ({
    /** The five lights come up. */
    show: () => runOnUI(() => {
      'worklet';
      showLights(state.value);
    })(),
    /** One goes up without a finger. */
    send: (index: number) => runOnUI(() => {
      'worklet';
      sendLight(state.value, index);
    })(),
    /** Every star draws its way. */
    turn: () => runOnUI(() => {
      'worklet';
      turnSky(state.value);
    })(),
    /** The page goes to black. */
    sleep: () => runOnUI(() => {
      'worklet';
      sleepSky(state.value);
    })(),
    /** The scene steps back behind words, this much. */
    hush: (much: number) => runOnUI(() => {
      'worklet';
      state.value.quiet = much;
      state.value.idle = 0;
    })(),
  }), [state]);

  const seconds = useDerivedValue(() => state.value.flow);
  const fixed = useMemo(() => ({
    u_cool: channels(Moonlit.sky),
    u_coolLine: channels(Moonlit.line),
    u_warm: channels(Sunlit.warm),
    u_pole: [page.pole.x, page.pole.y],
    u_scale: page.scale,
    u_land: page.land,
    u_middle: page.pole.x,
    u_wide: page.aside ? page.width / 2 : page.width,
    u_words: [page.words.x + page.words.width / 2, page.words.y + page.words.height / 2, page.words.width * 0.42, page.words.height * 0.42],
  }), [page]);
  const uniforms = useDerivedValue(() => {
    const s = state.value;
    const lights: number[] = [];
    const ways: number[] = [];
    for (let index = 0; index < s.lights.length; index++) {
      const light = s.lights[index];
      const from = place.value.rests[index];
      lights.push(light.x, light.y, brightness(s, index), light.up);
      ways.push(from.x, from.y, light.is === 'gone' ? light.up : 0, light.thread);
    }
    const slept = glideAt(s.sleep, s.t);
    return {
      ...fixed,
      u_told: glideAt(s.told, s.t) * (1 - 0.985 * slept),
      u_sleep: slept,
      u_late: glideAt(s.late, s.t),
      u_dark: glideAt(s.dark, s.t),
      u_turn: s.turned,
      u_trail: 0.03 + 0.1 * glideAt(s.late, s.t) + glideAt(s.trail, s.t),
      u_hushed: s.quieted,
      u_lights: lights,
      u_ways: ways,
    };
  });

  return { state, gesture, seconds, uniforms, asks };
}
export type EveningSky = ReturnType<typeof useEveningSky>;
