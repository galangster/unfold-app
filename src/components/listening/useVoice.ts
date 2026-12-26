import { useCallback, useEffect, useMemo, useState } from 'react';
import { runOnJS, useAnimatedReaction, useFrameCallback, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { Flow, SECOND } from '@/constants/light';
import { useLightSeen } from '@/components/light/useLightSeen';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import type { Way } from '@/lib/listening/choices';
import { lastBegun, type Narration } from '@/lib/listening/model';
import { nextMoment, restingMoment, type Moment, type VoiceFacts } from '@/lib/listening/moment';
import { placeOf, useListening } from '@/lib/listening/player';

/** The page is still coming to rest for this long after the voice has stopped (ms). */
const SETTLES = 7000;
/** The last word is over this long before the light begins to go, and a flame takes longer to go out (seconds). */
const AFTER = 0.15;
const FADES = { page: 0.7, flame: 1.1 } as const;

type Facts = Omit<VoiceFacts, 'told' | 'loudness'> & { from: number; since: number | null; seconds: number };

/**
 * Where the voice is, sixty times a second at most, for everything that is drawn
 * from it. The words stay with the voice even where nothing else may move.
 */
export function useVoice(narration: Narration, way: Way): { moment: SharedValue<Moment>; drawn: SharedValue<Moment>; moves: boolean } {
  const { reducedMotion } = useAccessibleAnimation();
  const moves = useLightSeen() && !reducedMotion;
  const from = useListening((voice) => voice.from);
  const since = useListening((voice) => voice.since);
  const rate = useListening((voice) => voice.rate);
  const playing = useListening((voice) => voice.status === 'playing');
  const over = useMemo(() => (narration.parts.at(-1)?.sentences.at(-1)?.to ?? narration.seconds) + AFTER, [narration]);
  const { loudness, seconds } = narration;
  const facts: Facts = useMemo(
    () => ({ from, since, rate, seconds, speaks: since !== null, over, fades: way === 'flame' ? FADES.flame : FADES.page, moves }),
    [from, moves, over, rate, seconds, since, way],
  );
  const known = useSharedValue(facts);
  const [first] = useState(() => restingMoment(placeOf(useListening.getState()), moves));
  const moment = useSharedValue(first);
  const drawn = useDrawn(moment, first, moves);
  const owed = useSharedValue(0);

  const step = useCallback(({ timeSincePreviousFrame }: { timeSincePreviousFrame: number | null }) => {
    'worklet';
    owed.value += Math.min(timeSincePreviousFrame ?? 0, 100);
    // A screen that is drawn twice as often waits for its second frame.
    if (owed.value < Flow.frame * 0.75) return;
    const passed = owed.value / 1000;
    owed.value = 0;
    const voice = known.value;
    const told = Math.min(voice.seconds, voice.from + (voice.since === null ? 0 : ((Date.now() - voice.since) / 1000) * voice.rate));
    moment.value = nextMoment(moment.value, passed, { ...voice, told, loudness });
  }, [known, loudness, moment, owed]);
  const frames = useFrameCallback(step, false);

  useEffect(() => {
    known.value = facts;
    frames.setActive(true);
    if (playing) return;
    const rest = setTimeout(() => frames.setActive(false), SETTLES);
    return () => clearTimeout(rest);
  }, [facts, frames, known, playing]);
  useEffect(() => () => frames.setActive(false), [frames]);

  return { moment, drawn, moves };
}

/** Where nothing may move, the scenes are drawn again only this far on in the reading (seconds), or once this much of the rest has changed. */
const COARSE = { told: 0.1, rest: 0.04 } as const;

/** The moment as the scenes draw it. Where nothing may move, that is a few times a second and not at all while the voice stands, so a field all but rests. */
function useDrawn(moment: SharedValue<Moment>, first: Moment, moves: boolean): SharedValue<Moment> {
  const drawn = useSharedValue(first);
  useAnimatedReaction(() => moment.value, (now) => {
    const was = drawn.value;
    const same = Math.abs(now.shown - was.shown) < COARSE.told && Math.abs(now.play - was.play) < COARSE.rest && Math.abs(now.end - was.end) < COARSE.rest && now.come === was.come;
    if (moves || !same) drawn.value = now;
  }, [moves]);
  return drawn;
}

/** Which of these has begun last, for what is laid out anew when that changes. The first one stands there from the start. */
export function useBegun(moment: SharedValue<Moment>, begins: readonly number[]): number {
  const [at, setAt] = useState(() => Math.max(0, lastBegun(begins, placeOf(useListening.getState()))));
  useAnimatedReaction(
    () => Math.max(0, lastBegun(begins, moment.value.shown)),
    (now, before) => { if (now !== before) runOnJS(setAt)(now); },
    [begins],
  );
  return at;
}

/** How far the reading has come, told once a second. */
export function useToldSeconds(): number {
  const read = () => placeOf(useListening.getState());
  const [seconds, setSeconds] = useState(read);
  const from = useListening((voice) => voice.from);
  const since = useListening((voice) => voice.since);
  useEffect(() => {
    setSeconds(read());
    if (since === null) return;
    const each = setInterval(() => setSeconds(read()), SECOND);
    return () => clearInterval(each);
  }, [from, since]);
  return seconds;
}
