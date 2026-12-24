import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { readNotificationPermissionState, type NotificationPermissionState } from '@/lib/notification-ask';
import { useUIState } from '@/lib/ui-state';

/**
 * What the phone allows, read again when the reader comes back from Settings.
 * Null until the first answer. `reread` is for after a question was asked here.
 */
export function useNotificationPermission(): { permission: NotificationPermissionState | null; reread: () => Promise<void> } {
  const epoch = useUIState((s) => s.notificationPermissionEpoch);
  const [permission, setPermission] = useState<NotificationPermissionState | null>(null);

  const reread = useCallback(async () => {
    try {
      setPermission(await readNotificationPermissionState());
    } catch {
      // A read that throws changes nothing.
    }
  }, []);

  useEffect(() => {
    void reread();
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'active') void reread();
    });
    return () => subscription.remove();
  }, [epoch, reread]);

  return { permission, reread };
}
