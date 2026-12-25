/* eslint-disable import/first */
import React from 'react';
import { Keyboard, Linking, StyleSheet } from 'react-native';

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
jest.mock('@/lib/bug-logger', () => ({ logBugEvent: jest.fn(), logBugError: jest.fn() }));
jest.mock('@/lib/personal-data-sync-records', () => ({
  ...jest.requireActual('@/lib/personal-data-sync-records'),
  enqueuePersonalDataSyncChange: jest.fn(),
}));
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(),
  notificationAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning' },
  selectionAsync: jest.fn(),
}));
jest.mock('@/components/icons', () => ({
  DotsThreeIcon: () => null,
  MagnifyingGlassIcon: () => null,
  CaretLeftIcon: () => null,
  XIcon: () => null,
}));
jest.mock('@/components/ui/Sheet', () => ({
  Sheet: ({ visible, onClose, children }: { visible: boolean; onClose: () => void; children: React.ReactNode | ((dismiss: () => void) => React.ReactNode) }) =>
    visible ? (typeof children === 'function' ? children(onClose) : children) : null,
}));
jest.mock('@/components/ui/Input', () => {
  const { TextInput, TouchableOpacity } = require('react-native');
  return {
    Input: ({ clearable, clearLabel, icon, wrapperStyle, ...field }: any) => (
      <>
        <TextInput {...field} />
        {clearable && field.value ? (
          <TouchableOpacity accessibilityLabel={clearLabel} onPress={() => field.onChangeText('')} />
        ) : null}
      </>
    ),
  };
});
jest.mock('@/components/ui/PressScale', () => ({ PressScale: require('react-native').TouchableOpacity }));
jest.mock('@/components/ui/Button', () => ({ Button: require('react-native').TouchableOpacity }));
jest.mock('@/components/ui', () => ({ alpha: (color: string) => color }));
jest.mock('../CompanionLookOptions', () => ({ CompanionLookOptions: () => null }));
jest.mock('@/lib/theme', () => ({
  useTheme: () => ({
    isDark: false,
    colors: {
      accent: '#D4AF37',
      background: '#FFF',
      backgroundElevated: '#FAFAFA',
      inputBackground: '#FFF',
      border: '#DDD',
      text: '#111',
      textMuted: '#666',
      error: '#F00',
    },
  }),
}));
const mockInsets = { top: 24, right: 0, bottom: 20, left: 0 };
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => mockInsets,
}));
const mockPan: Record<string, any> = {};
jest.mock('react-native-gesture-handler', () => ({
  Gesture: { Pan: () => new Proxy({}, { get: (_, name: string) => function (this: unknown, ...given: unknown[]) { mockPan[name] = given[0]; return this; } }) },
  TouchableOpacity: require('react-native').TouchableOpacity,
}));
const mockReactions: (() => void)[] = [];
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ reducedMotion: true }) }));
jest.mock('react-native-reanimated', () => {
  const { View } = require('react-native');
  return {
    __esModule: true,
    default: { View },
    Easing: { bezier: () => (value: number) => value, out: (fn: unknown) => fn, in: (fn: unknown) => fn, inOut: (fn: unknown) => fn, cubic: 'cubic' },
    runOnJS: (fn: unknown) => fn,
    useAnimatedReaction: (watch: () => unknown, act: (now: unknown, before: unknown) => void) => { mockReactions.push(() => act(watch(), undefined)); },
    useAnimatedStyle: (factory: () => unknown) => factory(),
    useReducedMotion: () => true,
    useSharedValue: (value: unknown) => ({ value }),
    withTiming: (value: unknown) => value,
  };
});

import { CompanionDrawer, useDrawerGesture } from '../CompanionDrawer';
import { ChatThreadList } from '../ChatThreadList';
import { readCompanionDraft, writeCompanionDraft } from '@/lib/companion-drafts';
import { useUnfoldStore } from '@/lib/store';
import { useCompanionChatStore, type Conversation } from '@/lib/companion-chat-store';

function conversation(id: string, title: string): Conversation {
  const now = Date.now();
  return {
    id,
    title,
    createdAt: now,
    lastMessageAt: now,
    topicTags: [],
    archived: false,
    messages: [{ id: `${id}-m`, role: 'user', content: title, timestamp: now, status: 'sent' }],
  };
}

type DrawerProps = React.ComponentProps<typeof CompanionDrawer>;

const mounted: any[] = [];

function renderDrawer(props: Partial<DrawerProps> = {}) {
  const handlers = {
    onOpen: jest.fn(),
    onClose: jest.fn(),
    onNewChat: jest.fn(),
    onWillSwitchConversation: jest.fn(),
  };
  let tree: any;
  act(() => {
    tree = renderer.create(
      <CompanionDrawer shown={{ value: 0 } as never} isOpen={false} {...handlers} {...props} />,
    );
  });
  mounted.push(tree);
  return { tree, handlers };
}

function byTestId(tree: any, testID: string) {
  return tree.root.findAll((node: any) => node.props.testID === testID && typeof node.type === 'string');
}

function hasControl(tree: any, label: string) {
  return tree.root.findAll((node: any) => node.props.accessibilityLabel === label && node.props.onPress).length > 0;
}

function hasText(tree: any, text: string) {
  return tree.root.findAll((node: any) => node.props.children === text).length > 0;
}

describe('CompanionDrawer docked mode', () => {
  beforeEach(() => {
    act(() => {
      useCompanionChatStore.setState({
        conversations: [conversation('a', 'Morning psalm'), conversation('b', 'Anxious week')],
        activeConversationId: 'a',
      });
    });
  });

  afterEach(() => {
    act(() => {
      mounted.splice(0).forEach((tree) => tree.unmount());
    });
    jest.restoreAllMocks();
  });

  it('renders the history list without the page, close control, or modal flag', () => {
    const { tree } = renderDrawer({ docked: true });

    expect(byTestId(tree, 'companion-history-docked')).toHaveLength(1);
    expect(byTestId(tree, 'companion-history-page')).toHaveLength(0);
    expect(hasText(tree, 'Morning psalm')).toBe(true);
    expect(hasText(tree, 'Anxious week')).toBe(true);
    expect(hasControl(tree, 'Close history')).toBe(false);
    expect(hasControl(tree, 'Start new chat')).toBe(true);
    expect(tree.root.findAll((node: any) => node.props.accessibilityViewIsModal === true)).toHaveLength(0);
    expect(tree.root.findAll((node: any) => node.props.accessibilityElementsHidden === true)).toHaveLength(0);
  });

  it('covers the conversation in a compact window, with its close control and modal flag', () => {
    const { tree } = renderDrawer({ isOpen: true });

    expect(byTestId(tree, 'companion-history-docked')).toHaveLength(0);
    expect(byTestId(tree, 'companion-history-page')).toHaveLength(1);
    expect(hasControl(tree, 'Close history')).toBe(true);
    expect(tree.root.findAll((node: any) => node.props.accessibilityViewIsModal === true).length).toBeGreaterThan(0);
  });

  it.each([{ docked: true }, { isOpen: true }])('opens the crisis lines and AI notice from the history (%p)', (props) => {
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    openURL.mockClear();
    const { tree } = renderDrawer(props);
    const press = (key: string, value: string) =>
      act(() => {
        tree.root.findAll((node: any) => node.props[key] === value && node.props.onPress)[0].props.onPress();
      });
    expect(byTestId(tree, 'companion-help-sheet')).toHaveLength(0);

    press('testID', 'companion-help-row');
    expect(byTestId(tree, 'companion-help-sheet')).toHaveLength(1);
    const shown = tree.root
      .findAll((node: any) => typeof node.props.children === 'string')
      .map((node: any) => node.props.children)
      .join(' ');
    expect(shown).toContain('Your companion is AI, not a person.');

    press('label', 'Call or text 988');
    press('label', 'Text HOME to 741741');
    press('label', 'Domestic violence: 1-800-799-7233');
    press('label', 'Sexual assault: 1-800-656-4673');
    press('label', 'Child abuse: 1-800-422-4453');
    expect(openURL.mock.calls.map(([url]) => url)).toEqual(['tel:988', 'sms:741741&body=HOME', 'tel:18007997233', 'tel:18006564673', 'tel:18004224453']);
  });

  it('leaves how the companion talks out of search results', () => {
    const { tree } = renderDrawer({ docked: true, initialSearchQuery: 'zzz' });
    expect(byTestId(tree, 'companion-talk-row')).toHaveLength(0);
    expect(byTestId(tree, 'companion-help-row').length).toBeGreaterThan(0);
  });

  it('shows how the companion talks at the foot of the history, and changes it there', () => {
    act(() => useUnfoldStore.setState({ user: { companionName: 'Theo' } as never }));
    const { tree } = renderDrawer({ docked: true });
    const row = () => tree.root.findAll((node: any) => node.props.testID === 'companion-talk-row' && node.props.onPress)[0];
    expect(row().props.accessibilityLabel).toBe('How Theo talks');
    expect(row().props.accessibilityValue).toEqual({ text: 'Gentle' });
    expect(byTestId(tree, 'companion-talk-sheet')).toHaveLength(0);

    act(() => row().props.onPress());
    expect(byTestId(tree, 'companion-talk-sheet')).toHaveLength(1);
    act(() => {
      tree.root
        .findAll((node: any) => node.props.accessibilityRole === 'radio' && String(node.props.accessibilityLabel).startsWith('Encouraging,') && node.props.onPress)[0]
        .props.onPress();
    });
    expect(useUnfoldStore.getState().user?.companionPersonality).toBe('encouraging');
    expect(row().props.accessibilityValue).toEqual({ text: 'Encouraging' });
    // Still open, so the choices can be compared.
    expect(byTestId(tree, 'companion-talk-sheet')).toHaveLength(1);
    act(() => useUnfoldStore.setState({ user: null }));
  });

  it('renames and deletes a chat with the shared buttons, and holds Save until there is a title', () => {
    const { tree } = renderDrawer({ docked: true });
    const find = (key: string, value: string) =>
      tree.root.findAll((node: any) => node.props[key] === value && node.props.onPress)[0];
    const press = (label: string) => act(() => find('accessibilityLabel', label).props.onPress());
    const type = (text: string) =>
      act(() => {
        tree.root
          .findAll((node: any) => node.props.accessibilityLabel === 'Chat title' && node.props.onChangeText)[0]
          .props.onChangeText(text);
      });

    press('Chat options for Morning psalm');
    press('Rename chat');
    type('  ');
    expect(find('accessibilityLabel', 'Save chat title').props.disabled).toBe(true);
    type('Psalm at dawn');
    press('Save chat title');
    expect(useCompanionChatStore.getState().conversations.find((c) => c.id === 'a')?.title).toBe('Psalm at dawn');

    press('Chat options for Psalm at dawn');
    press('Delete chat');
    press('Confirm delete chat');
    expect(useCompanionChatStore.getState().conversations.map((c) => c.id)).toEqual(['b']);
  });

  describe('after a delete', () => {
    const controls = (tree: any) => (label: string) => act(() => {
      tree.root.findAll((node: any) => node.props.accessibilityLabel === label && node.props.onPress)[0].props.onPress();
    });
    const remove = (press: (label: string) => void, title: string) => {
      press(`Chat options for ${title}`);
      press('Delete chat');
      press('Confirm delete chat');
    };
    const ids = () => useCompanionChatStore.getState().conversations.map((c) => c.id).sort();

    it('undo brings the chat back, open again, with its unsent words', () => {
      writeCompanionDraft('a', 'Half a thought');
      const { tree } = renderDrawer({ docked: true });
      const press = controls(tree);
      remove(press, 'Morning psalm');
      expect(ids()).toEqual(['b']);
      expect(hasText(tree, 'Chat deleted')).toBe(true);

      press('Undo');
      expect(ids()).toEqual(['a', 'b']);
      expect(useCompanionChatStore.getState().activeConversationId).toBe('a');
      expect(readCompanionDraft('a')).toBe('Half a thought');
      expect(hasControl(tree, 'Undo')).toBe(false);
      writeCompanionDraft('a', '');
    });

    it('undo brings back every chat deleted in a row, and not over the open one', () => {
      act(() => useCompanionChatStore.setState({
        conversations: [conversation('a', 'Morning psalm'), conversation('b', 'Anxious week'), conversation('c', 'Rest')],
        activeConversationId: 'a',
      }));
      const { tree } = renderDrawer({ docked: true });
      const press = controls(tree);
      remove(press, 'Morning psalm');
      act(() => useCompanionChatStore.getState().setActiveConversation('c'));
      remove(press, 'Anxious week');
      expect(hasText(tree, '2 chats deleted')).toBe(true);
      press('Undo');
      expect(ids()).toEqual(['a', 'b', 'c']);
      expect(useCompanionChatStore.getState().activeConversationId).toBe('c');
    });

    it('stops offering undo after five seconds', () => {
      jest.useFakeTimers();
      const { tree } = renderDrawer({ docked: true });
      remove(controls(tree), 'Anxious week');
      act(() => jest.advanceTimersByTime(4900));
      expect(hasControl(tree, 'Undo')).toBe(true);
      act(() => jest.advanceTimersByTime(200));
      expect(hasControl(tree, 'Undo')).toBe(false);
      expect(ids()).toEqual(['a']);
      jest.useRealTimers();
    });
  });

  it('does not listen for the keyboard while docked', () => {
    const addListener = jest.spyOn(Keyboard, 'addListener');
    renderDrawer({ docked: true });
    expect(addListener).not.toHaveBeenCalled();
  });

  it('does not dismiss the keyboard when the overlay mounts closed', () => {
    const dismiss = jest.spyOn(Keyboard, 'dismiss');
    renderDrawer({ isOpen: false });
    expect(dismiss).not.toHaveBeenCalled();
  });

  it('dismisses the keyboard when the overlay closes', () => {
    const dismiss = jest.spyOn(Keyboard, 'dismiss');
    const { tree, handlers } = renderDrawer({ isOpen: true });
    expect(dismiss).not.toHaveBeenCalled();

    act(() => {
      tree.update(
        <CompanionDrawer shown={{ value: 0 } as never} isOpen={false} {...handlers} />,
      );
    });

    expect(dismiss).toHaveBeenCalledTimes(1);
  });

  it('keeps clear of what lies beside a folded phone’s page', () => {
    mockInsets.right = 84;
    const { tree } = renderDrawer({ isOpen: true });
    mockInsets.right = 0;
    expect(StyleSheet.flatten(byTestId(tree, 'companion-history-page')[0].props.style)).toMatchObject({ paddingLeft: 0, paddingRight: 84 });
  });

  it('draws the thread while a finger is still bringing the page in, and not once it is gone', () => {
    const shown = { value: 0 };
    const { tree } = renderDrawer({ shown: shown as never });
    const lit = () => tree.root.findByType(ChatThreadList).props.lit;
    const move = (to: number) => act(() => { shown.value = to; mockReactions[mockReactions.length - 1](); });
    expect(lit()).toBe(false);
    move(0.3);
    expect(lit()).toBe(true);
    move(0);
    expect(lit()).toBe(false);
  });

  it('has covered the chat before its own words begin to show', () => {
    const looks = (at: number) => {
      const { tree } = renderDrawer({ shown: { value: at } as never });
      const page = byTestId(tree, 'companion-history-page')[0];
      return [page, page.children[0] as typeof page].map((part) => StyleSheet.flatten(part.props.style).opacity);
    };
    expect([0, 0.25, 0.5, 0.75, 1].map(looks)).toEqual([[0, 0], [0.5, 0], [1, 0], [1, 0.5], [1, 1]]);
  });

  it('keeps the list while a search finds nothing, so its light does not run again', () => {
    const { tree } = renderDrawer({ docked: true, initialSearchQuery: 'nothing like this' });
    expect(hasText(tree, 'No matches')).toBe(true);
    expect(tree.root.findAllByType(ChatThreadList)).toHaveLength(1);
  });

  it('comes in under a finger from the left edge only, and rests where the finger let go of it', () => {
    const shown = { value: 0 };
    const onOpen = jest.fn();
    const onClose = jest.fn();
    const Hand = ({ isOpen }: { isOpen: boolean }) => { useDrawerGesture(shown as never, isOpen, onOpen, onClose); return null; };
    let hand: any;
    act(() => { hand = renderer.create(<Hand isOpen={false} />); });
    mounted.push(hand);
    mockPan.onStart({ absoluteX: 200 });
    mockPan.onUpdate({ translationX: 200 });
    expect(shown.value).toBe(0);

    mockPan.onStart({ absoluteX: 10 });
    mockPan.onUpdate({ translationX: 100 });
    expect(shown.value).toBeGreaterThan(0.2);
    expect(shown.value).toBeLessThan(0.5);
    mockPan.onUpdate({ translationX: 900 });
    expect(shown.value).toBe(1);
    mockPan.onEnd({ velocityX: 0 });
    expect(onOpen).toHaveBeenCalledTimes(1);

    act(() => hand.update(<Hand isOpen />));
    mockPan.onStart({ absoluteX: 300 });
    mockPan.onUpdate({ translationX: -250 });
    mockPan.onEnd({ velocityX: -50 });
    expect(shown.value).toBe(0);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('starts from the search the screen kept and reports each edit', () => {
    const onSearchQueryChange = jest.fn();
    const { tree } = renderDrawer({ docked: true, initialSearchQuery: 'psalm', onSearchQueryChange });
    const [field] = tree.root.findAll(
      (node: any) => node.props.accessibilityLabel === 'Search chats' && typeof node.type === 'string',
    );

    expect(field.props.value).toBe('psalm');
    expect(hasText(tree, 'Morning psalm')).toBe(true);
    expect(hasText(tree, 'Anxious week')).toBe(false);

    act(() => {
      field.props.onChangeText('psalms');
    });
    expect(onSearchQueryChange).toHaveBeenLastCalledWith('psalms');
    expect(field.props.value).toBe('psalms');

    const [clear] = tree.root.findAll(
      (node: any) => node.props.accessibilityLabel === 'Clear search' && node.props.onPress,
    );
    act(() => {
      clear.props.onPress();
    });
    expect(onSearchQueryChange).toHaveBeenLastCalledWith('');
  });

  it('leaves out its heading when the pane switch names the list', () => {
    expect(hasText(renderDrawer({ docked: true }).tree, 'Chats')).toBe(true);
    const { tree } = renderDrawer({ docked: true, hideHeading: true });
    expect(hasText(tree, 'Chats')).toBe(false);
    expect(hasText(tree, 'New chat')).toBe(true);
  });

  it('switches conversations from the docked list as the drawer does', () => {
    const { tree, handlers } = renderDrawer({ docked: true });
    const [row] = tree.root.findAll(
      (node: any) => typeof node.props.accessibilityLabel === 'string'
        && node.props.accessibilityLabel.startsWith('Anxious week,')
        && node.props.onPress,
    );

    act(() => {
      row.props.onPress();
    });

    expect(handlers.onWillSwitchConversation).toHaveBeenCalledTimes(1);
    expect(useCompanionChatStore.getState().activeConversationId).toBe('b');
  });
});
