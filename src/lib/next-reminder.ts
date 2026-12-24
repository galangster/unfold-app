import { getScheduledNotifications, NOTIFICATION_IDS } from '@/lib/notifications';

export type ReminderKind = 'daily' | 'midday' | 'evening';

/**
 * The dated reminders of each kind end in their place in line, soonest first.
 * Identifiers of retired schedules have no such number and are passed over.
 */
const DATED: Record<ReminderKind, RegExp> = {
  daily: new RegExp(`^${NOTIFICATION_IDS.DAILY_REMINDER}:\\d+:\\d+:(\\d+)$`),
  midday: new RegExp(`^${NOTIFICATION_IDS.MIDDAY_CHECKIN}-(\\d+)$`),
  evening: new RegExp(`^${NOTIFICATION_IDS.EVENING_WINDDOWN}-(\\d+)$`),
};

/**
 * The words of the soonest reminder of one kind that this phone holds. The ones
 * before it may have come already, so the line need not start at 0. Null when
 * the phone holds none.
 */
export async function readNextReminder(kind: ReminderKind): Promise<{ title: string; body: string } | null> {
  try {
    const waiting = (await getScheduledNotifications())
      .map(({ identifier, content }) => ({ place: DATED[kind].exec(identifier)?.[1], content }))
      .filter((one) => one.place !== undefined)
      .sort((a, b) => Number(a.place) - Number(b.place));
    const { title, body } = waiting[0]?.content ?? {};
    return title && body ? { title, body } : null;
  } catch {
    return null;
  }
}
