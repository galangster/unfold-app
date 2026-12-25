/** Coordinates ambience without loading a player when the feature is disabled. */
interface AmbientLifecycle {
  interrupt: (reason: string) => void;
  stop: () => void | Promise<void>;
  finish?: () => void | Promise<void>;
  sleep?: (minutes: number) => void;
}

let lifecycle: AmbientLifecycle | null = null;
let voiceInputActive = false;
const voiceListeners = new Set<(active: boolean) => void>();

export function registerAmbientLifecycle(next: AmbientLifecycle): () => void {
  lifecycle = next;
  return () => {
    if (lifecycle === next) lifecycle = null;
  };
}

export function canStartAmbientPlayback(): boolean {
  return !voiceInputActive;
}

export function isAmbientVoiceActive(): boolean {
  return voiceInputActive;
}

export function subscribeAmbientVoiceActivity(listener: (active: boolean) => void): () => void {
  voiceListeners.add(listener);
  return () => voiceListeners.delete(listener);
}

function publishVoiceActivity(): void {
  for (const listener of voiceListeners) listener(voiceInputActive);
}

export function beginAmbientVoiceInterruption(): void {
  voiceInputActive = true;
  publishVoiceActivity();
  lifecycle?.interrupt('Paused for voice input');
}

export function endAmbientVoiceInterruption(): void {
  voiceInputActive = false;
  publishVoiceActivity();
}

export function endAmbientReflection(): Promise<void> {
  return Promise.resolve(lifecycle?.finish ? lifecycle.finish() : lifecycle?.stop());
}

/** Music that is on ends by itself after this long, without a chime, unless the reader has set a timer. */
export function letAmbientSleep(minutes: number): void {
  lifecycle?.sleep?.(minutes);
}

export function isTodayHomeRoute(pathname: string, segments: readonly string[]): boolean {
  if (!segments.includes('(today)') || segments.includes('(ask)')) return false;
  return pathname === '/';
}
