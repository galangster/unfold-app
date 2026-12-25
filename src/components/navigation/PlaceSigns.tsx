import { useEffect, useMemo, useRef } from 'react';
import { useDerivedValue, useSharedValue, withTiming } from 'react-native-reanimated';
import { View } from 'react-native';
import { LightField } from '@/components/light/LightField';
import { railEffect } from '@/components/light/rail-shader';
import { LampMove, LightMove } from '@/constants/light';
import { ProfileAvatar } from '@/components/ProfileAvatar';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { FACE } from '@/lib/lamp';
import { VISIBLE_TAB_GROUPS } from '@/lib/visible-tabs';

const PLACES = VISIBLE_TAB_GROUPS.map((_, index) => index);
const YOU = VISIBLE_TAB_GROUPS.indexOf('(you)');
/** By now a sign has done its one small thing, and holds still (seconds). */
const DONE = LampMove.sign.duration / 1000;
const only = (lit: number): number[] => PLACES.map((place) => (place === lit ? 1 : 0));

/**
 * The signs of the places, one to a row, in the lamp's own strands. When the
 * light comes to one it does its small thing once, and after that nothing is
 * drawn again until the light moves on.
 */
export function PlaceSigns({ lit, width, height, row, x, y, scale = 1, folded = false }: {
  /** The place the light is at, or -1. */
  lit: number;
  width: number;
  height: number;
  /** From one sign to the next. */
  row: number;
  /** The middle of the first sign. */
  x: number;
  y: number;
  scale?: number;
  /** The small light the places fold into, alone. */
  folded?: boolean;
}) {
  const { reducedMotion } = useAccessibleAnimation();
  const from = useSharedValue(only(lit));
  const to = useSharedValue(only(lit));
  const pass = useSharedValue(1);
  // How long the light has been at the place it is at, and how long it was at each before.
  const told = useSharedValue(DONE);
  const was = useSharedValue(PLACES.map(() => DONE));
  const last = useRef(lit);
  useEffect(() => {
    if (last.current === lit) return;
    const left = last.current;
    last.current = lit;
    const now = from.value.map((share, place) => share + (to.value[place] - share) * pass.value);
    was.value = was.value.map((seconds, place) => (place === left ? told.value : seconds));
    from.value = now;
    to.value = only(lit);
    pass.value = 0;
    pass.value = withTiming(1, LightMove.gather);
    // The small light has nothing of its own to do, and under Reduce Motion nothing has.
    if (folded || reducedMotion) return;
    told.value = 0;
    told.value = withTiming(DONE, LampMove.sign);
  }, [folded, from, lit, pass, reducedMotion, to, told, was]);

  const still = useSharedValue(0);
  const fixed = useMemo(() => ({ u_first: [x, y], u_row: row, u_scale: scale, u_folded: folded ? 1 : 0 }), [folded, row, scale, x, y]);
  const uniforms = useDerivedValue(() => ({
    ...fixed,
    u_near: from.value.map((share, place) => share + (to.value[place] - share) * pass.value),
    u_since: was.value.map((seconds, place) => (reducedMotion ? -1 : to.value[place] === 1 ? told.value : seconds)),
  }));
  const face = Math.round(FACE * scale);
  return (
    <>
      <LightField effect={railEffect()} width={width} height={height} seconds={still} uniforms={uniforms} />
      {folded ? null : (
        <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ position: 'absolute', left: x - face / 2, top: y + row * YOU - face / 2 }}>
          <ProfileAvatar size={face} />
        </View>
      )}
    </>
  );
}
