import { memo, useEffect, useMemo, useRef } from 'react';
import { View } from 'react-native';
import { useDerivedValue, useSharedValue, withDelay, withTiming, type SharedValue } from 'react-native-reanimated';
import { Duration, Move } from '@/constants/animations';
import { Flow, LightMove } from '@/constants/light';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { PIECE, PIECE_LIGHTS, THREAD_BREADTH, lightsNear, type ThreadPlan } from '@/lib/chat-thread';
import { LightField } from './LightField';
import { chatThreadEffect } from './chat-thread-shader';

/** Where there is no light: far above the page. */
const NOWHERE = -10000;

/** What a finger tells the thread: how far down it presses, and how much. */
export interface ThreadTouch { y: SharedValue<number>; held: SharedValue<number> }

const Piece = memo(function Piece({ index, plan, here, touch, told, there, seconds }: {
  index: number;
  plan: ThreadPlan;
  here: number;
  touch: ThreadTouch;
  told: SharedValue<number>;
  there: SharedValue<number>;
  seconds: SharedValue<number>;
}) {
  const top = index * PIECE;
  const height = Math.min(PIECE, plan.height - top);
  const fixed = useMemo(() => {
    const lights = lightsNear(plan, top);
    return {
      u_top: top,
      u_sun: plan.sun ?? NOWHERE,
      u_from: plan.sun ?? plan.lights[0]?.y ?? NOWHERE,
      u_last: plan.lights[plan.lights.length - 1]?.y ?? NOWHERE,
      u_here: here,
      u_light_y: Array.from({ length: PIECE_LIGHTS }, (_, light) => lights[light] ?? NOWHERE),
    };
  }, [here, plan, top]);
  const uniforms = useDerivedValue(() => ({
    ...fixed,
    u_told: told.value,
    u_there: there.value,
    u_press: [touch.y.value, touch.held.value],
  }));
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, top, width: THREAD_BREADTH, height }}>
      <LightField effect={chatThreadEffect()} width={THREAD_BREADTH} height={height} seconds={seconds} uniforms={uniforms} />
    </View>
  );
});

/**
 * The thread through the list of chats. Light comes down it once, and then it
 * holds still, since people read this list. It lies in the scrolled page, in
 * pieces, so it can't lag behind the titles, and only the pieces from `near[0]`
 * to `near[1]` are drawn.
 */
export function ChatThread({ plan, currentId, near, glides, touch }: {
  plan: ThreadPlan;
  /** The chat that is open. */
  currentId: string | null;
  near: readonly [number, number];
  /** Goes up each time the rows glide to new places. */
  glides: number;
  touch: ThreadTouch;
}) {
  const { reducedMotion } = useAccessibleAnimation();
  const seconds = useSharedValue(Flow.still / 1000);
  const told = useSharedValue(reducedMotion ? 1 : 0);
  useEffect(() => {
    told.value = reducedMotion ? 1 : withTiming(1, LightMove.pass);
  }, [reducedMotion, told]);
  // Rows glide, but a light would be in its new place at once, so it is out until they rest.
  const there = useSharedValue(1);
  const glided = useRef(glides);
  useEffect(() => {
    if (glided.current === glides) return;
    glided.current = glides;
    there.value = 0;
    there.value = withDelay(Duration.normal, withTiming(1, Move.settle));
  }, [glides, there]);
  const here = plan.lights.find((light) => light.id === currentId)?.y ?? NOWHERE;
  const pieces = Math.ceil(plan.height / PIECE);
  return (
    <>
      {Array.from({ length: pieces }, (_, index) => (index >= near[0] && index <= near[1] ? (
        <Piece key={index} index={index} plan={plan} here={here} touch={touch} told={told} there={there} seconds={seconds} />
      ) : null))}
    </>
  );
}
