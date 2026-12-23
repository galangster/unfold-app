import React from 'react';
import { act, create } from 'react-test-renderer';

const mockNavigate = jest.fn();
jest.mock('expo-router', () => ({ useNavigation: () => ({ navigate: mockNavigate }) }));
jest.mock('expo-haptics', () => ({ impactAsync: jest.fn(), selectionAsync: jest.fn(), ImpactFeedbackStyle: { Light: 'light' } }));
jest.mock('@/lib/theme', () => ({
  useTheme: () => ({ isDark: false, colors: new Proxy({}, { get: () => '#888888' }) }),
}));
jest.mock('@/lib/useReadingFont', () => ({ useReadingFont: () => ({ body: 'SourceSerif' }) }));
jest.mock('@/components/ui', () => ({ alpha: (color: string) => color }));
jest.mock('react-native-reanimated', () => {
  const { View } = jest.requireActual('react-native');
  return {
    __esModule: true,
    default: { View },
    FadeIn: {},
    Easing: { bezier: () => (value: number) => value, out: () => 'out', in: () => 'in', inOut: () => 'inOut', cubic: 'cubic' },
    useReducedMotion: () => true,
    useSharedValue: (value: number) => ({ value }),
    useAnimatedStyle: () => ({}),
  };
});
jest.mock('@/components/icons', () => ({ CaretLeftIcon: () => null, XIcon: () => null }));
jest.mock('@/lib/companion-chat-store', () => ({
  useCompanionChatStore: { getState: () => ({ startNewConversation: jest.fn(), activeConversationId: 'a' }) },
}));

import { CompanionPassageStart } from '../CompanionPassageStart';
import { beginQuestionAbout, PASSAGE_QUESTIONS, usePassageAskedAbout } from '@/lib/ask-companion';

function Screen({ onSend }: { onSend: (text: string) => void }) {
  const passage = usePassageAskedAbout('a');
  return passage ? <CompanionPassageStart passage={passage} onSend={onSend} /> : null;
}

describe('CompanionPassageStart', () => {
  const open = (from: '(today)' | '(bible)') => {
    const onSend = jest.fn();
    let tree: any;
    act(() => beginQuestionAbout({ reference: 'Psalm 27:14', text: 'Wait for Yahweh.', translation: 'web' }, from));
    act(() => { tree = create(<Screen onSend={onSend} />); });
    const button = (match: Record<string, string>) => tree.root.findAll((node: any) =>
      node.props.onPress && Object.entries(match).every(([key, value]) => node.props[key] === value))[0];
    return { tree, onSend, button };
  };

  it('shows the words and where they are from, and asks about them', () => {
    const { tree, onSend, button } = open('(today)');
    const shown = JSON.stringify(tree.toJSON());
    expect(shown).toContain('Wait for Yahweh.');
    expect(shown).toContain('Psalm 27:14 · WEB');
    act(() => button({ accessibilityLabel: PASSAGE_QUESTIONS[0] }).props.onPress());
    expect(onSend).toHaveBeenCalledWith(`About Psalm 27:14: ${PASSAGE_QUESTIONS[0]}`);
    act(() => tree.unmount());
  });

  it.each([['(today)', 'Back to your reading'], ['(bible)', 'Back to the Bible']] as const)('goes back to %s', (from, label) => {
    const { tree, button } = open(from);
    expect(JSON.stringify(tree.toJSON())).toContain(label);
    act(() => button({ testID: 'companion-passage-back' }).props.onPress());
    // No screen: naming one would lose the reader's place in the tab.
    expect(mockNavigate).toHaveBeenLastCalledWith(from);
    act(() => tree.unmount());
  });

  it('makes way for an ordinary new chat', () => {
    const { tree, button } = open('(today)');
    act(() => button({ accessibilityLabel: 'Remove Psalm 27:14' }).props.onPress());
    expect(tree.toJSON()).toBeNull();
    act(() => tree.unmount());
  });
});
