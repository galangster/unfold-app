/** One breath in, or one out. */
export const BREATH_HALF_MS = 4000;
/** How open the ring stands when nothing may move. */
export const BREATH_STILL = 0.6;

export type ReflectionSaveState = 'saving' | 'saved' | 'error';
export type ReflectionCheckMode = 'hidden' | 'static' | 'draw';
export type BreathCue = 'in' | 'out';

export function shouldAnnounceReadingReady(
  previousType: string | null,
  nextType: string,
): boolean {
  return previousType === 'preparing' && (nextType === 'unread' || nextType === 'reveal-ready');
}

export function reflectionCheckMode(input: {
  saveState: ReflectionSaveState | null;
  hadPersistedResponse: boolean;
  finishRevision: number | null;
  savedRevision: number | null;
}): ReflectionCheckMode {
  if (input.saveState === 'saving' || input.saveState === 'error') return 'hidden';

  if (
    input.saveState === 'saved'
    && input.savedRevision != null
    && input.finishRevision === input.savedRevision
  ) {
    return 'draw';
  }

  if (input.savedRevision != null && input.finishRevision !== input.savedRevision) {
    return 'hidden';
  }

  if (input.hadPersistedResponse) return 'static';
  return 'hidden';
}
