/* eslint-disable import/first */
import React from 'react';
import { TextInput } from 'react-native';

const renderer = require('react-test-renderer');
const { act } = renderer;

jest.mock('@/lib/mmkv-storage', () => ({
  mmkvStorage: { getItem: jest.fn(() => null), setItem: jest.fn(), removeItem: jest.fn() },
}));
jest.mock('@/lib/api-config', () => ({
  PRIMARY_BACKEND_URL: 'https://backend.test',
  getAuthHeaders: jest.fn(async () => ({ 'Content-Type': 'application/json' })),
}));
jest.mock('@/lib/device-credential');
jest.mock('@/lib/personal-data-sync-records', () => ({
  ...jest.requireActual('@/lib/personal-data-sync-records'),
  enqueuePersonalDataSyncChange: jest.fn(),
}));
jest.mock('expo-haptics', () => ({ impactAsync: jest.fn(), ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' } }));
jest.mock('phosphor-react-native', () => ({ ArrowUpIcon: () => null, StopIcon: () => null, MicrophoneIcon: () => null }));
let mockVoiceProps: { onChangeText: (text: string) => void } | null = null;
jest.mock('@/components/VoiceInputBar', () => {
  const { createElement } = jest.requireActual('react');
  return {
    VoiceInputBar: (props: { onChangeText: (text: string) => void }) => {
      mockVoiceProps = props;
      return createElement('VoiceInputBar');
    },
  };
});
jest.mock('@/components/ui', () => ({ alpha: (color: string) => color }));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ isDark: false, colors: { accent: '#D4AF37', background: '#FFF', inputBackground: '#FFF', border: '#DDD', text: '#111', textHint: '#777', textMuted: '#666', error: '#F00', buttonBackground: '#F4F4F4' } }) }));
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ reducedMotion: false }) }));
jest.mock('react-native-reanimated', () => {
  const { View } = require('react-native');
  return {
    __esModule: true,
    default: { View },
    Easing: { bezier: () => (value: number) => value, cubic: 'cubic', in: () => 'in', inOut: () => 'inOut', out: () => 'out' },
    useAnimatedStyle: (factory: () => unknown) => factory(),
    useSharedValue: (value: unknown) => ({ value }),
    withTiming: (value: unknown, _config?: unknown, callback?: () => void) => {
      callback?.();
      return value;
    },
  };
});

import { CompanionInput } from '../CompanionInput';
import { beginQuestionAbout, forgetPassageAskedAbout, usePassageAskedAbout } from '@/lib/ask-companion';
import { clearCompanionDrafts, markCompanionDraftEmptied } from '@/lib/companion-drafts';
import { useCompanionChatStore, type CompanionMessage } from '@/lib/companion-chat-store';

let messageCount = 0;
function userMessage(content: string): CompanionMessage {
  messageCount += 1;
  return { id: `message-${messageCount}`, role: 'user', content, timestamp: messageCount, status: 'sent' };
}

// The production send order (useCompanionChat.sendMessage), which starter cards
// use too: start a conversation when none is active, then add the message.
function send(text: string) {
  const state = useCompanionChatStore.getState();
  if (!state.conversations.some((conversation) => conversation.id === state.activeConversationId)) state.startNewConversation();
  useCompanionChatStore.getState().addMessage(userMessage(text));
}

// The Ask screen refuses a send, for example of a draft over the length limit.
let refuseSends = false;

// The Ask screen's wiring: the composer follows the store's active conversation.
function Composer() {
  const conversationId = useCompanionChatStore((state) => state.activeConversationId);
  const empty = useCompanionChatStore((state) => !state.conversations.find((c) => c.id === state.activeConversationId)?.messages.length);
  const passage = usePassageAskedAbout(conversationId);
  return (
    <CompanionInput
      conversationId={conversationId}
      passageReference={empty ? passage?.reference : undefined}
      onSend={(text) => {
        if (refuseSends) return false;
        send(text);
        return true;
      }}
      onStop={jest.fn()}
      isStreaming={false}
    />
  );
}

describe('CompanionInput with the chat store', () => {
  let tree: any;
  const store = () => useCompanionChatStore.getState();
  const shownText = () => tree.root.findByType(TextInput).props.value;
  const type = (text: string) => act(() => tree.root.findByType(TextInput).props.onChangeText(text));
  const run = (action: () => void) => act(() => action());
  const isRecording = () => tree.root.findAllByType('VoiceInputBar').length > 0;
  const pressMic = () => act(() => {
    tree.root.findByProps({ accessibilityLabel: 'Voice input' }).props.onPress();
  });

  const pressSend = () => act(() => {
    tree.root.findByProps({ accessibilityLabel: 'Send message' }).props.onPress();
  });

  beforeEach(() => {
    clearCompanionDrafts();
    mockVoiceProps = null;
    refuseSends = false;
    useCompanionChatStore.setState({ conversations: [], activeConversationId: null });
    act(() => {
      tree = renderer.create(<Composer />);
    });
  });

  afterEach(() => {
    act(() => tree.unmount());
  });

  it('keeps text typed with no conversation in the conversation a starter card creates', () => {
    type("Pray for Sam's surgery");
    run(() => send('Help me pray'));
    const created = store().activeConversationId!;
    expect(shownText()).toBe("Pray for Sam's surgery");

    run(() => store().startNewConversation());
    expect(shownText()).toBe('');
    run(() => store().setActiveConversation(created));
    expect(shownText()).toBe("Pray for Sam's surgery");
  });

  it('leaves nothing behind when the composer itself sends the first message', () => {
    type('Hello');
    pressSend();
    const created = store().activeConversationId!;
    expect(shownText()).toBe('');

    run(() => store().startNewConversation());
    expect(shownText()).toBe('');
    run(() => store().setActiveConversation(created));
    expect(shownText()).toBe('');
  });

  it('keeps a new chat\'s text for the next new chat when the reader opens another conversation', () => {
    run(() => send('First'));
    const established = store().activeConversationId!;
    run(() => store().startNewConversation());
    type('Half a thought');

    run(() => store().setActiveConversation(established));
    expect(shownText()).toBe('');
    run(() => store().startNewConversation());
    expect(shownText()).toBe('Half a thought');
  });

  it('carries a new chat\'s text into the next new chat', () => {
    run(() => store().startNewConversation());
    type('Half a thought');

    run(() => store().startNewConversation());
    expect(shownText()).toBe('Half a thought');
  });

  it('never moves an established conversation\'s text to a new chat', () => {
    run(() => send('First'));
    const established = store().activeConversationId!;
    type('For this conversation');

    run(() => store().startNewConversation());
    expect(shownText()).toBe('');
    run(() => store().setActiveConversation(established));
    expect(shownText()).toBe('For this conversation');
  });

  // A pull from another device removes every message of a conversation and keeps it.
  function pullEmpties(conversationId: string) {
    run(() => {
      useCompanionChatStore.setState((state) => ({
        conversations: state.conversations.map((conversation) => (
          conversation.id === conversationId ? { ...conversation, messages: [] } : conversation
        )),
      }));
      markCompanionDraftEmptied(conversationId);
    });
  }

  // The reader has unsent text in a conversation. A pull empties the
  // conversation, and then the screen refuses to send the text.
  function refuseSendAfterPull() {
    run(() => send('First'));
    const emptied = store().activeConversationId!;
    type('Meant for that conversation');
    pullEmpties(emptied);
    refuseSends = true;
    pressSend();
  }

  it('keeps the text found at a pull out of the next new chat after a refused send', () => {
    refuseSendAfterPull();
    expect(shownText()).toBe('Meant for that conversation');

    run(() => store().startNewConversation());
    expect(shownText()).toBe('');
  });

  it('moves the text to the next new chat when the reader changes it after a refused send', () => {
    refuseSendAfterPull();

    type('Meant for that conversation, and more');
    run(() => store().startNewConversation());
    expect(shownText()).toBe('Meant for that conversation, and more');
  });

  it('keeps a recording going when a starter card creates the conversation', () => {
    pressMic();
    expect(isRecording()).toBe(true);

    run(() => send('Help me pray'));
    expect(isRecording()).toBe(true);
    act(() => mockVoiceProps!.onChangeText('Words spoken before the tap'));
    expect(shownText()).toBe('Words spoken before the tap');

    const created = store().activeConversationId!;
    run(() => store().startNewConversation());
    run(() => store().setActiveConversation(created));
    expect(shownText()).toBe('Words spoken before the tap');
  });

  it('lets no late result of an earlier recording end a new one', () => {
    run(() => send('First conversation'));
    const first = store().activeConversationId!;
    run(() => store().startNewConversation());
    run(() => send('Second conversation'));
    const second = store().activeConversationId!;
    run(() => store().setActiveConversation(first));

    // Accepted in the first conversation, the words wait out the voice bar's flush.
    pressMic();
    const lateResultOfFirst = mockVoiceProps!.onChangeText;
    run(() => store().setActiveConversation(second));
    pressMic();
    act(() => lateResultOfFirst('Words for the first conversation'));
    expect(isRecording()).toBe(true);

    act(() => mockVoiceProps!.onChangeText('Words for the second conversation'));
    expect(shownText()).toBe('Words for the second conversation');
    run(() => store().setActiveConversation(first));
    expect(shownText()).toBe('');
  });

  it('opens a passage in a new chat, keeps unsent words, and sends them with the reference', () => {
    const passage = (reference: string) => ({ reference, text: 'How long, Yahweh?', translation: 'web' });
    const conversations = () => useCompanionChatStore.getState().conversations;
    act(() => send('Good morning'));
    const before = store().activeConversationId;
    run(() => beginQuestionAbout(passage('Psalm 13:1-2'), '(bible)'));
    expect(store().activeConversationId).not.toBe(before);
    expect(conversations()).toHaveLength(2);
    // Nothing to send until the reader asks something.
    expect(shownText()).toBe('');
    expect(tree.root.findByProps({ accessibilityLabel: 'Send message' }).props.disabled).toBe(true);
    expect(tree.root.findByType(TextInput).props.placeholder).toBe('Ask about Psalm 13:1-2');

    // Another passage takes its place, and the words stay.
    type('who is he talking to?');
    run(() => beginQuestionAbout(passage('John 3:17'), '(today)'));
    expect(conversations()).toHaveLength(2);
    expect(shownText()).toBe('who is he talking to?');
    pressSend();
    const active = conversations().find((conversation) => conversation.id === store().activeConversationId);
    expect(active?.messages[0].content).toBe('About John 3:17: who is he talking to?');
    expect(shownText()).toBe('');
  });

  it('sends only the words once the passage is taken away or left behind', () => {
    const passage = { reference: 'John 3:17', text: 'For God', translation: 'BSB' };
    run(() => beginQuestionAbout(passage, '(today)'));
    type('Good evening');
    run(() => forgetPassageAskedAbout());
    expect(shownText()).toBe('Good evening');
    pressSend();
    expect(store().conversations.flatMap((conversation) => conversation.messages).map((message) => message.content)).toEqual(['Good evening']);

    run(() => beginQuestionAbout(passage, '(today)'));
    run(() => store().startNewConversation());
    expect(tree.root.findByType(TextInput).props.placeholder).not.toContain('John');
  });
});
