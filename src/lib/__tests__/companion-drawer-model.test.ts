import type { Conversation } from '../companion-chat-store';
import {
  buildListItems,
  conversationMatchesTitleQuery,
  drawerOpensOnRelease,
  findMessageExcerpt,
  formatRelativeDate,
  getConversationTitle,
  searchHistory,
  startOfLocalDay,
  startOfLocalDayOffset,
} from '../companion-drawer-model';

function conversation(overrides: Partial<Conversation> & Pick<Conversation, 'id' | 'lastMessageAt'>): Conversation {
  return {
    messages: [{ id: `${overrides.id}-u`, role: 'user', content: 'Hello', timestamp: 1, status: 'sent' }],
    createdAt: 1,
    title: overrides.title ?? overrides.id,
    topicTags: [],
    archived: true,
    ...overrides,
  };
}

describe('formatRelativeDate', () => {
  const now = Date.parse('2026-09-13T15:00:00.000Z');

  it('shows minutes below one hour instead of 0h ago', () => {
    expect(formatRelativeDate(now - 25 * 60_000, now)).toBe('25m ago');
    expect(formatRelativeDate(now - 90_000, now)).toBe('1m ago');
  });
});

describe('a long history', () => {
  const now = new Date(2026, 0, 20, 15).getTime();

  it('has a heading for each month, and names a year that is not this one', () => {
    const at = (id: string, ...date: [number, number, number]) => conversation({ id, lastMessageAt: new Date(...date, 9).getTime() });
    const items = buildListItems([
      at('a', 2026, 0, 4), at('b', 2025, 11, 30), at('c', 2025, 0, 9), at('d', 2025, 11, 2), at('e', 2026, 0, 20),
    ], now);
    expect(items.map((item) => (item.type === 'header' ? item.label : item.conversation.id))).toEqual([
      'Today', 'e', 'Earlier this month', 'a', 'December 2025', 'b', 'd', 'January 2025', 'c',
    ]);
  });

  it('dates a chat from another year with its year', () => {
    expect(formatRelativeDate(new Date(2026, 0, 4, 9).getTime(), now)).toBe('Jan 4');
    expect(formatRelativeDate(new Date(2025, 11, 14, 9).getTime(), now)).toBe('Dec 14, 2025');
  });
});

describe('buildListItems calendar grouping', () => {
  it('groups by latest activity on local calendar days, not createdAt', () => {
    const now = Date.parse('2026-09-13T18:00:00.000-07:00');
    const todayStart = startOfLocalDay(now);
    const weekActivity = todayStart - 2 * 24 * 60 * 60 * 1000;
    const earlierActivity = todayStart - 10 * 24 * 60 * 60 * 1000;

    const items = buildListItems([
      conversation({
        id: 'old-thread',
        title: 'Old thread used today',
        createdAt: earlierActivity,
        lastMessageAt: todayStart + 60_000,
      }),
      conversation({
        id: 'week-thread',
        title: 'This week',
        createdAt: earlierActivity,
        lastMessageAt: weekActivity,
      }),
      conversation({
        id: 'earlier-thread',
        title: 'Earlier',
        createdAt: earlierActivity,
        lastMessageAt: earlierActivity,
      }),
    ], now);

    const labels = items.filter((item) => item.type === 'header').map((item) => item.label);
    expect(labels).toEqual(['Today', 'This week', 'Earlier this month']);
    expect(items.find((item) => item.type === 'conversation' && item.conversation.id === 'old-thread')).toBeTruthy();
    const todayHeader = items.findIndex((item) => item.type === 'header' && item.label === 'Today');
    const todayRow = items[todayHeader + 1];
    expect(todayRow.type === 'conversation' && todayRow.conversation.id).toBe('old-thread');
  });

  it('offsets this-week bounds by local calendar days, not a fixed millisecond span', () => {
    const now = new Date(2026, 10, 3, 15, 0, 0).getTime();
    const sixDaysAgo = new Date(2026, 9, 28, 8, 0, 0).getTime();
    const sevenDaysAgo = new Date(2026, 9, 27, 8, 0, 0).getTime();
    const weekStart = startOfLocalDayOffset(now, -6);

    expect(weekStart).toBe(new Date(2026, 10, 3 - 6).getTime());

    const items = buildListItems([
      conversation({ id: 'week-thread', title: 'Week', lastMessageAt: sixDaysAgo }),
      conversation({ id: 'earlier-thread', title: 'Earlier', lastMessageAt: sevenDaysAgo }),
    ], now);

    const weekHeader = items.findIndex((item) => item.type === 'header' && item.label === 'This week');
    const earlierHeader = items.findIndex((item) => item.type === 'header' && item.label === 'October');
    expect(weekHeader).toBeGreaterThanOrEqual(0);
    expect(earlierHeader).toBeGreaterThan(weekHeader);
    const weekRow = items[weekHeader + 1];
    const earlierRow = items[earlierHeader + 1];
    expect(weekRow.type === 'conversation' && weekRow.conversation.id).toBe('week-thread');
    expect(earlierRow.type === 'conversation' && earlierRow.conversation.id).toBe('earlier-thread');
  });
});

describe('conversationMatchesTitleQuery', () => {
  const prayer = conversation({
    id: 'p1',
    title: 'Prayer for patience',
    lastMessageAt: 1,
  });

  it('matches titles and reports a miss for the no-result state', () => {
    expect(conversationMatchesTitleQuery(prayer, 'patience')).toBe(true);
    expect(conversationMatchesTitleQuery(prayer, 'Elijah')).toBe(false);
  });

  it('searches the full title, not the 60-character display truncation', () => {
    const long = conversation({
      id: 'long',
      title: `${'A'.repeat(70)}hidden-suffix-token`,
      lastMessageAt: 1,
    });
    expect(getConversationTitle(long)).not.toContain('hidden-suffix-token');
    expect(conversationMatchesTitleQuery(long, 'hidden-suffix-token')).toBe(true);
    expect(conversationMatchesTitleQuery(long, 'missing-token')).toBe(false);
  });
});

describe('drawerOpensOnRelease', () => {
  const reach = 300;

  it.each([
    ['a short flick right opens it', 0.1, 900, true],
    ['a short flick left closes it', 0.9, -900, false],
    ['a flick back wins over a long drag', 0.8, -900, false],
    ['a slow drag past halfway opens it', 160 / 300, 0, true],
    ['a slow drag short of halfway goes back', 140 / 300, 0, false],
    ['a moderate speed carries it over the line', 140 / 300, 400, true],
  ])('%s', (_name, shown, velocityX, opens) => {
    expect(drawerOpensOnRelease(shown, velocityX, reach)).toBe(opens);
  });
});

describe('searching inside messages', () => {
  const said = (role: 'user' | 'companion', content: string, extra: object = {}) =>
    ({ id: content.slice(0, 8), role, content, timestamp: 1, status: role === 'user' ? 'sent' : 'complete', ...extra }) as Conversation['messages'][number];
  const work = conversation({
    id: 'work',
    title: 'Feeling unseen',
    lastMessageAt: 2,
    messages: [
      said('user', 'I got passed over at work again and I don’t know what to tell my sister Dana.'),
      said('companion', 'Hagar names God **the One who sees me** in [Genesis 16:13].'),
    ],
  });
  const sleep = conversation({ id: 'sleep', title: 'Trouble at work', lastMessageAt: 1 });
  const rows = (query: string) => searchHistory([work, sleep], query, 10).flatMap((item) =>
    item.type === 'conversation' ? [[item.conversation.id, item.excerpt?.match]] : []);

  it('finds the reader’s own words and the companion’s', () => {
    expect(rows('dana')).toEqual([['work', 'Dana']]);
    expect(rows('genesis 16')).toEqual([['work', 'Genesis 16']]);
    expect(rows('nothing like this')).toEqual([]);
  });

  it('shows an excerpt only when the title does not hold the words', () => {
    expect(rows('work')).toEqual([['work', 'work'], ['sleep', undefined]]);
  });

  it('lists everything, without excerpts, for an empty search', () => {
    expect(rows('  ')).toEqual([['work', undefined], ['sleep', undefined]]);
  });

  it('reads through formatting and either kind of apostrophe', () => {
    expect(findMessageExcerpt(work, 'the one who sees me in')?.match).toBe('the One who sees me in');
    expect(findMessageExcerpt(work, "don't know")?.match).toBe('don’t know');
  });

  it('starts near the match on a whole word', () => {
    expect(findMessageExcerpt(work, 'sister')).toEqual({
      messageId: work.messages[0].id,
      before: '…know what to tell my ',
      match: 'sister',
      after: ' Dana.',
    });
  });

  it('prefers the newest message', () => {
    const twice = conversation({ id: 'twice', lastMessageAt: 1, messages: [said('user', 'Peace first'), said('companion', 'Peace later')] });
    expect(findMessageExcerpt(twice, 'peace')?.after).toBe(' later');
  });

  it('does not search message text for one letter, or the app’s own error line', () => {
    const failed = conversation({ id: 'failed', lastMessageAt: 1, messages: [said('companion', 'Unable to reply.', { status: 'error' })] });
    expect(findMessageExcerpt(work, 'g')).toBeUndefined();
    expect(findMessageExcerpt(failed, 'unable')).toBeUndefined();
  });
});
