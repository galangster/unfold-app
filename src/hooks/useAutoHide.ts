import { useEffect } from 'react';

/**
 * Auto-dismiss: when `visible` becomes true, calls `onHide` after `delayMs`.
 * Cleans up timeout on unmount or when `visible` changes. A new `restartKey`
 * starts the time again.
 */
export function useAutoHide(
  visible: boolean,
  delayMs: number,
  onHide: () => void,
  restartKey?: string,
) {
  useEffect(() => {
    if (!visible) return;
    const timer = setTimeout(onHide, delayMs);
    return () => clearTimeout(timer);
  }, [visible, delayMs, onHide, restartKey]);
}
