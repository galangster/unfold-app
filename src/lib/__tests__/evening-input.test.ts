import { eveningOf } from '@/lib/evening-input';
import type { CheckIn, Devotional } from '@/lib/store';

jest.mock('@/lib/bible-api', () => ({}));
jest.mock('@/lib/examen-service', () => ({}));

const NOW = new Date(2026, 9, 16, 21, 0);
const at = (hour: number) => new Date(2026, 9, 16, hour).toISOString();
const devotional = {
  id: 'dev', currentDay: 3, totalDays: 7,
  days: [{ dayNumber: 3, title: 'Bread', scriptureReference: 'Matthew 6:11', isRead: true, readAt: at(8) }],
} as unknown as Devotional;
const checkIns = [{ id: 'c', devotionalId: 'dev', dayNumber: 3, timeOfDay: 'midday', mood: 2, moodLabel: 'Heavy', freeText: 'Long day', createdAt: at(13) }] as unknown as CheckIn[];
const entries = [{ prayerRequests: [{ id: 'p', text: 'Sam’s biopsy', isAnswered: false, createdAt: at(9) }] }];
const evening = (journalLocks: boolean) => eveningOf({ devotional, checkIns, entries, user: { currentSituation: 'tired' }, journalLocks, now: NOW });

it('looks back on the day that was read, with its check-in', () => {
  expect(evening(false)).toMatchObject({
    dayNumber: 3, readiness: 'ready',
    asks: { input: { todayTheme: 'Bread', currentSituation: 'tired', middayCheckIn: { mood: 2, freeText: 'Long day' } }, context: { devotionalId: 'dev', dayNumber: 3 } },
  });
});

it('keeps the reader’s own prayer apart from what is sent, and has none while the journal is under lock', () => {
  const { asks } = evening(false);
  expect(asks?.openPrayer).toBe('Sam’s biopsy');
  expect(JSON.stringify(asks?.input)).not.toContain('biopsy');
  expect(JSON.stringify(evening(true))).not.toContain('biopsy');
});
