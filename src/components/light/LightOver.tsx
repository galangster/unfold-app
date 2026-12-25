import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { cancelAnimation, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { LightMove } from '@/constants/light';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { LightPool } from './LightPool';

/** How far the light reaches past the words, as shares of their width and height. */
const WIDE = 1.3;
const TALL = 1.9;
/** It stays a pool of light behind a short verse on a wide page, and does not become a streak. */
const ROUND = 0.45;
/** How far it drifts while it is there, as a share of the width. */
const DRIFT = 0.16;

/**
 * Light that comes up once behind words that lie on the page itself, drifts a
 * little the way they are read, and goes. It has no edge anywhere, as nothing
 * there has one. For a button or a card there is `LightPass`. Under Reduce
 * Motion nothing comes.
 */
export function LightOver({ playKey, color, strength, delay = 0 }: {
  /** Nothing comes while this is null. */
  playKey: string | number | null;
  color: string;
  strength: number;
  delay?: number;
}) {
  const { reducedMotion } = useAccessibleAnimation();
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const at = useSharedValue(0);
  const ready = size !== null;
  const plays = playKey !== null && !reducedMotion;

  useEffect(() => {
    if (!plays || !ready) return;
    at.value = 0;
    at.value = withDelay(delay, withTiming(1, LightMove.over));
    return () => {
      cancelAnimation(at);
      at.value = 0;
    };
  }, [at, delay, playKey, plays, ready]);

  const width = size?.width ?? 0;
  const height = size?.height ?? 0;
  const pool = { width: width * WIDE, height: Math.max(height * TALL, width * WIDE * ROUND) };
  const passing = useAnimatedStyle(() => ({
    opacity: Math.sin(at.value * Math.PI) ** 2,
    transform: [{ translateX: (at.value - 0.5) * DRIFT * width }],
  }));

  return (
    <View
      pointerEvents="none"
      onLayout={({ nativeEvent: { layout } }) => setSize({ width: layout.width, height: layout.height })}
      style={StyleSheet.absoluteFill}
    >
      {plays && size ? (
        <Animated.View testID="light-over" style={[styles.light, { left: (width - pool.width) / 2, top: (height - pool.height) / 2 }, passing]}>
          <LightPool width={pool.width} height={pool.height} color={color} strength={strength} />
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({ light: { position: 'absolute' } });
