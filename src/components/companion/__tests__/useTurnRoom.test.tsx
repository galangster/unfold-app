import React from 'react';
import { Keyboard } from 'react-native';
import type { CompanionMessage } from '@/lib/companion-chat-store';
import { CHAT_FOOT } from '@/lib/companion-turn-room';
import { useTurnRoom } from '../useTurnRoom';

const renderer = require('react-test-renderer');
const { act } = renderer;

const PAGE = 600;
const FOOT = 80;
/** The window in Jest. */
const WINDOW = 1334;

const message = (id: string, role: 'user' | 'companion', timestamp: number): CompanionMessage =>
  ({ id, role, timestamp, content: id, status: 'complete', suggestions: [] }) as CompanionMessage;
const before = [message('old question', 'user', 10), message('old answer', 'companion', 20)];
const question = message('question', 'user', 100);
const answer = message('answer', 'companion', 101);

function setup(messages: CompanionMessage[], conversationId: string | null = 'chat') {
  const heard = new Map<string, (event: unknown) => void>();
  jest.spyOn(Keyboard, 'addListener').mockImplementation(((name: string, listener: (event: unknown) => void) => {
    heard.set(name, listener);
    return { remove: () => heard.delete(name) };
  }) as never);
  let turn!: ReturnType<typeof useTurnRoom>;
  let props = { messages, conversationId, writing: false, foot: FOOT };
  function Harness(given: typeof props) {
    turn = useTurnRoom(given);
    return null;
  }
  let tree: { update: (element: React.ReactElement) => void };
  act(() => { tree = renderer.create(<Harness {...props} />); });
  const page = (height: number) => act(() => turn.onPageLayout({ nativeEvent: { layout: { height } } } as never));
  page(PAGE);
  return {
    now: () => turn,
    page,
    show: (next: Partial<typeof props>) => act(() => { props = { ...props, ...next }; tree.update(<Harness {...props} />); }),
    say: (at: number, next: Partial<typeof props>) => act(() => {
      turn.markSaid(at);
      props = { ...props, ...next };
      tree.update(<Harness {...props} />);
    }),
    row: (id: string, height: number) => act(() => turn.onRowHeight(id, height)),
    keyboard: (screenY: number | null) => act(() => {
      if (screenY === null) heard.get('keyboardWillHide')!({});
      else heard.get('keyboardWillShow')!({ endCoordinates: { screenY } });
    }),
    moveFrame: () => heard.has('keyboardWillChangeFrame'),
  };
}

afterEach(() => jest.restoreAllMocks());

describe('useTurnRoom', () => {
  it('leaves a chat that is only read at its end', () => {
    const chat = setup([...before, question, answer]);
    expect(chat.now().sentId).toBeNull();
    expect(chat.now().room).toBe(0);
  });

  it('gives a sent message the whole page, then shares it with what answers', () => {
    const chat = setup(before);
    chat.say(100, { messages: [...before, question] });
    expect(chat.now().sentId).toBe('question');
    expect(chat.now().room).toBe(PAGE - CHAT_FOOT);
    chat.row('question', 80);
    chat.show({ messages: [...before, question, answer] });
    expect(chat.now().room).toBe(PAGE - CHAT_FOOT - 80);
  });

  it('gives a card under the reply the room that was left, so the page keeps its height', () => {
    const chat = setup(before);
    chat.say(100, { messages: [...before, question, answer] });
    chat.row('question', 80);
    chat.row('answer', 150);
    const room = chat.now().room;
    chat.show({ messages: [...before, question, answer, message('card', 'companion', 102)] });
    expect(chat.now().room + 150).toBe(room);
  });

  it('knows when a reply is past its room', () => {
    const chat = setup(before);
    chat.say(100, { messages: [...before, question, answer] });
    chat.row('question', 80);
    const { room } = chat.now();
    chat.row('answer', room);
    expect(chat.now().overflow).toBe(0);
    chat.row('answer', room + 60);
    expect(chat.now()).toMatchObject({ overflow: 60, room });
  });

  it('follows the keyboard, but not one that floats or isn’t there', () => {
    const chat = setup(before);
    chat.say(100, { messages: [...before, question, answer] });
    const { room } = chat.now();
    chat.keyboard(WINDOW - 380);
    expect(chat.now().room).toBe(room - (380 - FOOT));
    // The page has made way for it by now, which must not count twice.
    chat.page(PAGE - (380 - FOOT));
    expect(chat.now().room).toBe(room - (380 - FOOT));
    chat.keyboard(null);
    expect(chat.now().room).toBe(room);
    chat.keyboard(0);
    expect(chat.now().room).toBe(room);
    expect(chat.moveFrame()).toBe(false);
  });

  it('waits while the reader writes and the field grows', () => {
    const chat = setup(before);
    chat.say(100, { messages: [...before, question, answer] });
    const { room } = chat.now();
    chat.show({ writing: true });
    chat.page(PAGE - 60);
    expect(chat.now().room).toBe(room);
  });

  it('makes way for a reading that is heard, also one that begins or ends while the reader writes', () => {
    const chat = setup(before);
    chat.say(100, { messages: [...before, question, answer] });
    const { room } = chat.now();
    chat.show({ writing: true });
    chat.show({ foot: FOOT + 70 });
    expect(chat.now().room).toBe(room - 70);
    chat.page(PAGE - 70);
    chat.show({ writing: false });
    expect(chat.now().room).toBe(room - 70);
    chat.show({ foot: FOOT });
    expect(chat.now().room).toBe(room);
    // The page has the room back by now, which must not count twice.
    chat.page(PAGE);
    expect(chat.now().room).toBe(room);
  });

  it('keeps the first message of an empty chat, which gives the chat its id', () => {
    const chat = setup([], null);
    chat.say(100, { messages: [question, answer], conversationId: 'new' });
    expect(chat.now().sentId).toBe('question');
  });

  it('opens a chat at its end when the reader comes back to it', () => {
    const talk = [question, answer];
    const chat = setup([], null);
    chat.say(100, { messages: talk, conversationId: 'new' });
    chat.show({ messages: before, conversationId: 'other' });
    expect(chat.now().sentId).toBeNull();
    chat.show({ messages: talk, conversationId: 'new' });
    expect(chat.now().sentId).toBeNull();
  });

  it('does not move the page for a message from another device', () => {
    const chat = setup(before);
    chat.show({ messages: [...before, question] });
    expect(chat.now().sentId).toBeNull();
    chat.say(100, { messages: [...before, question, answer] });
    chat.show({ messages: [...before, question, answer, message('elsewhere', 'user', 500)] });
    expect(chat.now().sentId).toBe('question');
  });
});
