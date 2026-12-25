import type { Conversation } from '../companion-chat-store';
import { PIECE, PIECE_LIGHTS, THREAD_ROW, lightsNear, planChatThread, threadPiecesNear, type ThreadItem } from '../chat-thread';

const chat = (id: string, title = 'Rest', excerpt = false): ThreadItem => ({
  type: 'conversation',
  conversation: { id, title, createdAt: 1, lastMessageAt: 1, topicTags: [], archived: false, messages: [] } as Conversation,
  ...(excerpt ? { excerpt: { messageId: 'm', before: '', match: 'rest', after: '' } } : {}),
});
const many = (count: number): ThreadItem[] => [{ type: 'new' }, { type: 'header', label: 'Today' }, ...Array.from({ length: count }, (_, index) => chat(`${index}`))];

it('lays the rows end to end, with a light in the middle of a new chat and of every chat', () => {
  const plan = planChatThread([{ type: 'new' }, { type: 'header', label: 'Today' }, chat('a'), chat('b')], 393, 1);
  plan.rows.forEach((row, index) => expect(row.top).toBe(index === 0 ? 0 : plan.rows[index - 1].top + plan.rows[index - 1].height));
  const last = plan.rows[3];
  expect(plan.height).toBe(last.top + last.height);
  expect(plan.sun).toBe(plan.rows[0].height / 2);
  expect(plan.lights).toEqual([2, 3].map((index) => ({ id: index === 2 ? 'a' : 'b', y: plan.rows[index].top + plan.rows[index].height / 2 })));
});

it('has no light for a new chat in a search', () => {
  expect(planChatThread([chat('a')], 393, 1).sun).toBeNull();
});

it('gives a long title a second line, sooner in a narrow list and with large text', () => {
  const lines = (title: string, width: number, scale: number) =>
    Math.round((planChatThread([chat('a', title)], width, scale).height / scale - THREAD_ROW.chat) / THREAD_ROW.titleLine);
  const title = 'Forgiving someone who is not sorry';
  expect(lines(title, 393, 1)).toBe(1);
  expect(lines(title, 320, 1)).toBe(2);
  expect(lines(title, 393, 1.4)).toBe(2);
});

it('makes room for the words a search found, and for the reader’s text size but never less than usual', () => {
  const height = (excerpt: boolean, scale: number) => planChatThread([chat('a', 'Rest', excerpt)], 393, scale).height;
  expect(height(true, 1) - height(false, 1)).toBe(THREAD_ROW.excerpt);
  expect(height(false, 1.5)).toBe(Math.round(height(false, 1) * 1.5));
  expect(height(false, 0.8)).toBe(height(false, 1));
});

it('tells each piece its own lights and the next one each way, and never more than its shader counts', () => {
  const plan = planChatThread(many(60), 393, 1);
  const all = [plan.sun as number, ...plan.lights.map((light) => light.y)];
  for (let top = 0; top < plan.height; top += PIECE) {
    const lights = lightsNear(plan, top);
    expect(lights.length).toBeLessThanOrEqual(PIECE_LIGHTS);
    const first = all.indexOf(lights[0]);
    expect(lights).toEqual(all.slice(first, first + lights.length));
    if (first > 0) expect(lights[0]).toBeLessThan(top);
    if (first + lights.length < all.length) expect(lights[lights.length - 1]).toBeGreaterThanOrEqual(top + PIECE);
  }
});

it('draws the pieces on the page and a little past it', () => {
  expect(threadPiecesNear(0, 640, 3000)).toEqual([0, 1]);
  expect(threadPiecesNear(1200, 640, 3000)).toEqual([2, 4]);
  expect(threadPiecesNear(9000, 640, 3000)).toEqual([6, 6]);
  expect(threadPiecesNear(0, 640, 0)).toEqual([0, 0]);
});
