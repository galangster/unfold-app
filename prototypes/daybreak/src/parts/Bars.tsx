import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { cancelAnimation, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withTiming } from 'react-native-reanimated';
import { IN_OUT, MUSIC } from '../motion';

const TALL = 22;
const REST = [0.42, 0.86, 0.6];
const REACH = [0.95, 0.45, 1];

/** Three strings. They move while music plays. */
export function Bars({ on, still, color }: { on: boolean; still: boolean; color: string }) {
  return <View style={styles.row}>{REST.map((_, i) => <Bar key={i} i={i} on={on && !still} color={color} />)}</View>;
}

function Bar({ i, on, color }: { i: number; on: boolean; color: string }) {
  const k = useSharedValue(0);
  useEffect(() => {
    cancelAnimation(k);
    k.value = on ? withDelay(i * 140, withRepeat(withTiming(1, { duration: MUSIC.beat + i * 130, easing: IN_OUT }), -1, true)) : withTiming(0, { duration: 260 });
  }, [i, k, on]);
  const s = useAnimatedStyle(() => ({ transform: [{ scaleY: REST[i]! + (REACH[i]! - REST[i]!) * k.value }] }));
  return <Animated.View style={[styles.bar, { backgroundColor: color }, s]} />;
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', alignItems: 'center', gap: 4, height: TALL }, bar: { width: 3.5, height: TALL, borderRadius: 2 } });
