import { useCallback, useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { runOnJS, runOnUI, useDerivedValue, useFrameCallback, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { Ease } from '@/constants/animations';
import { Flow, LightMove } from '@/constants/light';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { between, FIGURES, figureEffect, type LightFigureName } from './figure-lines';
import { LightField } from './LightField';
import { useLightSeen } from './useLightSeen';

export type { LightFigureName };

const calm = Ease.loop;
/** How long one figure takes to turn into the next. */
const TURNS = LightMove.turn.duration;
/** How long the light takes to come into the first one. */
const COMES = LightMove.rise.duration;

/** One moment of it. */
export interface Standing {
  /** The strands' own clock (ms). */
  wound: number;
  /** How far it is from the figure before to this one, 0 to 1. */
  turned: number;
  /** How far the light has come into it, 0 to 1. */
  lit: number;
}

/** This many milliseconds on. Where it is to hold still, only what has begun goes on to its end. */
export const stepFigure = (was: Standing, passed: number, moves: boolean): Standing => {
  'worklet';
  return {
    wound: was.wound + (moves || was.turned < 1 ? passed : 0),
    turned: Math.min(1, was.turned + passed / TURNS),
    lit: Math.min(1, was.lit + passed / COMES),
  };
};

/**
 * One woven ring of light that stands as a picture. When `name` changes, the
 * same strands part and close again as the next one. `within` is how bright the
 * light in its middle is, 0 to 1. The strands are drawn for a `size` of 200. While
 * its screen is not in front, and in Low Power Mode, it ends the turn it is in and
 * holds still. Under Reduce Motion it is simply there.
 */
export function LightFigure({ name, size, within }: { name: LightFigureName; size: number; within: SharedValue<number> }) {
  const { reducedMotion } = useAccessibleAnimation();
  const moves = useLightSeen() && !reducedMotion;
  const shown = useRef(name);
  const pair = useSharedValue({ from: FIGURES[name], to: FIGURES[name] });
  const now = useSharedValue<Standing>({ wound: Flow.still, turned: 1, lit: moves ? 0 : 1 });
  const owed = useSharedValue(0);
  const wants = useSharedValue({ moves, ask: 0 });
  const asked = useRef(0);
  const stop = useRef(() => {});
  // It can be asked to move again while the word that it has come to rest is on its way.
  const rest = useCallback((ask: number) => { if (asked.current === ask) stop.current(); }, []);

  const step = useCallback(({ timeSincePreviousFrame }: { timeSincePreviousFrame: number | null }) => {
    'worklet';
    owed.value += Math.min(timeSincePreviousFrame ?? 0, 50);
    // A screen that is drawn twice as often waits for its second frame.
    if (owed.value < Flow.frame * 0.75) return;
    const { moves: goes, ask } = wants.value;
    const next = stepFigure(now.value, owed.value, goes);
    owed.value = 0;
    now.value = next;
    if (!goes && next.turned === 1 && next.lit === 1) runOnJS(rest)(ask);
  }, [now, owed, rest, wants]);
  const flow = useFrameCallback(step, false);

  useEffect(() => {
    stop.current = () => flow.setActive(false);
    return () => flow.setActive(false);
  }, [flow]);
  useEffect(() => {
    asked.current += 1;
    wants.value = { moves, ask: asked.current };
    flow.setActive(!reducedMotion);
    // Whatever was on its way is there.
    if (reducedMotion) runOnUI(() => { 'worklet'; now.value = { wound: now.value.wound, turned: 1, lit: 1 }; })();
  }, [flow, moves, now, reducedMotion, wants]);

  useEffect(() => {
    if (shown.current === name) return;
    const next = { from: FIGURES[shown.current], to: FIGURES[name] };
    shown.current = name;
    // Both at once, and where the clock is read: a frame between them would show the wrong picture.
    runOnUI(() => {
      'worklet';
      pair.value = next;
      now.value = { ...now.value, turned: moves ? 0 : 1 };
    })();
  }, [moves, name, now, pair]);

  const seconds = useDerivedValue(() => (now.value.wound / 1000) * Flow.pace);
  // Worked out only while it turns.
  const turned = useDerivedValue(() => now.value.turned);
  const figure = useDerivedValue(() => between(pair.value.from, pair.value.to, calm(turned.value)));
  const uniforms = useDerivedValue(() => {
    const { waves, middle, fold, holds, burns, parted } = figure.value;
    return {
      u_w0: waves.slice(0, 4),
      u_w1: waves.slice(4, 8),
      u_w2: waves.slice(8, 12),
      u_w3: waves.slice(12, 16),
      u_w4: waves.slice(16, 20),
      u_w5: waves.slice(20, 24),
      u_middle: middle,
      u_parted: parted,
      u_fold: fold,
      u_holds: holds * within.value,
      u_burns: burns,
      u_on: calm(now.value.lit),
    };
  });

  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.figure, { width: size, height: size }]}>
      <LightField effect={figureEffect()} width={size} height={size} seconds={seconds} uniforms={uniforms} />
    </View>
  );
}

const styles = StyleSheet.create({
  figure: { position: 'absolute' },
});
