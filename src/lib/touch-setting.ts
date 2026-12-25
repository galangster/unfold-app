import { allowTouch } from './haptics';
import { mmkvStorage } from './mmkv-storage';

/**
 * Whether the reader wants to feel anything. It is kept apart from `haptics`,
 * which every control loads, so that a control does not load the storage too.
 */
export const TOUCH_ENABLED_KEY = 'touch-enabled';

export function isTouchEnabled(): boolean {
  return mmkvStorage.getItem(TOUCH_ENABLED_KEY) !== 'false';
}

export function setTouchEnabled(next: boolean): void {
  mmkvStorage.setItem(TOUCH_ENABLED_KEY, next ? 'true' : 'false');
  allowTouch(next);
}

/** Puts the stored choice to work. Called as the app starts, and after a full reset has removed it. */
export function applyTouchSetting(): void {
  allowTouch(isTouchEnabled());
}
