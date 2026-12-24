import { BIBLE_BOOKS } from '@/lib/bible-constants';
import { buildNotificationNavigationRoute, DAILY_REMINDER_PASSAGE_TYPE } from '@/lib/push-notification-helpers';
import { expectCopyRules } from '@/lib/__tests__/fixtures/copy-rules';
import { PASSAGE_REMINDERS } from '../passage-reminders';

describe('passage reminders', () => {
  it('has a passage for each day of two horizons, none twice', () => {
    expect(PASSAGE_REMINDERS.length).toBeGreaterThanOrEqual(30);
    expect(new Set(PASSAGE_REMINDERS.map((entry) => entry.title)).size).toBe(PASSAGE_REMINDERS.length);
    expect(new Set(PASSAGE_REMINDERS.map((entry) => entry.body)).size).toBe(PASSAGE_REMINDERS.length);
  });

  it.each(PASSAGE_REMINDERS.map((entry) => [entry.title, entry] as const))('%s opens the passage it names', (title, entry) => {
    const book = BIBLE_BOOKS.find((candidate) => candidate.id === entry.bookId);
    const [, name, chapter, verse] = /^(.+) (\d+)(?::(\d+))?(?:-\d+)?$/.exec(title) ?? [];
    expect(name === 'Psalm' ? 'Psalms' : name).toBe(book?.name);
    expect(Number(chapter)).toBe(entry.chapter);
    expect(entry.chapter).toBeLessThanOrEqual(book?.chapterCount ?? 0);
    expect(Number(verse ?? 1)).toBe(entry.verse);
    expect(buildNotificationNavigationRoute({ type: DAILY_REMINDER_PASSAGE_TYPE, bookId: entry.bookId, chapter: entry.chapter, verse: entry.verse })).toEqual({
      pathname: '/(tabs)/(bible)/reader',
      params: { bookId: String(entry.bookId), chapter: String(entry.chapter), verse: String(entry.verse) },
    });
  });

  it('keeps the house rules, and names no time of day and no Premium', () => {
    for (const { title, body } of PASSAGE_REMINDERS) {
      expectCopyRules(title);
      expectCopyRules(body);
      expect(body).not.toMatch(/\b(morning|evening|night|tonight|noon|bed|sleep|breakfast|lunch|dinner|premium|renew)\b/i);
    }
  });
});
