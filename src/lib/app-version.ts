import { ANNOUNCEMENT_TYPE } from './push-notification-helpers';

export const APP_STORE_URL = 'https://apps.apple.com/app/id6760814444';

/** "1.1.9" is older than "1.1.30". A version that can't be read is older than nothing. */
export function isOlderVersion(version: string | null | undefined, than: string): boolean {
  if (!version || !/^\d+(\.\d+)*$/.test(version) || !/^\d+(\.\d+)*$/.test(than)) return false;
  const left = version.split('.').map(Number);
  const right = than.split('.').map(Number);
  for (let i = 0; i < Math.max(left.length, right.length); i += 1) {
    const difference = (left[i] ?? 0) - (right[i] ?? 0);
    if (difference !== 0) return difference < 0;
  }
  return false;
}

/** The notification asks for an update this phone has not made yet. */
export function announcesNewerVersion(data: Record<string, unknown>, current: string | null): boolean {
  return data.type === ANNOUNCEMENT_TYPE
    && data.kind === 'app_update'
    && typeof data.version === 'string'
    && isOlderVersion(current, data.version);
}
