import { useCallback, useEffect, useRef } from 'react';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';

/**
 * Keep the screen awake for `forMs`, so a device left standing still sleeps in
 * the end. The returned restart runs on any touch. The hold is released on
 * unmount, and while `active` is false.
 */
export function useIdleKeepAwake({ tag, forMs, active = true }: { tag: string; forMs: number; active?: boolean }): () => void {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const awake = useRef(false);
  const isActive = useRef(active);

  const release = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (!awake.current) return;
    awake.current = false;
    deactivateKeepAwake(tag).catch(() => undefined);
  }, [tag]);

  const restart = useCallback(() => {
    if (!isActive.current) return;
    if (timer.current) clearTimeout(timer.current);
    if (!awake.current) {
      awake.current = true;
      activateKeepAwakeAsync(tag).catch(() => undefined);
    }
    timer.current = setTimeout(release, forMs);
  }, [forMs, release, tag]);

  // Kept in a ref, so the restart stays the same function when the screen gains or loses focus.
  useEffect(() => {
    isActive.current = active;
    restart();
    return release;
  }, [active, restart, release]);

  return restart;
}
