import React from 'react';
import { Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import { CompanionMessageContent } from '../CompanionMessageContent';
import type { CompanionMessage } from '@/lib/companion-chat-store';
import {
  COMPANION_ERROR_CAPACITY,
  COMPANION_ERROR_CONNECTION,
  COMPANION_CUT_OFF_CAPACITY,
  COMPANION_CUT_OFF_CONNECTION,
} from '@/lib/companion-error-copy';

const MUTED_COLOR = '#666666';

jest.mock('@/lib/theme', () => ({
  useTheme: () => ({
    isDark: false,
    colors: {
      accent: '#D4AF37',
      backgroundElevated: '#F7F2EA',
      border: '#DDD4C8',
      error: '#FF0000',
      text: '#111111',
      textMuted: '#666666',
    },
  }),
}));

jest.mock('react-native-reanimated', () => {
  return {
    __esModule: true,
    default: { View: 'AnimatedView' },
    FadeIn: { duration: () => ({ easing: () => undefined }) },
    Easing: { bezier: () => (value: number) => value,
      cubic: 'cubic',
      in: () => 'in',
      inOut: () => 'inOut',
      out: () => 'out',
    },
    useReducedMotion: () => true,
  };
});

jest.mock('../CompanionActionCard', () => ({ CompanionActionCard: 'ActionCard' }));
jest.mock('../RememberedLine', () => ({ RememberedLine: 'RememberedLine' }));
jest.mock('../ThinkingDots', () => ({ ThinkingDots: 'ThinkingDots' }));

jest.mock('../DevotionalCard', () => ({
  DevotionalCard: () => null,
}));

// Stub the block renderer so the assertions stay about this component's
// branching: whatever text reaches RichMessageText is "reply text".
jest.mock('../RichMessageText', () => {
  const { Text: RNText } = jest.requireActual('react-native');
  return {
    RichMessageText: ({ text }: { text: string }) => <RNText testID="reply-text">{text}</RNText>,
  };
});

function errorMessage(overrides: Partial<CompanionMessage> = {}): CompanionMessage {
  return {
    id: 'companion-1',
    role: 'companion',
    content: '',
    timestamp: 1,
    status: 'error',
    ...overrides,
  };
}

function render(message: CompanionMessage, onRetry?: () => void) {
  let tree: any;
  act(() => {
    tree = renderer.create(
      <CompanionMessageContent
        message={message}
        isStreaming={false}
        onVersePress={jest.fn()}
        onRetry={onRetry}
      />
    );
  });
  return tree;
}

function companionMessage(
  status: CompanionMessage['status'],
  content = '',
): CompanionMessage {
  return {
    id: 'companion-live',
    role: 'companion',
    content,
    timestamp: 1,
    status,
  };
}

function liveMessageElement(
  message: CompanionMessage,
  options: { isStreaming?: boolean; motionActive?: boolean; reduceMotion?: boolean } = {},
) {
  return (
    <CompanionMessageContent
      message={message}
      isStreaming={options.isStreaming ?? false}
      motionActive={options.motionActive}
      reduceMotion={options.reduceMotion}
      onVersePress={jest.fn()}
      onRetry={jest.fn()}
    />
  );
}

function replyTexts(tree: any): string[] {
  return tree.root
    .findAllByProps({ testID: 'reply-text' })
    .filter((node: any) => node.type === Text)
    .map((node: any) => node.props.children);
}

function retryButtons(tree: any) {
  return tree.root.findAllByProps({ testID: 'retry' }).filter((node: any) => typeof node.type === 'string');
}

function errorTexts(tree: any): string[] {
  return tree.root
    .findAllByType(Text)
    .filter((node: any) => node.props.style?.color === MUTED_COLOR)
    .map((node: any) => node.props.children);
}

function pendingDots(tree: any) {
  return tree.root
    .findAllByType('ThinkingDots');
}

jest.mock('@/components/ui/Button', () => ({
  Button: ({ label, onPress, disabled, accessibilityHint }: any) => {
    const { createElement } = jest.requireActual('react');
    return createElement('RetryButton', { testID: 'retry', label, onPress, disabled, accessibilityHint });
  },
}));
jest.mock('@/components/icons', () => ({ ArrowClockwiseIcon: () => null }));

it('says what a reply remembered once it is finished', () => {
  const message = { id: 'c1', role: 'companion', content: 'Ellie.', timestamp: 1, status: 'complete', remembered: ['n1'] } as CompanionMessage;
  let tree: any;
  act(() => { tree = renderer.create(liveMessageElement({ ...message, status: 'streaming' }, { isStreaming: true })); });
  expect(tree.root.findAllByType('RememberedLine')).toHaveLength(0);
  act(() => { tree.update(liveMessageElement(message)); });
  expect(tree.root.findByType('RememberedLine').props.notes).toEqual(['n1']);
  act(() => { tree.unmount(); });
});

describe('CompanionMessageContent error rows', () => {
  it('renders an interrupted partial reply as reply text with a separate error line', () => {
    const onRetry = jest.fn();
    const partial = 'Elijah heard a gentle whisper in 1 Kings 19:12, and';
    const tree = render(
      errorMessage({ content: partial, interrupted: true, errorCopy: COMPANION_ERROR_CONNECTION }),
      onRetry,
    );

    expect(replyTexts(tree)).toEqual([partial]);
    expect(errorTexts(tree)).toEqual([COMPANION_CUT_OFF_CONNECTION]);
    // The partial must not be painted in the error color.
    expect(errorTexts(tree)).not.toContain(partial);

    act(() => {
      retryButtons(tree)[0].props.onPress();
    });
    expect(retryButtons(tree)[0].props.label).toBe('Try again');
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('keeps a stored capacity cause on an interrupted partial', () => {
    const partial = 'The companion began to answer, then';
    const tree = render(
      errorMessage({ content: partial, interrupted: true, errorCopy: COMPANION_ERROR_CAPACITY }),
      jest.fn(),
    );

    expect(replyTexts(tree)).toEqual([partial]);
    expect(errorTexts(tree)).toEqual([COMPANION_CUT_OFF_CAPACITY]);
  });

  it('offers Try again without blaming the network when the user stopped the stream', () => {
    const tree = render(errorMessage({ content: 'A partial answer', interrupted: true }), jest.fn());

    expect(replyTexts(tree)).toEqual(['A partial answer']);
    expect(errorTexts(tree)).toEqual([]);
    expect(retryButtons(tree)).toHaveLength(1);
  });

  it('holds Try again while another reply is on its way', () => {
    let tree: any;
    act(() => {
      tree = renderer.create(
        <CompanionMessageContent message={errorMessage()} isStreaming={false} onRetry={jest.fn()} retryDisabled />
      );
    });
    expect(retryButtons(tree)[0].props.disabled).toBe(true);
  });

  it('offers no retry affordance for an interrupted reply without a handler', () => {
    const tree = render(errorMessage({
      content: 'A partial answer',
      interrupted: true,
      errorCopy: COMPANION_ERROR_CONNECTION,
    }));

    expect(replyTexts(tree)).toEqual(['A partial answer']);
    expect(errorTexts(tree)).toEqual([COMPANION_CUT_OFF_CONNECTION]);
    expect(retryButtons(tree)).toHaveLength(0);
  });

  it('maps stored network copy onto the bubble, not as reply text', () => {
    const tree = render(
      errorMessage({ content: 'You’re offline.' }),
      jest.fn(),
    );

    expect(replyTexts(tree)).toEqual([]);
    expect(errorTexts(tree)).toEqual([COMPANION_ERROR_CONNECTION]);
  });

  it('maps capacity copy onto the bubble', () => {
    const tree = render(
      errorMessage({ content: 'The companion is over capacity right now.' }),
      jest.fn(),
    );

    expect(replyTexts(tree)).toEqual([]);
    expect(errorTexts(tree)).toEqual([COMPANION_ERROR_CAPACITY]);
  });

  it('falls back to connection copy when the error row has no content', () => {
    expect(errorTexts(render(errorMessage(), jest.fn()))).toEqual([COMPANION_ERROR_CONNECTION]);
    expect(errorTexts(render(errorMessage()))).toEqual([COMPANION_ERROR_CONNECTION]);
    // An interrupted row with no stored cause must not blame the network.
    expect(errorTexts(render(errorMessage({ interrupted: true }), jest.fn()))).toEqual([]);
    expect(replyTexts(render(errorMessage({ interrupted: true }), jest.fn()))).toEqual([]);
  });

  it('renders complete messages through the block renderer with no error line', () => {
    const tree = render(errorMessage({ content: 'A finished reply.', status: 'complete' }));

    expect(replyTexts(tree)).toEqual(['A finished reply.']);
    expect(errorTexts(tree)).toEqual([]);
  });
});

describe('CompanionMessageContent crisis lines', () => {
  const HELP = 'Please call or text 988 now.';
  const shown = (message: CompanionMessage, isStreaming = false) => {
    let tree: any;
    act(() => { tree = renderer.create(liveMessageElement(message, { isStreaming })); });
    return tree.root.findAllByProps({ testID: 'companion-crisis-lines' }).length > 0;
  };

  it('puts the buttons under a finished reply and under one cut off part way', () => {
    expect(shown(companionMessage('complete', HELP))).toBe(true);
    expect(shown({ ...companionMessage('error', HELP), interrupted: true })).toBe(true);
    expect(shown(companionMessage('complete', 'Read Psalm 13.'))).toBe(false);
  });

  it('waits for the reply to finish, so nothing moves under a tap', () => {
    expect(shown(companionMessage('streaming', HELP), true)).toBe(false);
  });
});

describe('CompanionMessageContent streaming reply', () => {
  it('shows one row of lights, still under Reduce Motion, while a reply is waiting for its first token', () => {
    let tree: any;
    act(() => {
      tree = renderer.create(liveMessageElement(companionMessage('streaming'), { isStreaming: true }));
    });

    expect(pendingDots(tree)).toHaveLength(1);
    expect(pendingDots(tree)[0].props.moving).toBe(false);
    expect(tree.root.findAllByProps({ testID: 'reply-text' })).toHaveLength(0);
  });

  it('keeps the same reply mounted from pending through streamed text and completion', () => {
    let tree: any;
    act(() => {
      tree = renderer.create(liveMessageElement(companionMessage('streaming'), { isStreaming: true }));
    });

    const pendingReply = tree.root.findByProps({ testID: 'companion-message' });
    expect(pendingDots(tree)).toHaveLength(1);

    act(() => {
      tree.update(liveMessageElement(
        companionMessage('streaming', 'The response has started.'),
        { isStreaming: true },
      ));
    });
    expect(tree.root.findByProps({ testID: 'companion-message' })).toBe(pendingReply);
    expect(pendingDots(tree)).toHaveLength(0);

    act(() => {
      tree.update(liveMessageElement(
        companionMessage('complete', 'The response has started.'),
      ));
    });
    expect(tree.root.findByProps({ testID: 'companion-message' })).toBe(pendingReply);
    expect(replyTexts(tree)).toEqual(['The response has started.']);
    expect(pendingDots(tree)).toHaveLength(0);
  });

  it('removes the waiting lights when the request becomes an error', () => {
    let tree: any;
    act(() => {
      tree = renderer.create(liveMessageElement(companionMessage('streaming'), { isStreaming: true }));
    });

    act(() => {
      tree.update(liveMessageElement(
        errorMessage({ id: 'companion-live', content: 'Stopped', interrupted: false }),
        { isStreaming: false },
      ));
    });

    expect(pendingDots(tree)).toHaveLength(0);
    const visibleText = tree.root.findAllByType(Text).map((node: any) => node.props.children);
    expect(visibleText).not.toContain('Thinking…');
    expect(errorTexts(tree)).toEqual([COMPANION_ERROR_CONNECTION]);
  });

  it('skips the entrance while the Ask route is hidden', () => {
    let tree: any;
    act(() => {
      tree = renderer.create(liveMessageElement(
        companionMessage('streaming', 'A live reply.'),
        { isStreaming: true, motionActive: false, reduceMotion: false },
      ));
    });
    expect(
      tree.root.findAllByType('AnimatedView').every((node: any) => node.props.entering == null),
    ).toBe(true);
  });

  it('says when it is looking something up, before and after the first words', () => {
    let tree: any;
    const element = (content: string, isLookingUp: boolean) => (
      <CompanionMessageContent
        message={companionMessage('streaming', content)}
        isStreaming
        isLookingUp={isLookingUp}
      />
    );
    const lookingUp = () => tree.root
      .findAllByProps({ testID: 'companion-looking-up' })
      .filter((node: any) => node.type === Text);
    act(() => { tree = renderer.create(element('', true)); });
    expect(lookingUp()).toHaveLength(1);
    expect(pendingDots(tree)).toHaveLength(1);

    act(() => { tree.update(element('You wrote about rest.', true)); });
    expect(replyTexts(tree)).toEqual(['You wrote about rest.']);
    expect(lookingUp()).toHaveLength(1);

    act(() => { tree.update(element('You wrote about rest. It', false)); });
    expect(lookingUp()).toHaveLength(0);
  });

  it('formats text while it streams and never shows link data', () => {
    let tree: any;
    act(() => {
      tree = renderer.create(liveMessageElement(
        companionMessage('streaming', 'You named it.\n\n[[deep_link:{"devotionalId":"a"'),
        { isStreaming: true },
      ));
    });
    expect(replyTexts(tree)).toEqual(['You named it.']);
  });
});
