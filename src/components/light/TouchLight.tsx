import { useRef, useState } from 'react';
import { StyleSheet, View, type GestureResponderEvent } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { Fixed } from '@/constants/colors';
import { LightMove, Sheen } from '@/constants/light';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { LightPool } from './LightPool';
import { useLight } from './useLight';

const POOL = 260;

export interface TouchLightState {
  /** Inside the control; below 0 before its first touch. */
  x: SharedValue<number>;
  y: SharedValue<number>;
  /** 0 before a touch, 1 once the light has spread. */
  spread: SharedValue<number>;
  shown: SharedValue<number>;
  /** The ring that goes out when the finger lifts: 0 as it does, 1 once it is gone. */
  gone: SharedValue<number>;
  /** Touched before. Until then there is no light to draw. */
  woken: boolean;
}

/**
 * Light that gathers where the finger lands and lets go when it lifts. Spread
 * `touch` on the pressable, and put `TouchLight` inside it, over its fill. Give
 * everything else inside `pointerEvents="none"`: a touch is placed within the
 * view it lands on.
 */
export function useTouchLight() {
  const { reducedMotion } = useAccessibleAnimation();
  const x = useSharedValue(-1);
  const y = useSharedValue(-1);
  const spread = useSharedValue(0);
  const shown = useSharedValue(0);
  const gone = useSharedValue(1);
  const [woken, setWoken] = useState(false);
  const lit = useRef(false);

  return {
    /** False under Reduce Motion, where a press needs another answer. */
    answers: !reducedMotion,
    state: { x, y, spread, shown, gone, woken } satisfies TouchLightState,
    touch: {
      onPressIn: (event: GestureResponderEvent) => {
        // A keyboard or VoiceOver press has no place.
        const at = event?.nativeEvent;
        if (reducedMotion || typeof at?.locationX !== 'number' || typeof at.locationY !== 'number') return;
        setWoken(true);
        lit.current = true;
        x.value = at.locationX;
        y.value = at.locationY;
        spread.value = 0;
        spread.value = withTiming(1, LightMove.gather);
        shown.value = 1;
      },
      onPressOut: () => {
        if (lit.current) {
          lit.current = false;
          gone.value = 0;
          gone.value = withTiming(1, LightMove.ring);
        }
        shown.value = withTiming(0, LightMove.release);
      },
    },
  };
}

export function TouchLight({ state, on = 'surface', radius = 0 }: {
  state: TouchLightState;
  /** White on a filled control. On any other surface, the light's own color. */
  on?: 'fill' | 'surface';
  /** The corner of the control it is in. */
  radius?: number;
}) {
  const { light, mode } = useLight();
  const { x, y, spread, shown, woken } = state;
  const pool = useAnimatedStyle(() => ({
    opacity: shown.value * Math.min(1, spread.value * 3),
    transform: [
      { translateX: x.value - POOL / 2 },
      { translateY: y.value - POOL / 2 },
      { scale: 0.35 + spread.value * 0.95 },
    ],
  }));
  if (!woken) return null;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.clip, { borderRadius: radius }]}>
      <Animated.View style={[styles.pool, pool]}>
        <LightPool width={POOL} color={on === 'fill' ? Fixed.white : light} strength={(on === 'fill' ? Sheen.touch : Sheen.touchQuiet)[mode]} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  pool: { position: 'absolute', left: 0, top: 0, width: POOL, height: POOL },
});
