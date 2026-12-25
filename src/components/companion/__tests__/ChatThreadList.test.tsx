import React from 'react';
import { Dimensions, FlatList, View } from 'react-native';
import { fireEvent, render } from '@testing-library/react-native';
import { TextCap } from '@/constants/typography';
import { planChatThread, type ThreadItem } from '@/lib/chat-thread';
import type { Conversation } from '@/lib/companion-chat-store';

const mockThreads: { near: readonly [number, number] }[] = [];
jest.mock('@/components/light/ChatThread', () => ({
  ChatThread: (props: { near: readonly [number, number] }) => { mockThreads.push(props); return null; },
}));
jest.mock('../MessageListTopFade', () => ({ MessageListTopFade: () => null }));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ isDark: true, colors: { background: '#000000' } }) }));

import { ChatThreadList } from '../ChatThreadList';

const items: ThreadItem[] = [{ type: 'new' }, ...Array.from({ length: 60 }, (_, index): ThreadItem => ({
  type: 'conversation',
  conversation: { id: `${index}`, title: 'Rest', createdAt: 1, lastMessageAt: 1, topicTags: [], archived: false, messages: [] } as Conversation,
}))];
const renderRow = jest.fn(() => <View />);
const show = (lit = true) => {
  const view = render(
    <ChatThreadList items={items} currentId={null} lit={lit} glides={0} touch={{} as never} renderRow={renderRow} empty={<View />} footer={null} />,
  );
  fireEvent(view.UNSAFE_getAllByType(View).find((part) => part.props.onLayout)!, 'layout', { nativeEvent: { layout: { width: 393, height: 600 } } });
  return view;
};

beforeEach(() => { mockThreads.length = 0; renderRow.mockClear(); });

it('draws the thread where the page is, and works out no row again on the way', () => {
  const view = show();
  const list = view.UNSAFE_getByType(FlatList);
  expect(mockThreads[mockThreads.length - 1].near[0]).toBe(0);
  const { renderItem } = list.props;
  fireEvent.scroll(view.getByTestId('chat-thread'), { nativeEvent: { contentOffset: { x: 0, y: 1500 }, contentSize: { width: 393, height: 4200 }, layoutMeasurement: { width: 393, height: 600 } } });
  expect(mockThreads[mockThreads.length - 1].near[0]).toBe(2);
  expect(view.UNSAFE_getByType(FlatList).props.renderItem).toBe(renderItem);
});

it('gives the list the places of the plan, before a row is drawn', () => {
  const { getItemLayout } = show().UNSAFE_getByType(FlatList).props;
  const plan = planChatThread(items, 393, Math.min(Dimensions.get('window').fontScale, TextCap.app));
  expect(getItemLayout(items, 7)).toMatchObject({ index: 7, length: plan.rows[7].height });
});

it('draws no thread out of sight', () => {
  show(false);
  expect(mockThreads).toHaveLength(0);
});
