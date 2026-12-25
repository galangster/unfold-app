import { useCallback, useEffect, useRef } from 'react';
import { runOnJS, useDerivedValue, useFrameCallback, useSharedValue } from 'react-native-reanimated';
import { Ease } from '@/constants/animations';
import { Flow, LightMove } from '@/constants/light';
import { BREATH_HALF_MS, BREATH_STILL, type BreathCue } from '@/lib/meaningful-motion';

/** The words are gone this close to either end of a breath, so they change where nobody sees it. */
const TURNS = 0.03;
const calm = Ease.loop;
/** How long the ring takes to light, and to come to rest (ms). */
const LIGHTS = LightMove.pass.duration;

/** Where someone is after this many half breaths, from the first one in: how full they are, 0 to 1, and which way it goes. */
export const breathAt = (halves: number): { full: number; cue: BreathCue } => {
  'worklet';
  const into = halves % 2;
  return { full: calm(into < 1 ? into : 2 - into), cue: into < 1 ? 'in' : 'out' };
};

/** How far into a breath in the ring is as open as this. */
export const breathInAt = (open: number) => {
  'worklet';
  let from = 0;
  let to = 1;
  for (let i = 0; i < 16; i++) {
    const middle = (from + to) / 2;
    if (calm(middle) < open) from = middle;
    else to = middle;
  }
  return from;
};

/** How much of the words there is this far through a breath. The first ones come in with the tap instead. */
export const wordsAt = (halves: number) => {
  'worklet';
  if (halves < 0.5) return 1;
  const { full } = breathAt(halves);
  return Math.min(1, Math.min(full, 1 - full) / TURNS);
};

/** One moment of it. */
export interface Breath {
  /** Half breaths since the first one in. */
  halves: number;
  /** Null while nobody breathes with it. */
  cue: BreathCue | null;
  /** How open the ring is, 0 to 1. */
  open: number;
  /** How far it is into being lit, 0 to 1. */
  lit: number;
  /** The strands' own clock (ms). */
  wound: number;
}

export const atRest = (still: boolean): Breath => ({ halves: 0, cue: null, open: still ? BREATH_STILL : 0, lit: 0, wound: Flow.still });

/**
 * This many milliseconds on. Let go, the ring closes from wherever it was and
 * never opens on the way. Taken up again before it has closed, it goes on into a
 * breath in. The strands wind faster and slower with the light.
 */
export const stepBreath = (was: Breath, passed: number, active: boolean, still: boolean): Breath => {
  'worklet';
  const lit = Math.max(0, Math.min(1, was.lit + (active ? passed : -passed) / LIGHTS));
  if (still) return { halves: 0, cue: null, open: BREATH_STILL, lit, wound: was.wound };
  const wound = was.wound + passed * calm(lit);
  if (!active) {
    const before = calm(was.lit);
    return { halves: was.halves, cue: null, open: before > 0 ? (was.open * calm(lit)) / before : 0, lit, wound };
  }
  const halves = (was.cue ? was.halves : breathInAt(was.open)) + passed / BREATH_HALF_MS;
  const { full, cue } = breathAt(halves);
  return { halves, cue, open: full, lit, wound };
};

/**
 * A slow breath to follow, for `BreathRing`. Everything in it is worked out
 * together, sixty times a second, so nothing can part and nothing is drawn more
 * often. Under Reduce Motion the ring stands still and is only lit.
 */
export function useBreath(active: boolean, still: boolean, onTurn: (cue: BreathCue) => void) {
  const now = useSharedValue<Breath>(atRest(still));
  const wants = useSharedValue({ active, still, ask: 0 });
  const owed = useSharedValue(0);
  const asked = useRef(0);
  const stop = useRef(() => {});
  // A turn can still be on its way when someone rests or leaves. Nobody is told of that one.
  const follows = useRef(active);
  const turn = useCallback((cue: BreathCue) => { if (follows.current) onTurn(cue); }, [onTurn]);
  // It can be tapped again while the word that it has come to rest is on its way.
  const rest = useCallback((ask: number) => { if (asked.current === ask) stop.current(); }, []);

  const step = useCallback(({ timeSincePreviousFrame }: { timeSincePreviousFrame: number | null }) => {
    'worklet';
    owed.value += Math.min(timeSincePreviousFrame ?? 0, 50);
    // A screen that is drawn twice as often waits for its second frame.
    if (owed.value < Flow.frame * 0.75) return;
    const was = now.value;
    const { active: goes, still: stands, ask } = wants.value;
    const next = stepBreath(was, owed.value, goes, stands);
    owed.value = 0;
    now.value = next;
    if (next.cue && next.cue !== was.cue) runOnJS(turn)(next.cue);
    if (next.lit === (goes ? 1 : 0) && (stands || !goes)) runOnJS(rest)(ask);
  }, [now, owed, rest, turn, wants]);
  const flow = useFrameCallback(step, false);
  useEffect(() => {
    stop.current = () => flow.setActive(false);
    return () => flow.setActive(false);
  }, [flow]);
  useEffect(() => {
    follows.current = active;
    return () => { follows.current = false; };
  }, [active]);
  useEffect(() => {
    asked.current += 1;
    wants.value = { active, still, ask: asked.current };
    flow.setActive(true);
  }, [active, flow, still, wants]);

  const breath = useDerivedValue(() => now.value.open);
  const on = useDerivedValue(() => calm(now.value.lit));
  const seconds = useDerivedValue(() => (now.value.wound / 1000) * Flow.pace);
  const words = useDerivedValue(() => wordsAt(now.value.halves));
  return { breath, on, seconds, words };
}
