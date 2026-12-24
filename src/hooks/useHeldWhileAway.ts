import { useState } from 'react';

/** A value that stands still while its screen is behind another, so what changed is seen changing. */
export function useHeldWhileAway<T>(value: T, inFront: boolean): T {
  const [held, setHeld] = useState(() => value);
  if (!inFront) return held;
  if (!Object.is(held, value)) setHeld(() => value);
  return value;
}
