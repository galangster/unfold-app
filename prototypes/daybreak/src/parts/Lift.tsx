import { useCallback, useMemo, useRef, type ReactNode } from 'react';
import { PixelRatio, Pressable, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { cancelAnimation, useAnimatedStyle, useSharedValue, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN, scheduleOnUI } from 'react-native-worklets';
import { feel } from '../feel';
import { LIFT, REDUCED } from '../motion';
import { RADIUS, SPACE, TOUCH } from '../space';
import { GLOW, UNDER, type Theme } from '../theme';

const DOTS = PixelRatio.get();
/** The page only ever rests on whole pixels, so its layers never show a seam. */
const whole = (v: number) => { 'worklet'; return Math.round(v * DOTS) / DOTS; };

/** How far the page's lower edge has risen, in points. Everything a sheet does is read from this one number. */
export type LiftHandle = { edge: SharedValue<number>; full: SharedValue<number>; held: SharedValue<boolean>; open: (height: number) => void; close: () => void; settle: (to: number, v: number) => void };

const spring = (seconds: number, velocity: number) => { 'worklet'; const w = 6.6 / seconds; return { mass: 1, stiffness: w * w, damping: 2 * w, velocity, overshootClamping: false }; };

export function useLift(height: number, still: boolean, onChange: (open: boolean) => void): LiftHandle {
  const edge = useSharedValue(0);
  const full = useSharedValue(height);
  const held = useSharedValue(false);
  const change = useRef(onChange);
  change.current = onChange;
  const tell = useCallback((v: boolean) => change.current(v), []);
  return useMemo(() => {
    const settle = (to: number, v: number) => {
      'worklet';
      cancelAnimation(edge);
      // It leaves faster than it came, and keeps the speed of the hand.
      edge.value = still ? withTiming(to, { duration: REDUCED }) : withSpring(to, spring(to > 0 ? LIFT.come : LIFT.go, v));
      scheduleOnRN(tell, to > 0);
    };
    const up = (h: number) => { 'worklet'; full.value = h; settle(h, 0); };
    const down = () => { 'worklet'; settle(0, 0); };
    return { edge, full, held, settle, open: (h) => { feel.land(); scheduleOnUI(up, h); }, close: () => scheduleOnUI(down) };
  }, [edge, full, held, still, tell]);
}

/** A hand on the page or on what lies under it moves the page's edge. */
function usePull({ edge, full, held, settle }: LiftHandle) {
  const from = useSharedValue(0);
  /** When a drag last ended, so its release isn't also taken for a tap. */
  const ended = useSharedValue(0);
  const pan = useMemo(() => Gesture.Pan().activeOffsetY([-8, 8]).failOffsetX([-14, 14])
    .onStart(() => { cancelAnimation(edge); held.value = true; from.value = edge.value; })
    .onUpdate((e) => { const to = from.value - e.translationY; edge.value = to > full.value ? full.value + (to - full.value) * LIFT.stretch : Math.max(0, to); })
    .onFinalize((e, ok) => {
      if (!held.value) return;
      held.value = false;
      ended.value = Date.now();
      const lands = edge.value - e.velocityY * LIFT.throw;
      settle(ok && lands < full.value * 0.55 ? 0 : full.value, -e.velocityY);
    }), [edge, ended, from, full, held, settle]);
  return { pan, ended };
}

/** The page of words. Its lower edge rises and the rest of it stays where it is, shifted only enough to keep the reader's line in view. */
export function Page({ lift, H, open, theme, inset, over, children }: { /** Lies over the words and keeps its place on the screen while the page moves. */ over?: ReactNode; inset: number; lift: LiftHandle; H: number; open: boolean; theme: Theme; children: ReactNode }) {
  const { edge, full } = lift;
  const { pan, ended } = usePull(lift);
  const grip = useAnimatedStyle(() => ({ opacity: 0.32 * Math.max(0, Math.min(1, edge.value / 60)) }));
  const outer = useAnimatedStyle(() => {
    const r = LIFT.corner * Math.max(0, Math.min(1, edge.value / 60));
    return { transform: [{ translateY: -whole(edge.value) }], borderBottomLeftRadius: r, borderBottomRightRadius: r };
  });
  const stays = useAnimatedStyle(() => ({ transform: [{ translateY: whole(edge.value) }] }));
  const inner = useAnimatedStyle(() => ({ transform: [{ translateY: whole(edge.value) - whole(LIFT.shift * Math.min(edge.value, full.value)) }] }));
  return (
    <Animated.View style={[{ position: 'absolute', left: 0, right: 0, top: 0, height: H, overflow: 'hidden', borderCurve: 'continuous' }, outer]}>
      <Animated.View style={[{ height: H }, inner]}>{children}</Animated.View>
      {over ? <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, stays]}>{over}</Animated.View> : null}
      <Animated.View pointerEvents="none" style={[styles.handle, { backgroundColor: theme.ink, marginRight: inset }, grip]} />
      {open ? <GestureDetector gesture={pan}><Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => { if (Date.now() - ended.value > 120) lift.close(); }} style={StyleSheet.absoluteFill} /></GestureDetector> : null}
    </Animated.View>
  );
}

/** What lies under the page. A hand anywhere on it moves the page's edge. */
export function Under({ lift, open, theme, height, children, label, wide, veil, night }: { /** The sky behind is dark while the day's theme is light, so the words need night paper of their own. */ night?: boolean; /** How far the shade reaches past the page's own right edge. None without it. */ veil?: number; wide: boolean; lift: LiftHandle; open: boolean; theme: Theme; height: number; label: string; children: ReactNode }) {
  const { edge, full } = lift;
  const { pan } = usePull(lift);
  const words = useAnimatedStyle(() => { const q = Math.min(1, edge.value / full.value); return { opacity: Math.max(0, Math.min(1, (q - 0.12) / 0.6)), transform: [{ translateY: (1 - q) * -46 }] }; });
  // Apart, so its height is only set again while it stretches.
  const tall = useAnimatedStyle(() => ({ height: Math.max(full.value, edge.value) }));
  const box = useAnimatedStyle(() => ({ transform: [{ translateY: Math.max(0, full.value - edge.value) }] }));
  return (
    <GestureDetector gesture={pan}>
      <Animated.View accessibilityViewIsModal={open} accessibilityElementsHidden={!open} importantForAccessibility={open ? 'auto' : 'no-hide-descendants'} pointerEvents={open ? 'auto' : 'none'} accessibilityLabel={label} onAccessibilityEscape={lift.close} style={[styles.under, tall, box]}>
        {/* Over open sky there is no paper to show an edge, so what lies under is a shade apart. */}
        {night ? <LinearGradient pointerEvents="none" colors={[theme.paper0, theme.paper]} locations={[0, 0.14]} style={[StyleSheet.absoluteFill, { right: -(veil ?? 0) }]} />
          : veil !== undefined ? <View pointerEvents="none" style={[styles.veil, { right: -veil, backgroundColor: theme.veil }]} /> : theme.dark && wide ? <LinearGradient pointerEvents="none" colors={UNDER} locations={[0, 0.3]} style={StyleSheet.absoluteFill} /> : null}
        <Animated.View style={[{ height, paddingHorizontal: SPACE[6], paddingTop: SPACE[8] }, words]}>{children}</Animated.View>
      </Animated.View>
    </GestureDetector>
  );
}

/** A size or a length on a line of light. The knob is the sun; each step is felt as it passes. */
export function Size({ value, min, max, onChange, theme, label, says, ends }: { label: string; says?: string; ends: readonly [ReactNode, ReactNode]; value: number; min: number; max: number; onChange: (v: number) => void; theme: Theme }) {
  const width = useSharedValue(1);
  const at = useSharedValue((value - min) / (max - min));
  const last = useSharedValue(value);
  const down = useSharedValue(0);
  const step = useCallback((v: number) => { feel.tick(); onChange(v); }, [onChange]);
  const pan = useMemo(() => {
    const move = (x: number) => {
      'worklet';
      const p = Math.max(0, Math.min(1, (x - 14) / Math.max(1, width.value - 28)));
      at.value = p;
      const v = Math.round(min + p * (max - min));
      if (v !== last.value) { last.value = v; scheduleOnRN(step, v); }
    };
    return Gesture.Pan().minDistance(0).onBegin((e) => { down.value = withSpring(1, LIFT.knob); move(e.x); }).onUpdate((e) => move(e.x))
      .onFinalize(() => { down.value = withSpring(0, LIFT.knob); at.value = withSpring((last.value - min) / (max - min), LIFT.knob); });
  }, [at, down, last, max, min, step, width]);
  const nudge = (d: number) => { const v = Math.max(min, Math.min(max, value + d)); last.value = v; at.value = withSpring((v - min) / (max - min), LIFT.knob); step(v); };
  const knob = useAnimatedStyle(() => ({ transform: [{ translateX: at.value * (width.value - 28) }, { scale: 1 + 0.18 * down.value }] }));
  const lit = useAnimatedStyle(() => ({ width: 14 + at.value * (width.value - 28) }));
  return (
    <View style={styles.size}>
      {ends[0]}
      <GestureDetector gesture={pan}>
        <View accessible accessibilityRole="adjustable" accessibilityLabel={label} accessibilityValue={{ min, max, now: value, text: says }} accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={(e) => nudge(e.nativeEvent.actionName === 'increment' ? 1 : -1)} onLayout={(e) => { width.value = e.nativeEvent.layout.width; }} style={styles.track}>
          <View style={[styles.line, { backgroundColor: theme.ring }]} />
          <Animated.View style={[styles.line, { right: undefined, backgroundColor: theme.lamp[1] }, lit]} />
          <Animated.View style={[styles.knob, { backgroundColor: theme.lamp[0] }, knob]} />
        </View>
      </GestureDetector>
      {ends[1]}
    </View>
  );
}

const styles = StyleSheet.create({
  under: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  handle: { position: 'absolute', bottom: SPACE[2], alignSelf: 'center', width: 36, height: 5, borderRadius: RADIUS.full },
  veil: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, borderTopLeftRadius: LIFT.corner, borderTopRightRadius: LIFT.corner, borderCurve: 'continuous' },
  size: { flexDirection: 'row', alignItems: 'center', gap: SPACE[4], height: TOUCH.tool },
  track: { flex: 1, height: TOUCH.tool, justifyContent: 'center' },
  line: { position: 'absolute', left: 0, right: 0, height: 4, borderRadius: RADIUS.full },
  knob: { width: 28, height: 28, borderRadius: RADIUS.full, boxShadow: GLOW.knob },
});
