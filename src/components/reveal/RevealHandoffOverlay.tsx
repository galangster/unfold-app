import { useEffect } from 'react';
import { AppState, Platform, StyleSheet, useWindowDimensions } from 'react-native';
import { Canvas, Fill, ImageShader } from '@shopify/react-native-skia';
import Animated, { cancelAnimation, runOnJS, useAnimatedReaction, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { FullWindowOverlay } from 'react-native-screens';
import { Move } from '@/constants/animations';
import { Layer } from '@/constants/spacing';
import {
  clearRevealHandoff,
  markRevealHandoffPresented,
  REVEAL_HANDOFF_LIMIT_MS,
  REVEAL_HANDOFF_PRESENT_MS,
  useRevealHandoff,
  type RevealHandoff,
} from '@/lib/reveal-handoff';

function presentAfterPaint(id: string) {
  requestAnimationFrame(() => requestAnimationFrame(() => markRevealHandoffPresented(id)));
}

function Held({ handoff }: { handoff: RevealHandoff }) {
  const { id, image, presented, readerReady } = handoff;
  const { width, height } = useWindowDimensions();
  const size = useSharedValue({ width: 0, height: 0 });
  const opacity = useSharedValue(1);
  useAnimatedReaction(
    () => size.value.width > 0 && size.value.height > 0,
    (ready, was) => { if (ready && !was) runOnJS(presentAfterPaint)(id); },
  );

  useEffect(() => {
    if (presented) return;
    const timer = setTimeout(() => markRevealHandoffPresented(id), REVEAL_HANDOFF_PRESENT_MS);
    return () => clearTimeout(timer);
  }, [id, presented]);

  useEffect(() => {
    if (!readerReady) return;
    opacity.value = withTiming(0, Move.settle, (done) => { if (done) runOnJS(clearRevealHandoff)(id); });
    return () => cancelAnimation(opacity);
  }, [id, opacity, readerReady]);

  useEffect(() => {
    // A reader that never comes must not leave the window covered.
    const timer = setTimeout(() => clearRevealHandoff(id), REVEAL_HANDOFF_LIMIT_MS);
    const listener = AppState.addEventListener('change', (state) => { if (state !== 'active') clearRevealHandoff(id); });
    return () => {
      clearTimeout(timer);
      listener.remove();
    };
  }, [id]);

  // The picture only fits the window it was taken in.
  useEffect(() => () => clearRevealHandoff(id), [height, id, width]);

  const fading = useAnimatedStyle(() => ({ opacity: opacity.value }));
  const held = (
    <Animated.View
      cssInterop={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents={readerReady ? 'none' : 'auto'}
      style={[StyleSheet.absoluteFill, styles.over, fading]}
      testID="reveal-handoff"
    >
      <Canvas style={StyleSheet.absoluteFill} pointerEvents="none" onSize={size}>
        <Fill><ImageShader image={image} fit="fill" rect={{ x: 0, y: 0, width, height }} /></Fill>
      </Canvas>
    </Animated.View>
  );
  return Platform.OS === 'ios' ? <FullWindowOverlay>{held}</FullWindowOverlay> : held;
}

/** Holds the picture of the reading a new day opened on, until the reader is there. */
export function RevealHandoffOverlay() {
  const handoff = useRevealHandoff((state) => state.handoff);
  return handoff ? <Held key={handoff.id} handoff={handoff} /> : null;
}

const styles = StyleSheet.create({
  over: { zIndex: Layer.cover },
});
