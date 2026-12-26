import { CHAT_FOOT, roomForReply } from '@/lib/companion-turn-room';

const page = { page: 600, keyboard: 0, message: 80, between: 0 };

describe('room for a reply', () => {
  it('fills the page together with the message it answers', () => {
    expect(roomForReply(page) + 80 + CHAT_FOOT).toBe(600);
  });

  it('gives up what the keyboard and finished rows take', () => {
    expect(roomForReply({ ...page, keyboard: 250 })).toBe(roomForReply(page) - 250);
    expect(roomForReply({ ...page, between: 120 })).toBe(roomForReply(page) - 120);
  });

  it('leaves most of the page after a very long message', () => {
    expect(roomForReply({ ...page, message: 2000 })).toBe(600 - CHAT_FOOT - 240);
  });

  it('keeps no room before the page is measured, and never less than none', () => {
    expect(roomForReply({ ...page, page: 0 })).toBe(0);
    expect(roomForReply({ ...page, between: 900 })).toBe(0);
  });
});
