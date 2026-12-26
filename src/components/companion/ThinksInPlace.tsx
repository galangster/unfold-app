/**
 * On the first message the companion thinks where its answer will appear, and
 * goes up to the toolbar as the first words arrive. `ThinksInPlace` carries it
 * there and back, and `PlaceOfThought` stands in the reply row and says where
 * that is. The place is read on the UI thread, since the row moves with the
 * keyboard and the list.
 */
import { createContext, useContext, useEffect, useMemo, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  measure,
  useAnimatedReaction,
  useAnimatedRef,
  useAnimatedStyle,
  useFrameCallback,
  useSharedValue,
  withDelay,
  withTiming,
  type AnimatedRef,
  type SharedValue,
} from 'react-native-reanimated';
import { Delay, Ease, Narrative } from '@/constants/animations';

/** The left edge and the middle of the coming reply's first line, in the window. */
type Place = { x: number; y: number };
export type PlaceOfThoughtValue = SharedValue<Place | null>;
type Thought = { place: PlaceOfThoughtValue; page: AnimatedRef<View> };

const ThoughtContext = createContext<Thought | null>(null);
/** Stands around the messages, and lets the companion come down among them while `isOn`. */
export function ThoughtProvider({ place, isOn, children }: { place: PlaceOfThoughtValue; isOn: boolean; children: ReactNode }) {
  const page = useAnimatedRef<View>();
  const thought = useMemo(() => (isOn ? { place, page } : null), [isOn, page, place]);
  return (
    <ThoughtContext.Provider value={thought}>
      <Animated.View ref={page} collapsable={false} style={styles.page}>{children}</Animated.View>
    </ThoughtContext.Provider>
  );
}
export const usePlaceOfThought = () => useContext(ThoughtContext);

const GLIDE = { duration: Narrative.reveal, easing: Ease.glide } as const;
/** Off the words at once: the reader's own, as it comes, and the answer, which arrives where it was. */
const SWIFT = { duration: Narrative.reveal, easing: Ease.out } as const;
const NOWHERE = { left: 0, down: 0 } as const;

export function PlaceOfThought({ place, page, height }: Thought & { height: number }) {
  const row = useAnimatedRef<View>();
  const isHere = useSharedValue(true);
  useFrameCallback(() => {
    // A row on its way out no longer has a place, and may say it is in the corner.
    const at = isHere.value ? measure(row) : null;
    const around = measure(page);
    const y = at === null ? 0 : at.pageY + at.height / 2;
    const known = place.value;
    // Scrolled out of sight, the reply has no place either, and the companion waits in the toolbar.
    if (at === null || at.height === 0 || around === null || y > around.pageY + around.height) {
      if (known !== null) place.value = null;
      return;
    }
    if (known === null || Math.abs(known.x - at.pageX) > 0.5 || Math.abs(known.y - y) > 0.5) place.value = { x: at.pageX, y };
  });
  useEffect(() => {
    isHere.value = true;
    return () => {
      isHere.value = false;
      place.value = null;
    };
  }, [isHere, place]);
  return <Animated.View ref={row} collapsable={false} testID="place-of-thought" style={{ height }} />;
}

export function ThinksInPlace({ place, size, children }: { place: PlaceOfThoughtValue; size: number; children: ReactNode }) {
  const slot = useAnimatedRef<View>();
  const goes = useSharedValue<{ left: number; down: number }>(NOWHERE);
  // Sideways and down on their own, so it comes round the reader's words rather than over them.
  const aside = useSharedValue(0);
  const down = useSharedValue(0);

  useAnimatedReaction(() => place.value, (at, before) => {
    if (at === null) {
      if (!before) return;
      down.value = withTiming(0, SWIFT);
      aside.value = withTiming(0, GLIDE);
      return;
    }
    const from = measure(slot);
    if (from === null) return;
    goes.value = { left: at.x - from.pageX, down: at.y - from.pageY - size / 2 };
    if (!before) {
      aside.value = withTiming(1, SWIFT);
      down.value = withDelay(Delay.md, withTiming(1, GLIDE));
    }
  }, [size]);

  const way = useAnimatedStyle(() => ({
    transform: [{ translateX: aside.value * goes.value.left }, { translateY: down.value * goes.value.down }],
  }));

  return (
    <Animated.View ref={slot} collapsable={false} pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      <Animated.View pointerEvents="box-none" style={[StyleSheet.absoluteFill, way]}>{children}</Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({ page: { flex: 1 } });
