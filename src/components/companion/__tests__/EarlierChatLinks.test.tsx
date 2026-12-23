import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';
import { useCompanionChatStore } from '@/lib/companion-chat-store';
import { EarlierChatLinks } from '../EarlierChatLinks';

jest.mock('@/components/icons', () => ({ ClockCounterClockwiseIcon: () => null }));
jest.mock('@/components/ui/PressScale', () => {
  const { Pressable } = jest.requireActual('react-native');
  return { PressScale: Pressable };
});
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ colors: { textMuted: '#666666' } }) }));
jest.mock('@/lib/companion-chat-store', () => {
  const { create } = jest.requireActual('zustand');
  return { useCompanionChatStore: create(() => ({ conversations: [] })) };
});

const chat = { conversationId: 'c1', at: Date.now() - 1000 };
const setChats = (ids: string[]) =>
  act(() => useCompanionChatStore.setState({ conversations: ids.map((id) => ({ id })) } as never));

it('opens the chat it names', () => {
  setChats(['c1']);
  const onOpen = jest.fn();
  const tree = render(<EarlierChatLinks chats={[chat, { conversationId: 'gone', at: 1 }]} onOpen={onOpen} />);
  expect(tree.getAllByRole('button')).toHaveLength(1);
  fireEvent.press(tree.getByRole('button'));
  expect(onOpen).toHaveBeenCalledWith(chat);
});

it('stops naming a chat once the reader deletes it', () => {
  setChats(['c1']);
  const tree = render(<EarlierChatLinks chats={[chat]} onOpen={jest.fn()} />);
  setChats([]);
  expect(tree.queryByRole('button')).toBeNull();
});
