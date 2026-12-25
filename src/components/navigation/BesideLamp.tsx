import { useEffect, type ReactNode } from 'react';
import { create } from 'zustand';

const useBeside = create<{ part: ReactNode }>(() => ({ part: null }));

/**
 * Puts something on the lamp's own line, such as the reader's place button. The
 * lamp lies over every page and hides the words behind it, so a part that stands
 * beside it has to be drawn with it. It leaves with the lamp too.
 */
export function BesideLamp({ inFront, children }: {
  /** The page it belongs to is the one on screen. */
  inFront: boolean;
  children: ReactNode;
}) {
  useEffect(() => {
    if (inFront) useBeside.setState({ part: children });
  }, [children, inFront]);
  useEffect(() => {
    if (!inFront) return;
    return () => useBeside.setState({ part: null });
  }, [inFront]);
  return null;
}

/** Where the lamp draws it. */
export function PartBesideLamp() {
  return useBeside((beside) => beside.part);
}
