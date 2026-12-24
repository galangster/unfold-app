import { companionStarters } from '../companion-starters';

const NOW = Date.parse('2026-12-23T12:00:00Z');
const day = (daysAgo: number, isRead = true) => ({
  isRead,
  readAt: new Date(NOW - daysAgo * 86_400_000).toISOString(),
});
const devotional = (...days: ReturnType<typeof day>[]) => ({ days: days as never[] });
const kinds = (input: Partial<Parameters<typeof companionStarters>[0]>) =>
  companionStarters({ devotionals: [], journalEntries: [], now: NOW, ...input }).map(({ kind }) => kind);

describe('companionStarters', () => {
  it('gives a new reader three things to ask and one to have done, that need no history', () => {
    expect(kinds({})).toEqual(['hard', 'pray', 'passage', 'do']);
  });

  it('names the reading, so the reader sees what they are asking about', () => {
    const [first] = companionStarters({ readingTitle: 'Rest Is Not Quitting', devotionals: [], journalEntries: [], now: NOW });
    expect(first).toEqual({ kind: 'reading', text: 'Walk me through “Rest Is Not Quitting”' });
  });

  it('keeps a long title off the card', () => {
    const [first] = companionStarters({ readingTitle: 'A'.repeat(60), devotionals: [], journalEntries: [], now: NOW });
    expect(first.text).toBe('Walk me through today’s reading');
  });

  it('offers a look back only when there are days to look back on this week', () => {
    expect(kinds({ devotionals: [devotional(day(1))] })).not.toContain('week');
    expect(kinds({ devotionals: [devotional(day(1), day(2, false))] })).not.toContain('week');
    expect(kinds({ devotionals: [devotional(day(9), day(10))] })).not.toContain('week');
    expect(kinds({ devotionals: [devotional(day(1), day(2))] })).toContain('week');
  });

  it('asks about prayers only when one is waiting', () => {
    const prayer = (isAnswered: boolean) => [{ prayerRequests: [{ id: 'p', text: 'Patience', isAnswered, createdAt: '' }] }];
    expect(kinds({ journalEntries: prayer(true) })).not.toContain('prayers');
    expect(kinds({ journalEntries: prayer(false) })).toContain('prayers');
  });

  it('always leaves room for a reader who is having a hard day', () => {
    expect(kinds({
      readingTitle: 'Rest',
      devotionals: [devotional(day(1), day(2))],
      journalEntries: [{ prayerRequests: [{ id: 'p', text: 'Patience', isAnswered: false, createdAt: '' }] }],
    })).toEqual(['reading', 'week', 'hard', 'do']);
  });
});
