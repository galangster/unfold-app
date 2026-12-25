import { useCallback, useMemo, useRef } from 'react';
import { ReduceMotion, useSharedValue, withTiming, type WithTimingConfig } from 'react-native-reanimated';
import type { WallLight } from '@/components/light/PrayerWallLight';
import { Lamps } from '@/constants/light';

/** Fading and a growing flame stay for someone who wants less motion. Left alone, Reanimated would leave them out too. */
const always = (how: WithTimingConfig): WithTimingConfig => ({ ...how, reduceMotion: ReduceMotion.Never });
/** Stands before no lamp. */
const NONE = -1;

/** The numbers the wall is drawn from, and every way they move. With Reduce Motion nothing travels: the page fades over to the next lamp, and the rest is there at once. */
export function useWallLight({ still, near: opensAt, answered: opensAnswered }: { still: boolean; /** The lamp the page opens before, if any. */ near: number | null; answered: boolean }) {
  const lamps = useSharedValue<number[]>([]);
  const scroll = useSharedValue(0);
  const told = useSharedValue(0);
  const current = useSharedValue(opensAt ?? NONE);
  // Known here at once. A shared value still reads as the old one until the drawing has heard of it.
  const stands = useRef(opensAt ?? NONE);
  const near = useSharedValue(opensAt === null ? 0 : 1);
  const before = useSharedValue(opensAt ?? NONE);
  const turned = useSharedValue(1);
  const raised = useSharedValue(0);
  const kindled = useSharedValue(1);
  const answered = useSharedValue(opensAnswered ? 1 : 0);
  const hold = useSharedValue(0);
  const shown = useSharedValue(1);
  const light: WallLight = useMemo(
    () => ({ lamps, scroll, told, current, near, before, turned, raised, kindled, answered, hold, shown }),
    [lamps, scroll, told, current, near, before, turned, raised, kindled, answered, hold, shown],
  );

  const over = useCallback(() => {
    shown.value = 0;
    shown.value = withTiming(1, always(Lamps.letsGo));
  }, [shown]);

  const wake = useCallback(() => { told.value = still ? 1 : withTiming(1, Lamps.wakes); }, [still, told]);
  /** Stands before a lamp, from the wall. `unlit` is the empty niche, `low` leaves room for the keyboard. */
  const goTo = useCallback((index: number, { isAnswered = false, unlit = false, low = false } = {}) => {
    stands.current = index;
    current.value = index;
    before.value = index;
    turned.value = 1;
    answered.value = isAnswered ? 1 : 0;
    kindled.value = unlit ? 0 : 1;
    hold.value = 0;
    raised.value = low ? 1 : 0;
    if (still) {
      near.value = 1;
      over();
      return;
    }
    near.value = withTiming(1, Lamps.nears);
  }, [answered, before, current, hold, kindled, near, over, raised, still, turned]);
  /** Along the wall to another one that waits. */
  const turnTo = useCallback((index: number) => {
    before.value = stands.current;
    stands.current = index;
    current.value = index;
    answered.value = 0;
    kindled.value = 1;
    hold.value = 0;
    if (still) {
      turned.value = 1;
      over();
      return;
    }
    turned.value = 0;
    turned.value = withTiming(1, Lamps.turns);
  }, [answered, before, current, hold, kindled, over, still, turned]);
  const goBack = useCallback(() => {
    hold.value = withTiming(0, always(Lamps.letsGo));
    if (still) {
      near.value = 0;
      raised.value = 0;
      over();
      return;
    }
    near.value = withTiming(0, Lamps.nears);
    raised.value = withTiming(0, Lamps.nears);
  }, [hold, near, over, raised, still]);
  /** The lamp keeps its place on the page while others come or go before it on the wall. */
  const follow = useCallback((index: number) => {
    if (stands.current === index) return;
    stands.current = index;
    current.value = index;
    before.value = index;
    turned.value = 1;
  }, [before, current, turned]);

  const move = useCallback((value: typeof near, to: number, how: WithTimingConfig) => { value.value = still ? to : withTiming(to, how); }, [still]);
  const raise = useCallback((up: boolean) => move(raised, up ? 1 : 0, Lamps.raises), [move, raised]);
  const kindle = useCallback(() => move(kindled, 1, Lamps.kindles), [kindled, move]);
  const answer = useCallback((yes: boolean) => move(answered, yes ? 1 : 0, yes ? Lamps.answers : Lamps.unanswers), [answered, move]);
  const pray = useCallback((on: boolean) => {
    // The flame may grow for someone who wants less motion: it is what shows that the hold is felt.
    hold.value = on ? withTiming(1, always(Lamps.holds)) : withTiming(0, always(Lamps.letsGo));
  }, [hold]);

  return useMemo(
    () => ({ light, wake, goTo, turnTo, goBack, follow, raise, kindle, answer, pray }),
    [light, wake, goTo, turnTo, goBack, follow, raise, kindle, answer, pray],
  );
}
