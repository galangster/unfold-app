import { useCallback, useEffect, useMemo, useRef } from 'react';
import { Gesture } from 'react-native-gesture-handler';
import { runOnJS, scrollTo, useFrameCallback, useSharedValue, type AnimatedRef, type SharedValue } from 'react-native-reanimated';
import type Animated from 'react-native-reanimated';
import { edgeSpeed } from '@/lib/bible-chosen-verses';
import { Touch } from '@/lib/haptics';

/** Long enough that a slow tap still chooses one verse. */
export const HOLD_MS = 330;
/** The finger has to move this far before the verse under it is looked up again. */
const LOOKS_AGAIN = 3;
/** The longest step of a page that goes along, so a late frame doesn't make it leap (ms). */
const LONGEST_FRAME = 34;

/** Where a held finger can go: the open part of the screen, and how far the page scrolls. */
export interface HoldRoom {
  top: number;
  bottom: number;
  range: number;
}

/**
 * Holding a verse and moving on takes every verse on the way. At the head and
 * the foot of the screen the page goes along.
 */
export function useVerseHold({ scroll, offset, verseUnder, room, onHold, onLetGo }: {
  scroll: AnimatedRef<Animated.ScrollView>;
  offset: SharedValue<number>;
  /** The verse at a place in the words the gesture is on. */
  verseUnder: (x: number, y: number) => number | null;
  room: () => HoldRoom;
  onHold: (verse: number, starts: boolean) => void;
  onLetGo: (y: number) => void;
}) {
  const holding = useSharedValue(false);
  const finger = useSharedValue({ x: 0, y: 0 });
  /** From the finger on the screen to its place in the words, while the page is at its top. */
  const between = useSharedValue(0);
  const looked = useSharedValue({ x: 0, y: 0 });
  /** The page's own scroll is told to `offset` late, so the hold keeps count itself. */
  const at = useSharedValue(0);
  const open = useSharedValue<HoldRoom>({ top: 0, bottom: 0, range: 0 });

  const heldRef = useRef(false);
  const lastRef = useRef<number | null>(null);
  const latest = useRef({ verseUnder, room, onHold, onLetGo });
  latest.current = { verseUnder, room, onHold, onLetGo };
  // The tray that opens for the verses takes its part of the screen meanwhile.
  useEffect(() => { if (heldRef.current) open.value = latest.current.room(); });

  const starts = useCallback((x: number, y: number) => {
    const verse = latest.current.verseUnder(x, y);
    heldRef.current = true;
    lastRef.current = verse;
    open.value = latest.current.room();
    if (verse !== null) latest.current.onHold(verse, true);
  }, [open]);
  const looks = useCallback((x: number, y: number) => {
    if (!heldRef.current) return;
    const verse = latest.current.verseUnder(x, y);
    if (verse === null || verse === lastRef.current) return;
    const first = lastRef.current === null;
    lastRef.current = verse;
    if (!first) Touch.select();
    latest.current.onHold(verse, first);
  }, []);
  const ends = useCallback((y: number) => {
    if (!heldRef.current) return;
    heldRef.current = false;
    latest.current.onLetGo(y);
  }, []);

  const frame = useFrameCallback(({ timeSincePreviousFrame }) => {
    if (!holding.value) return;
    const speed = edgeSpeed(finger.value.y, open.value.top, open.value.bottom);
    const step = (speed * Math.min(LONGEST_FRAME, timeSincePreviousFrame ?? 0)) / 1000;
    const to = Math.max(0, Math.min(open.value.range, at.value + step));
    if (speed !== 0 && to !== at.value) {
      at.value = to;
      scrollTo(scroll, 0, to, false);
    }
    const x = finger.value.x;
    const y = finger.value.y + at.value + between.value;
    if (Math.abs(x - looked.value.x) + Math.abs(y - looked.value.y) < LOOKS_AGAIN) return;
    looked.value = { x, y };
    runOnJS(looks)(x, y);
  }, false);
  const runs = useCallback((on: boolean) => frame.setActive(on), [frame]);

  const gesture = useMemo(() => Gesture.Pan()
    .activateAfterLongPress(HOLD_MS)
    .maxPointers(1)
    .shouldCancelWhenOutside(false)
    .onStart((event) => {
      'worklet';
      at.value = offset.value;
      finger.value = { x: event.x, y: event.absoluteY };
      between.value = event.y - event.absoluteY - offset.value;
      looked.value = { x: event.x, y: event.y };
      holding.value = true;
      runOnJS(starts)(event.x, event.y);
      runOnJS(runs)(true);
    })
    .onUpdate((event) => {
      'worklet';
      if (holding.value) finger.value = { x: event.x, y: event.absoluteY };
    })
    .onFinalize(() => {
      'worklet';
      if (!holding.value) return;
      holding.value = false;
      runOnJS(runs)(false);
      runOnJS(ends)(at.value);
    }), [at, between, ends, finger, holding, looked, offset, runs, starts]);

  return { gesture, heldRef };
}
