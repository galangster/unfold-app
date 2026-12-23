import React from 'react';
import { Text, TouchableOpacity } from 'react-native';
import { ScriptureExplainSheet } from '../ScriptureExplainSheet';
import { AnalyticsEvents } from '@/lib/analytics';

const renderer = require('react-test-renderer');
const { act } = renderer;

const mockFetchScriptureExplanation = jest.fn();
const mockLogEvent = jest.fn();

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 34, left: 0, right: 0 }),
}));

jest.mock('@/lib/scripture-explain-api', () => ({
  fetchScriptureExplanation: (...args: unknown[]) => mockFetchScriptureExplanation(...args),
  ScriptureExplainApiError: class ScriptureExplainApiError extends Error {
    code: string;

    constructor(mockCode: string, message: string) {
      super(message);
      this.name = 'ScriptureExplainApiError';
      this.code = mockCode;
    }
  },
}));

jest.mock('@/lib/analytics', () => ({
  AnalyticsEvents: {
    SCRIPTURE_EXPLAIN_OPENED: 'scripture_explain_opened',
    SCRIPTURE_EXPLAIN_COMPLETED: 'scripture_explain_completed',
    SCRIPTURE_EXPLAIN_ERROR: 'scripture_explain_error',
  },
  logEvent: (...args: unknown[]) => mockLogEvent(...args),
}));

jest.mock('@/lib/theme', () => ({
  useTheme: () => ({
    colors: {
      accent: '#C8A55C',
      background: '#111111',
      backgroundElevated: '#1A1712',
      inputBackground: '#231F18',
      text: '#F6EFE3',
      textMuted: '#B8AA96',
      textSubtle: '#8D806D',
      border: '#3A3328',
      borderStrong: '#514635',
    },
  }),
}));

jest.mock('@/components/ui/Sheet', () => {
  const { View } = require('react-native');
  return {
    Sheet: ({ visible, onClose, children, footer }: { visible: boolean; onClose: () => void; children: React.ReactNode | ((dismiss: () => void) => React.ReactNode); footer?: React.ReactNode }) =>
      visible ? <View>{typeof children === 'function' ? children(onClose) : children}{footer}</View> : null,
  };
});

jest.mock('@/constants/animations', () => ({
  Duration: { instant: 100, fast: 150, normal: 250, slow: 340 },
  Ease: { out: jest.fn() },
}));

jest.mock('@/components/ui', () => ({
  alpha: (color: string, opacity: number) => `${color}${opacity}`,
}));

jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: { View: 'Animated.View' },
  FadeIn: { duration: () => ({ easing: () => undefined }) },
  FadeInDown: { duration: () => ({ easing: () => undefined }) },
  FadeOut: { duration: () => ({ easing: () => undefined }) },
  useReducedMotion: () => true,
}));

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 34, left: 0 }),
}));
jest.mock('@/components/ui/Button', () => ({ Button: require('react-native').TouchableOpacity }));
jest.mock('@/lib/useReadingFont', () => ({ useReadingFont: () => ({ body: 'SourceSerif' }) }));
jest.mock('@/lib/store', () => ({
  useUnfoldStore: (selector: (state: unknown) => unknown) => selector({ user: { companionName: 'Theo' }, companionName: null }),
}));

jest.mock('phosphor-react-native', () => ({
  XIcon: () => null,
  BookOpenIcon: () => null,
  WarningCircleIcon: () => null,
}));

const baseProps = {
  visible: true,
  onClose: jest.fn(),
  reference: 'Romans 8:28-30',
  passageText: 'And we know that God works all things together for the good of those who love Him.',
  translation: 'BSB',
  source: 'bible-reader' as const,
};

const successResponse = {
  reference: 'Romans 8:28-30',
  translation: 'BSB',
  explanation: {
    plainMeaning: 'Paul says God is not absent from suffering or confusion.',
    contextNote: 'This sits in a larger passage about hope and endurance.',
    personalConnection: 'You can trust that your present confusion is not outside God’s care.',
    reflectionPrompt: 'Where do you need to trust God with what is unfinished?',
  },
  model: 'claude-sonnet-5-6',
};

function textContent(tree: any): string {
  return tree.root
    .findAllByType(Text)
    .map((node: any) => node.props.children)
    .flat(Infinity)
    .filter((part: unknown) => typeof part === 'string')
    .join(' ');
}

describe('ScriptureExplainSheet', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('offers the companion while the explanation loads, and when it fails', async () => {
    const onAsk = jest.fn();
    const ask = (tree: any) => tree.root.findAll((node: any) => node.props.testID === 'scripture-explain-ask' && node.props.onPress)[0];
    let fail: (error: Error) => void = () => undefined;
    mockFetchScriptureExplanation.mockImplementation(() => new Promise((_, reject) => { fail = reject; }));
    let tree: any;
    await act(async () => {
      tree = renderer.create(<ScriptureExplainSheet {...baseProps} onAsk={onAsk} />);
    });
    expect(ask(tree).props.label).toBe('Ask Theo about this');
    await act(async () => { fail(new Error('offline')); });
    expect(textContent(tree)).toContain('This didn’t load.');
    act(() => ask(tree).props.onPress());
    expect(onAsk).toHaveBeenCalledWith({ reference: 'Romans 8:28-30', text: baseProps.passageText, translation: expect.any(String) });
  });

  it('leaves the companion out where the reader is already talking to it', async () => {
    mockFetchScriptureExplanation.mockResolvedValue(successResponse);
    let tree: any;
    await act(async () => {
      tree = renderer.create(<ScriptureExplainSheet {...baseProps} />);
    });
    expect(tree.root.findAll((node: any) => node.props.testID === 'scripture-explain-ask')).toHaveLength(0);
  });

  it('renders nothing and does not fetch while hidden', async () => {
    let tree: any;
    await act(async () => {
      tree = renderer.create(<ScriptureExplainSheet {...baseProps} visible={false} />);
      await Promise.resolve();
    });

    expect(tree.toJSON()).toBeNull();
    expect(mockFetchScriptureExplanation).not.toHaveBeenCalled();
    expect(mockLogEvent).not.toHaveBeenCalled();
  });

  // CI-load flake: this async render+fetch assertion is clean in isolation but can exceed Jest's default timeout in the full parallel suite.
  it('fetches only after explicit open and shows the loading state', async () => {
    mockFetchScriptureExplanation.mockImplementation(() => new Promise(() => undefined));

    let tree: any;
    await act(async () => {
      tree = renderer.create(<ScriptureExplainSheet {...baseProps} visible={false} />);
      await Promise.resolve();
    });

    expect(mockFetchScriptureExplanation).not.toHaveBeenCalled();

    await act(async () => {
      tree.update(<ScriptureExplainSheet {...baseProps} visible />);
      await Promise.resolve();
    });

    expect(mockFetchScriptureExplanation).toHaveBeenCalledTimes(1);
    expect(mockFetchScriptureExplanation).toHaveBeenCalledWith(expect.objectContaining({
      reference: baseProps.reference,
      passageText: baseProps.passageText,
      translation: 'BSB',
      source: 'bible-reader',
    }));
    expect(tree.root.findAll((node: any) => node.props.accessibilityLabel === 'Loading').length).toBeGreaterThan(0);
    expect(mockLogEvent).toHaveBeenCalledWith(AnalyticsEvents.SCRIPTURE_EXPLAIN_OPENED, expect.not.objectContaining({
      passageText: expect.any(String),
      text: expect.any(String),
      reference: expect.any(String),
    }));
  }, 15000);

  it('ignores a slow explanation for a previous passage after the reference changes (Greptile A4)', async () => {
    const deferred: Array<(value: unknown) => void> = [];
    mockFetchScriptureExplanation.mockImplementation(() => new Promise((resolve) => { deferred.push(resolve); }));

    let tree: any;
    await act(async () => {
      tree = renderer.create(<ScriptureExplainSheet {...baseProps} />);
      await Promise.resolve();
    });
    await act(async () => {
      tree.update(<ScriptureExplainSheet {...baseProps} reference="John 3:16" passageText="For God so loved the world." />);
      await Promise.resolve();
    });
    expect(deferred).toHaveLength(2);

    // The first (stale) request resolves after the second one was issued.
    await act(async () => {
      deferred[0]({ ...successResponse, explanation: { ...successResponse.explanation, plainMeaning: 'STALE ROMANS' } });
      await Promise.resolve();
    });
    expect(textContent(tree)).not.toContain('STALE ROMANS');
    expect(tree.root.findAll((node: any) => node.props.accessibilityLabel === 'Loading').length).toBeGreaterThan(0);

    await act(async () => {
      deferred[1]({ ...successResponse, reference: 'John 3:16', explanation: { ...successResponse.explanation, plainMeaning: 'FRESH JOHN' } });
      await Promise.resolve();
    });
    expect(textContent(tree)).toContain('FRESH JOHN');
    expect(textContent(tree)).not.toContain('STALE ROMANS');
  });

  it('renders the successful explanation and logs analytics without raw scripture text', async () => {
    mockFetchScriptureExplanation.mockResolvedValue(successResponse);

    let tree: any;
    await act(async () => {
      tree = renderer.create(<ScriptureExplainSheet {...baseProps} />);
      await Promise.resolve();
      await Promise.resolve();
    });

    const content = textContent(tree);
    expect(content).toContain('Romans 8:28-30');
    expect(content).toContain('BSB');
    expect(content).toContain(baseProps.passageText);
    expect(content).not.toContain('Meaning');
    expect(content).not.toContain('Study note');
    expect(content).toContain(successResponse.explanation.plainMeaning);
    expect(content).toContain(successResponse.explanation.contextNote);
    expect(content).toContain(successResponse.explanation.personalConnection);
    expect(content).not.toContain('Carry this');
    expect(content).toContain(successResponse.explanation.reflectionPrompt);

    expect(mockLogEvent).toHaveBeenCalledWith(AnalyticsEvents.SCRIPTURE_EXPLAIN_COMPLETED, expect.objectContaining({
      source: 'bible-reader',
      translation: 'BSB',
      verse_count: 3,
      has_devotional_context: false,
    }));

    for (const call of mockLogEvent.mock.calls) {
      expect(JSON.stringify(call)).not.toContain(baseProps.passageText);
      expect(JSON.stringify(call)).not.toContain(successResponse.explanation.plainMeaning);
      expect(JSON.stringify(call)).not.toContain(successResponse.explanation.personalConnection);
    }
  });

  it('renders a retryable error state without logging raw scripture text', async () => {
    mockFetchScriptureExplanation.mockRejectedValue(Object.assign(new Error('Nope'), {
      code: 'SCRIPTURE_EXPLAIN_UNAVAILABLE',
    }));

    let tree: any;
    await act(async () => {
      tree = renderer.create(<ScriptureExplainSheet {...baseProps} />);
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(textContent(tree)).toContain("This didn’t load.");
    expect(mockLogEvent).toHaveBeenCalledWith(AnalyticsEvents.SCRIPTURE_EXPLAIN_ERROR, expect.objectContaining({
      source: 'bible-reader',
      translation: 'BSB',
      verse_count: 3,
      has_devotional_context: false,
      error_code: 'SCRIPTURE_EXPLAIN_UNAVAILABLE',
    }));

    const retryButton = tree.root
      .findAllByType(TouchableOpacity)
      .find((node: any) => node.props.accessibilityLabel === 'Retry scripture explanation');
    expect(retryButton).toBeTruthy();

    for (const call of mockLogEvent.mock.calls) {
      expect(JSON.stringify(call)).not.toContain(baseProps.passageText);
    }
  });
});
