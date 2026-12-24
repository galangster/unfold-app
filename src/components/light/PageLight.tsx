import { useEffect } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { Glowing, LightMove } from '@/constants/light';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { LightPool } from './LightPool';
import { useLight } from './useLight';

interface PageLightProps {
  /**
   * Where the light sits, as a share of the page: `x` from the left and `y`
   * from the top. It may sit past an edge, so only its falloff shows.
   */
  at?: { x: number; y: number };
  /** 0 to 1, of what a page may carry behind its words. */
  strength?: number;
  /**
   * How far down from its center the light may reach, in points. For a page
   * whose lower part covers it, so the light ends before that edge.
   */
  reach?: number;
  /** Comes up as the page opens. Otherwise it is simply there. */
  rises?: boolean;
}

/** How wide the pool is, as a share of the page's width. */
const SPREAD = 2.1;
const ABOVE = { x: 0.5, y: 0 };

/**
 * The light behind a page. It is drawn once and glides when its place or
 * strength changes, such as when the hour turns or the day's reading is done.
 */
export function PageLight({ at = ABOVE, strength = 1, reach, rises = false }: PageLightProps) {
  const { light, mode } = useLight();
  const { reducedMotion } = useAccessibleAnimation();
  const { width, height } = useWindowDimensions();
  const pool = width * SPREAD;
  const tall = reach ? Math.min(pool * 0.72, reach * 2) : pool * 0.72;
  const x = useSharedValue(at.x);
  const y = useSharedValue(at.y);
  const shown = useSharedValue(rises && !reducedMotion ? 0 : strength);

  useEffect(() => {
    const move = (to: number) => (reducedMotion ? to : withTiming(to, LightMove.rise));
    x.value = move(at.x);
    y.value = move(at.y);
    shown.value = move(strength);
  }, [at.x, at.y, reducedMotion, shown, strength, x, y]);

  const placed = useAnimatedStyle(() => ({
    opacity: shown.value,
    transform: [
      { translateX: x.value * width - pool / 2 },
      { translateY: y.value * height - tall / 2 },
    ],
  }));

  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[StyleSheet.absoluteFill, styles.clip]}
    >
      <Animated.View style={[styles.pool, placed]}>
        <LightPool width={pool} height={tall} color={light} strength={Glowing.behindWords[mode]} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  pool: { position: 'absolute', left: 0, top: 0 },
});
