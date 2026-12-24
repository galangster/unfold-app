import { useState } from 'react';
import { useNotificationPermission } from '@/hooks/useNotificationPermission';
import { Touch } from '@/lib/haptics';
import type { ReminderKind } from '@/lib/next-reminder';
import { askNotificationPermissionInContext, onNotificationPermissionMaybeChanged } from '@/lib/notification-ask';
import { commitDailyReminderSetting } from '@/lib/notifications';
import { useUnfoldStore } from '@/lib/store';
import { captureSyncSession, isSyncSessionCurrent } from '@/lib/sync-session-fence';

/**
 * The three reminders as switches. Each shows what the reader wants, also while
 * the phone does not allow notifications, so it can always be turned off.
 * Check-ins only change the store here: `useCheckInNotifications` owns what the
 * phone holds. The daily switch commits through its own owner.
 */
export function useReminderSwitches() {
  const user = useUnfoldStore((s) => s.user);
  const updateUser = useUnfoldStore((s) => s.updateUser);
  const midday = useUnfoldStore((s) => s.middayCheckInEnabled);
  const evening = useUnfoldStore((s) => s.eveningWindDownEnabled);
  const setMidday = useUnfoldStore((s) => s.setMiddayCheckInEnabled);
  const setEvening = useUnfoldStore((s) => s.setEveningWindDownEnabled);
  const { permission, reread } = useNotificationPermission();
  // The phone's question is open, so what it allows is not known.
  const [asking, setAsking] = useState(false);
  const daily = !!user?.reminderTime && (user.dailyReminderEnabled ?? true);

  const toggleDaily = async (value: boolean) => {
    const session = captureSyncSession();
    const time = user?.reminderTime ?? '8:00 AM';
    const applied = await commitDailyReminderSetting(value, time, updateUser);
    // The phone refused, or a change of time took over while it answered. The
    // choice still stands, and useDailyReminderSync writes it once it can.
    if (!applied && isSyncSessionCurrent(session)) {
      updateUser({ dailyReminderEnabled: value, ...(useUnfoldStore.getState().user?.reminderTime ? {} : { reminderTime: time }) });
    }
    if (!value) return;
    void onNotificationPermissionMaybeChanged();
    await reread();
  };

  const toggleCheckIn = async (save: (next: boolean) => void, value: boolean) => {
    save(value);
    if (!value || permission !== 'undetermined') return;
    await askNotificationPermissionInContext({ trigger: 'reminder_time', registration: 'background' }).catch(() => undefined);
    await reread();
  };

  const toggle = (kind: ReminderKind) => async (value: boolean) => {
    void Touch.tap();
    if (value) setAsking(true);
    try {
      if (kind === 'daily') await toggleDaily(value);
      else await toggleCheckIn(kind === 'midday' ? setMidday : setEvening, value);
    } finally {
      setAsking(false);
    }
  };

  return { on: { daily, midday, evening }, toggle, permission: asking && permission === 'undetermined' ? null : permission, reread };
}
