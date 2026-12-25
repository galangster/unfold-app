import { useCallback } from 'react';
import { invalidateNarrationAudioSession, useGlobalAudioPlayer } from '@/hooks/useGlobalAudioPlayer';

/** Stops a reading that is being read aloud, for a sound the reader has just asked for. */
export function useQuietNarration(): () => void {
  const { stopAudio } = useGlobalAudioPlayer();
  return useCallback(() => {
    stopAudio();
    invalidateNarrationAudioSession();
  }, [stopAudio]);
}
