import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { cancelAnimation, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { Ease } from '@/constants/animations';
import { LightMove, SoundBeat } from '@/constants/light';
import { Radius } from '@/constants/radius';
import { IconSize, Stroke } from '@/constants/spacing';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { useLightSeen } from './useLightSeen';

function Bar({ beat, moves, playing, color, still }: { beat: (typeof SoundBeat)[number]; moves: boolean; playing: boolean; color: string; still: boolean }) {
  const { low, high, duration } = beat;
  const tall = useSharedValue<number>(low);
  useEffect(() => {
    if (moves) {
      // From wherever they stand: they may have been stopped halfway.
      tall.value = withSequence(withTiming(low, LightMove.release), withRepeat(withTiming(high, { duration, easing: Ease.loop }), -1, true));
    } else {
      const rest = playing ? high : low;
      tall.value = still ? rest : withTiming(rest, LightMove.release);
    }
    return () => cancelAnimation(tall);
  }, [duration, high, low, moves, playing, still, tall]);
  const style = useAnimatedStyle(() => ({ transform: [{ scaleY: tall.value }] }));
  return <Animated.View style={[styles.bar, { backgroundColor: color }, style]} />;
}

/** Four small bars beside the song that is on: they rise and fall while it plays and sit low while it waits. */
export function SoundBars({ playing, color, size = IconSize.md }: { playing: boolean; color: string; size?: number }) {
  const { reducedMotion } = useAccessibleAnimation();
  const seen = useLightSeen();
  return (
    <View pointerEvents="none" style={[styles.bars, { width: size, height: size }]}>
      {SoundBeat.map((beat) => <Bar key={beat.duration} beat={beat} moves={playing && seen && !reducedMotion} playing={playing} still={reducedMotion} color={color} />)}
    </View>
  );
}

const styles = StyleSheet.create({
  bars: { flexDirection: 'row', justifyContent: 'space-between' },
  bar: { width: Stroke.ring, height: '100%', borderRadius: Radius.full, transformOrigin: 'bottom' },
});
