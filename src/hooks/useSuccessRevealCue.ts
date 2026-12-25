import { useEffect } from 'react';
import { useIsFocused } from 'expo-router';
import { emitSuccessCue } from '@/lib/success-cues';
import type { SuccessCueEventType } from '@/lib/success-cue-assets';

/** Consume the reveal once, even when another audio owner makes it silent. */
export function useSuccessRevealCue(
  type: SuccessCueEventType,
  devotionalId: string | null | undefined,
  dayNumber: number,
  ready: boolean,
  /** False on a page that has its own sound: the cue is used up without being heard. */
  heard = true,
): void {
  const focused = useIsFocused();
  useEffect(() => {
    if (!ready || !devotionalId) return;
    return emitSuccessCue({ type, devotionalId, dayNumber, eligible: heard && focused });
  }, [type, devotionalId, dayNumber, ready, focused, heard]);
}
