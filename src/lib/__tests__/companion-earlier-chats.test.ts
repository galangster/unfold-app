import { earlierChatLabel, readEarlierChats } from '../companion-earlier-chats';

const NOW = new Date(2026, 11, 23, 12).getTime();
const day = (n: number) => new Date(2026, 11, n, 9).getTime();

describe('readEarlierChats', () => {
  it('keeps what is well formed, and at most four', () => {
    expect(readEarlierChats([{ id: 'a', at: 5 }, null, { id: '', at: 1 }, { id: 'b' }, { id: 'c', at: '7' }])).toEqual([
      { conversationId: 'a', at: 5 },
    ]);
    expect(readEarlierChats(Array.from({ length: 9 }, (_, i) => ({ id: `c${i}`, at: i })))).toHaveLength(4);
  });

  it('is nothing when no chat was looked at', () => {
    expect(readEarlierChats(undefined)).toBeUndefined();
    expect(readEarlierChats([])).toBeUndefined();
    expect(readEarlierChats([{}])).toBeUndefined();
  });
});

it('names the day, today included', () => {
  expect(earlierChatLabel(day(23), NOW)).toBe('Looked back at your chat from today');
  expect(earlierChatLabel(day(22), NOW)).toBe('Looked back at your chat from yesterday');
  expect(earlierChatLabel(day(20), NOW)).toBe('Looked back at your chat from Sunday');
  expect(earlierChatLabel(day(3), NOW)).toBe('Looked back at your chat from December 3');
});
