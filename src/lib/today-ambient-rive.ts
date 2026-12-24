// The art behind Today once a series is finished.
//
// While a series is open, its own sky is what the reader sees, and a finished
// day adds a star to it. The art waits until the day after the whole series is
// finished: one stable option for each day, an approved bundled Rive loop. On
// a day that falls to the embers the picture stays. No other state borrows it.

export type TodayAmbientStateType =
  | 'empty'
  | 'preparing'
  | 'first-series-failed'
  | 'pending-initial-resume'
  | 'premium-paused'
  | 'unread'
  | 'complete-today'
  | 'tomorrow-locked'
  | 'reveal-ready'
  | 'journey-complete';

export type TodayCompletionAmbience =
  | 'ember'
  | 'campfire-rive'
  | 'canopy-lights-rive'
  | 'doors-rive'
  | 'falling-stars-rive'
  | 'golden-field-rive'
  | 'lake-tree-rive'
  | 'moon-lake-rive'
  | 'moon-stars-rive'
  | 'mountain-river-rive'
  | 'reed-lake-rive'
  | 'tree-rive'
  | 'vineyard-rive'
  | 'waterfall-rive'
  | 'wind-leaves-rive';

// The completed-day ambience rotates across the native ember look plus the
// approved Rive scenes. Selection is a stable hash of the completion key, so a
// given completed devotional/day always shows the same scene.
export const TODAY_COMPLETION_AMBIENCE_OPTIONS: readonly TodayCompletionAmbience[] = [
  'campfire-rive',
  'canopy-lights-rive',
  'doors-rive',
  'falling-stars-rive',
  'golden-field-rive',
  'lake-tree-rive',
  'moon-lake-rive',
  'moon-stars-rive',
  'mountain-river-rive',
  'reed-lake-rive',
  'tree-rive',
  'vineyard-rive',
  'waterfall-rive',
  'wind-leaves-rive',
  'ember',
];

export interface CompletedEmberAmbienceInput {
  stateType: TodayAmbientStateType;
  hasReadToday: boolean;
}

export interface TodayCompletionAmbienceInput extends CompletedEmberAmbienceInput {
  /** Stable per completed devotional/day/date. Never use a render counter. */
  selectionKey: string | null | undefined;
}

export function shouldShowCompletedEmberAmbience({
  stateType,
  hasReadToday,
}: CompletedEmberAmbienceInput): boolean {
  // An open series has its own sky, and the day it is finished Today keeps the picture it drew.
  // The art comes after that, and stays until another series begins.
  return !hasReadToday && stateType === 'journey-complete';
}

/** Whether a moving scene stands behind Today. Where it would be still, or only embers, the picture stays. */
export function hasTodayScene({ reducedMotion, lowPower, ...input }: TodayCompletionAmbienceInput & {
  reducedMotion: boolean;
  lowPower: boolean;
}): boolean {
  const scene = selectTodayCompletionAmbience(input);
  return scene !== null && scene !== 'ember' && !reducedMotion && !lowPower;
}

export function selectTodayCompletionAmbience({
  stateType,
  hasReadToday,
  selectionKey,
}: TodayCompletionAmbienceInput): TodayCompletionAmbience | null {
  if (!shouldShowCompletedEmberAmbience({ stateType, hasReadToday })) return null;
  if (!selectionKey) return 'ember';

  const index = stableHash(selectionKey) % TODAY_COMPLETION_AMBIENCE_OPTION_COUNT;
  return TODAY_COMPLETION_AMBIENCE_OPTIONS[index] ?? 'ember';
}

const TODAY_COMPLETION_AMBIENCE_OPTION_COUNT = TODAY_COMPLETION_AMBIENCE_OPTIONS.length;

/** The options backed by a bundled `.riv`; `ember` is the native look. */
export type RiveAmbience = Exclude<TodayCompletionAmbience, 'ember'>;
export const RIVE_AMBIENCE_OPTIONS: readonly RiveAmbience[] = TODAY_COMPLETION_AMBIENCE_OPTIONS
  .filter((option): option is RiveAmbience => option !== 'ember');

/** FNV-1a 32-bit hash: tiny, deterministic, and stable across app launches. */
export function stableHash(value: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}
