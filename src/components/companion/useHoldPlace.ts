/**
 * Keeps the reader's place in the conversation while a reply is arriving.
 *
 * The list is inverted: its offset counts from the newest turn, so a growing
 * reply pushes everything above it away. Once the reader's own finger has
 * scrolled back, the list holds the rows where they are. At the newest turn,
 * and on the way there, it follows the reply.
 *
 * `hold` keeps the page still from the newest turn too, for a reply that may
 * outgrow the page: its first words stay, and the rest goes on below.
 *
 * On iOS the list always holds one row or another, because it compares it with the
 * row it held last: switched on afresh, it would jump by however far that old
 * row has moved since. Following means holding row 0, whose near edge is fixed.
 * While row 0 has room to grow in, both come to the same, and following is the
 * one that stays still when the keyboard changes that room.
 */
import { useCallback, useRef, useState } from 'react';
import { Platform } from 'react-native';

/** Closer than this to the newest turn, the reader is following along. */
const FOLLOW_DISTANCE = 24;

/** Row 0 is the reply that grows. The rows above it are the ones to hold. */
const HOLD = { minIndexForVisible: 1 } as const;
/** Android starts afresh each time, and would hold row 0 also when the list is told to go to a new one. */
const FOLLOW = Platform.OS === 'android' ? undefined : ({ minIndexForVisible: 0 } as const);

type Held = 'by us' | 'by the reader' | null;

export function useHoldPlace() {
  const [held, setHeld] = useState<Held>(null);
  const holdingRef = useRef(false);
  const draggedRef = useRef(false);
  const keptRef = useRef(false);
  const offsetRef = useRef(0);

  const setHolding = useCallback((next: boolean) => {
    holdingRef.current = next;
    setHeld(!next ? null : keptRef.current ? 'by us' : 'by the reader');
  }, []);

  const onOffset = useCallback((offset: number) => {
    offsetRef.current = offset;
    setHolding(keptRef.current || (draggedRef.current && offset > FOLLOW_DISTANCE));
  }, [setHolding]);

  /** A reply is arriving that may outgrow the page. A reader who has moved the page decides for themselves. */
  const hold = useCallback(() => {
    if (draggedRef.current) return;
    keptRef.current = true;
    setHolding(true);
  }, [setHolding]);

  /** The reply is complete. A reader at its end follows again; one further up keeps their place. */
  const settle = useCallback(() => {
    if (!keptRef.current) return;
    if (offsetRef.current > FOLLOW_DISTANCE) return;
    keptRef.current = false;
    setHolding(false);
  }, [setHolding]);

  /** The app is taking the reader to the newest turn. */
  const follow = useCallback(() => {
    draggedRef.current = false;
    keptRef.current = false;
    setHolding(false);
  }, [setHolding]);

  const isFollowing = useCallback(() => !holdingRef.current, []);

  /** The reader moves the page, or the app takes them to an older turn. From there they decide for themselves. */
  const leave = useCallback(() => {
    draggedRef.current = true;
    keptRef.current = false;
  }, []);

  /** Whether the reader has moved the page since the app last did. */
  const isMoved = useCallback(() => draggedRef.current, []);

  const offset = useCallback(() => offsetRef.current, []);

  return { positionFor: (rowGrows: boolean) => (held === 'by us' || (held && rowGrows) ? HOLD : FOLLOW), onScrollBeginDrag: leave, onOffset, hold, settle, follow, leave, isFollowing, isMoved, offset };
}
