/**
 * Keeps the reader's place in the conversation while a reply is arriving.
 *
 * The list is inverted: its offset counts from the newest turn, so a growing
 * reply pushes everything above it away. Once the reader's own finger has
 * scrolled back, the list holds the rows where they are. At the newest turn,
 * and on the way there, it follows the reply. Holding would cancel that scroll,
 * since each correction sets the offset.
 */
import { useCallback, useRef, useState } from 'react';

/** Closer than this to the newest turn, the reader is following along. */
const FOLLOW_DISTANCE = 24;

/** Row 0 is the reply that grows. The rows above it are the ones to hold. */
const HOLD = { minIndexForVisible: 1 } as const;

export function useHoldPlace() {
  const [holding, setHolding] = useState(false);
  const draggedRef = useRef(false);

  const onScrollBeginDrag = useCallback(() => { draggedRef.current = true; }, []);

  const onOffset = useCallback((offset: number) => {
    setHolding(draggedRef.current && offset > FOLLOW_DISTANCE);
  }, []);

  /** The app is taking the reader to the newest turn. */
  const follow = useCallback(() => {
    draggedRef.current = false;
    setHolding(false);
  }, []);

  return { maintainVisibleContentPosition: holding ? HOLD : undefined, onScrollBeginDrag, onOffset, follow };
}
