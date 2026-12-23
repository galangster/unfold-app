/* eslint-disable @typescript-eslint/no-require-imports, import/first */
import React from 'react';

const renderer = require('react-test-renderer');
const { act } = renderer;

const testRenderers: Array<ReturnType<typeof renderer.create>> = [];
function createTestRenderer(element: React.ReactElement) {
  const tree = renderer.create(element);
  testRenderers.push(tree);
  return tree;
}

afterEach(async () => {
  await act(async () => {
    testRenderers.splice(0).forEach((tree) => tree.unmount());
  });
});

const mockStorage = new Map<string, string>();
const mockUpdateUser = jest.fn();
let mockDevotionals: { themeCategory?: string }[] = [];
const mockPush = jest.fn();
const mockNavigate = jest.fn();
const mockTrackPickStart = jest.fn();
let mockPremiumPolicy = 'granted';
const focusEffects: Array<() => void> = [];
const mockFetch = jest.fn();
const mountedTrees: Array<ReturnType<typeof renderer.create>> = [];

afterEach(() => {
  act(() => {
    mountedTrees.splice(0).forEach((tree) => tree.unmount());
  });
});

jest.mock('@/lib/mmkv-storage', () => ({
  mmkvStorage: {
    getItem: jest.fn((key: string) => mockStorage.get(key) ?? null),
    setItem: jest.fn((key: string, value: string) => mockStorage.set(key, value)),
    removeItem: jest.fn((key: string) => mockStorage.delete(key)),
  },
}));

jest.mock('@/lib/sync-ids', () => ({
  newId: jest.fn(() => '22222222-2222-4222-8222-222222222222'),
}));

jest.mock('@/lib/store', () => ({
  useUnfoldStore: (selector: (state: unknown) => unknown) => selector({
    user: { aboutMe: 'qa-today-profile' },
    devotionals: mockDevotionals,
    updateUser: mockUpdateUser,
  }),
}));

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, navigate: mockNavigate }),
  useSegments: () => [],
  useNavigation: () => ({ getState: () => ({ index: 1, routes: [] }) }),
  useFocusEffect: (cb: () => void) => {
    focusEffects.push(cb);
  },
}));

jest.mock('@/lib/auto-trial-telemetry', () => ({
  trackAutoTrialPickStartTapped: (...args: unknown[]) => mockTrackPickStart(...args),
}));

jest.mock('@/hooks/usePremiumAccessPolicy', () => ({
  usePremiumAccessPolicy: () => mockPremiumPolicy,
}));

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(),
  ImpactFeedbackStyle: { Medium: 'medium' },
}));

jest.mock('react-native-reanimated', () => {
  const { View } = require('react-native');
  const animation: Record<string, unknown> = {};
  animation.duration = () => animation;
  animation.easing = () => animation;
  return {
    __esModule: true,
    default: { View },
    FadeIn: animation,
    Easing: { bezier: () => (value: number) => value,
      cubic: 'cubic',
      out: () => 'out',
      in: () => 'in',
      inOut: () => 'inOut',
    },
  };
});

jest.mock('@/lib/theme', () => ({
  useTheme: () => ({
    isDark: true,
    colors: {
      accent: '#c8a55c',
      backgroundElevated: '#181614',
      text: '#f5f0e8',
      textMuted: '#b9ad9e',
    },
  }),
}));

jest.mock('@/hooks/useAccessibility', () => ({
  useAccessibleAnimation: () => ({ entering: (animation: unknown) => animation }),
}));

jest.mock('@/components/ui', () => ({
  alpha: (color: string, opacity: number) => `${color}:${opacity}`,
}));

jest.mock('@/lib/api-config', () => ({
  PRIMARY_BACKEND_URL: 'https://example.test',
  getAuthHeaders: jest.fn(async () => ({})),
}));

jest.mock('@/lib/device-credential');

jest.mock('@/lib/qa-tools', () => ({
  isQaToolsEnabled: jest.fn(() => true),
}));

jest.mock('@/lib/qa-today-marker', () => ({
  getQaTodayProfileMarker: () => 'qa-today-profile',
}));

import { RecommendedSeriesCard } from '../RecommendedSeriesCard';
import {
  INITIAL_GENERATION_REQUEST_ID_KEY,
  readInitialGenerationRequestId,
} from '@/lib/initial-generation-request';
import { mmkvStorage } from '@/lib/mmkv-storage';
import { authenticatedFetch } from '@/lib/device-credential';
import { isQaToolsEnabled } from '@/lib/qa-tools';

const mockAuthenticatedFetch = authenticatedFetch as jest.Mock;
const mockIsQaToolsEnabled = isQaToolsEnabled as jest.Mock;

afterEach(() => {
  mockPremiumPolicy = 'granted';
});

const storedPick = {
  theme: 'trust',
  themeName: 'A Quiet Strength',
  type: 'theme',
  suggestedLength: 7 as const,
  line: 'Because this season is asking for patience.',
};

describe('RecommendedSeriesCard initial generation identity', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockStorage.clear();
    focusEffects.length = 0;
    global.fetch = mockFetch;
    mockIsQaToolsEnabled.mockReturnValue(true);
  });

  it('clears a stale request ID before navigating to a recommended study', async () => {
    mockStorage.set(
      INITIAL_GENERATION_REQUEST_ID_KEY,
      '11111111-1111-4111-8111-111111111111',
    );

    let tree!: ReturnType<typeof renderer.create>;
    await act(async () => {
      tree = createTestRenderer(
        <RecommendedSeriesCard variant="empty" onChooseOther={jest.fn()} />,
      );
      mountedTrees.push(tree);
    });

    const start = tree.root.findByProps({
      accessibilityLabel: 'Start This Study: A Quiet Strength',
    });
    act(() => start.props.onPress());

    const removeItem = mmkvStorage.removeItem as jest.Mock;
    expect(readInitialGenerationRequestId()).toBeNull();
    expect(removeItem).toHaveBeenCalledWith(INITIAL_GENERATION_REQUEST_ID_KEY);
    expect(mockNavigate).toHaveBeenCalledWith({ pathname: '/life-update', params: { next: 'series' } });
    expect(mockPush).not.toHaveBeenCalled();
    expect(removeItem.mock.invocationCallOrder[0])
      .toBeLessThan(mockNavigate.mock.invocationCallOrder[0]);
  });
});

describe('J10 RecommendedSeriesCard start-study gate', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockStorage.clear();
    focusEffects.length = 0;
    global.fetch = mockFetch;
    mockFetch.mockReset();
    mockIsQaToolsEnabled.mockReturnValue(true);
  });

  async function mount(props: Record<string, unknown> = {}) {
    let tree!: ReturnType<typeof renderer.create>;
    await act(async () => {
      tree = createTestRenderer(
        <RecommendedSeriesCard
          variant="empty"
          onChooseOther={jest.fn()}
          gateCreation={() => true}
          {...props}
        />,
      );
      mountedTrees.push(tree);
    });
    return tree;
  }

  function pressStart(tree: ReturnType<typeof renderer.create>) {
    const start = tree.root.findByProps({
      accessibilityLabel: 'Start This Study: A Quiet Strength',
    });
    act(() => start.props.onPress());
    return start;
  }

  it('does not clear, update, or navigate when the gate returns false', async () => {
    mockStorage.set(
      INITIAL_GENERATION_REQUEST_ID_KEY,
      '11111111-1111-4111-8111-111111111111',
    );
    const gateCreation = jest.fn(() => false);
    const tree = await mount({ gateCreation });

    pressStart(tree);

    expect(gateCreation).toHaveBeenCalledTimes(1);
    expect(readInitialGenerationRequestId()).toBe('11111111-1111-4111-8111-111111111111');
    expect(mockUpdateUser).not.toHaveBeenCalled();
    expect(mockNavigate).not.toHaveBeenCalled();
    expect(mockPush).not.toHaveBeenCalled();
  });

  it('gates first, then clears, updates, and navigates without push', async () => {
    const gateCreation = jest.fn(() => true);
    const tree = await mount({ gateCreation });

    pressStart(tree);

    expect(gateCreation).toHaveBeenCalledTimes(1);
    expect(mockUpdateUser).toHaveBeenCalledTimes(1);
    expect(mockNavigate).toHaveBeenCalledWith({ pathname: '/life-update', params: { next: 'series' } });
    expect(mockPush).not.toHaveBeenCalled();
    expect(gateCreation.mock.invocationCallOrder[0])
      .toBeLessThan((mmkvStorage.removeItem as jest.Mock).mock.invocationCallOrder[0]);
    expect((mmkvStorage.removeItem as jest.Mock).mock.invocationCallOrder[0])
      .toBeLessThan(mockUpdateUser.mock.invocationCallOrder[0]);
    expect(mockUpdateUser.mock.invocationCallOrder[0])
      .toBeLessThan(mockNavigate.mock.invocationCallOrder[0]);
  });

  it('runs one gated start across two synchronous presses', async () => {
    const gateCreation = jest.fn(() => true);
    const tree = await mount({ gateCreation });
    const start = tree.root.findByProps({
      accessibilityLabel: 'Start This Study: A Quiet Strength',
    });

    act(() => {
      start.props.onPress();
      start.props.onPress();
    });

    expect(gateCreation).toHaveBeenCalledTimes(1);
    expect(mockUpdateUser).toHaveBeenCalledTimes(1);
    expect(mockNavigate).toHaveBeenCalledTimes(1);
  });

  it('allows a second press after a blocked first press', async () => {
    const gateCreation = jest.fn()
      .mockReturnValueOnce(false)
      .mockReturnValueOnce(true);
    const tree = await mount({ gateCreation });
    const start = tree.root.findByProps({
      accessibilityLabel: 'Start This Study: A Quiet Strength',
    });

    act(() => start.props.onPress());
    act(() => start.props.onPress());

    expect(gateCreation).toHaveBeenCalledTimes(2);
    expect(mockNavigate).toHaveBeenCalledTimes(1);
  });

  it('navigates again after a focus reset', async () => {
    const gateCreation = jest.fn(() => true);
    const tree = await mount({ gateCreation });
    const start = tree.root.findByProps({
      accessibilityLabel: 'Start This Study: A Quiet Strength',
    });

    act(() => start.props.onPress());
    expect(mockNavigate).toHaveBeenCalledTimes(1);

    act(() => {
      focusEffects.forEach((effect) => effect());
    });
    act(() => start.props.onPress());

    expect(mockNavigate).toHaveBeenCalledTimes(2);
  });

  it('offers one link beside Begin the Next Study after a finished series', async () => {
    const onChooseOther = jest.fn();
    const tree = await mount({ variant: 'completion', onChooseOther });
    const { Text } = require('react-native');
    const labels = tree.root.findAllByType(Text).map((node: { props: { children: unknown } }) => node.props.children);

    expect(labels).toContain('Begin the Next Study');
    expect(labels).toContain('Create your own series');
    expect(labels).not.toContain('Choose another direction');
    const link = tree.root.findByProps({ accessibilityLabel: 'Create your own series' });
    act(() => link.props.onPress());
    expect(onChooseOther).toHaveBeenCalledTimes(1);
  });

  it('says Unlock the Next Study to a free reader, and still sends the tap to the gate', async () => {
    mockPremiumPolicy = 'denied';
    const gateCreation = jest.fn(() => false);
    const tree = await mount({ variant: 'completion', gateCreation });

    expect(renderedTexts(tree)).toContain('Unlock the Next Study');
    expect(renderedTexts(tree)).not.toContain('Begin the Next Study');
    const action = tree.root.findByProps({ accessibilityLabel: 'Unlock the Next Study: A Quiet Strength' });
    expect(action.props.accessibilityHint).toBe('Shows Premium options for this recommended devotional series');

    act(() => action.props.onPress());
    expect(gateCreation).toHaveBeenCalledTimes(1);
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('says Unlock This Study to a free reader on the empty card, and still sends the tap to the gate', async () => {
    mockPremiumPolicy = 'denied';
    const gateCreation = jest.fn(() => false);
    const tree = await mount({ variant: 'empty', gateCreation });

    expect(renderedTexts(tree)).toContain('Unlock This Study');
    expect(renderedTexts(tree)).not.toContain('Start This Study');
    const action = tree.root.findByProps({ accessibilityLabel: 'Unlock This Study: A Quiet Strength' });
    expect(action.props.accessibilityHint).toBe('Shows Premium options for this recommended devotional series');

    act(() => action.props.onPress());
    expect(gateCreation).toHaveBeenCalledTimes(1);
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it.each(['granted', 'unknown'])('keeps Start This Study on the empty card while premium is %s', async (policy) => {
    mockPremiumPolicy = policy;
    const tree = await mount({ variant: 'empty' });

    expect(renderedTexts(tree)).toContain('Start This Study');
    expect(renderedTexts(tree)).not.toContain('Unlock This Study');
    expect(tree.root.findByProps({ accessibilityLabel: 'Start This Study: A Quiet Strength' }).props.accessibilityHint)
      .toBe('Starts generation for this recommended devotional series');
  });

  it.each(['granted', 'unknown'])('keeps Begin the Next Study while premium is %s', async (policy) => {
    mockPremiumPolicy = policy;
    const tree = await mount({ variant: 'completion' });

    expect(renderedTexts(tree)).toContain('Begin the Next Study');
    expect(renderedTexts(tree)).not.toContain('Unlock the Next Study');
    expect(tree.root.findByProps({ accessibilityLabel: 'Begin the Next Study: A Quiet Strength' }).props.accessibilityHint)
      .toBe('Starts generation for this recommended devotional series');
  });

  it('records the real gate action for a free reader who taps a stored pick', async () => {
    mockPremiumPolicy = 'denied';
    const tree = await mount({ storedPick, gateCreation: () => false });

    const action = tree.root.findByProps({ accessibilityLabel: 'Unlock This Study: A Quiet Strength' });
    act(() => action.props.onPress());

    expect(mockTrackPickStart).toHaveBeenCalledWith(expect.objectContaining({ gate_action: 'paywall' }));
  });

  it('keeps the create-your-own link on the completion card while the recommendation loads', async () => {
    mockIsQaToolsEnabled.mockReturnValue(false);
    mockFetch.mockReturnValue(new Promise(() => undefined));
    const onChooseOther = jest.fn();
    const tree = await mount({ variant: 'completion', onChooseOther });

    expect(tree.root.findByProps({ accessibilityLabel: 'Finding a recommended devotional series' })).toBeTruthy();
    act(() => tree.root.findByProps({ accessibilityLabel: 'Create your own series' }).props.onPress());
    expect(onChooseOther).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['is rejected', () => mockFetch.mockRejectedValue(new Error('offline'))],
    ['returns an error status', () => mockFetch.mockResolvedValue({ ok: false, status: 503, json: async () => ({}) })],
  ])('shows the completion fallback once when the request %s', async (_case, failRequest) => {
    mockIsQaToolsEnabled.mockReturnValue(false);
    failRequest();
    const { Text, TouchableOpacity } = jest.requireActual('react-native');
    const onCreateNew = jest.fn();
    const tree = await mount({
      variant: 'completion',
      renderFallback: () => (
        <TouchableOpacity accessibilityLabel="Create a new devotional series" onPress={onCreateNew}>
          <Text>Create series</Text>
        </TouchableOpacity>
      ),
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    const texts = renderedTexts(tree);
    expect(texts.filter((text) => text === 'Create series')).toHaveLength(1);
    expect(texts).not.toContain('Create your own series');
    expect(texts).not.toContain('Finding your next thread.');
    act(() => tree.root.findByProps({ accessibilityLabel: 'Create a new devotional series' }).props.onPress());
    expect(onCreateNew).toHaveBeenCalledTimes(1);
  });

  describe('when an empty Today cannot load its recommendation', () => {
    const mountOffline = async (props = {}) => {
      mockIsQaToolsEnabled.mockReturnValue(false);
      mockFetch.mockRejectedValue(new Error('offline'));
      const tree = await mount({ variant: 'empty', ...props });
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 0));
      });
      return tree;
    };
    const idea = (tree: ReturnType<typeof renderer.create>, name: string) =>
      tree.root.findAll((node: { props: { accessibilityLabel?: string; onPress?: unknown } }) =>
        !!node.props.onPress && !!node.props.accessibilityLabel?.startsWith(`${name}, 7 days`));

    afterEach(() => { mockDevotionals = []; });

    it('offers two of its own themes and starts one like a recommendation', async () => {
      const tree = await mountOffline();
      expect(idea(tree, 'Trust').length).toBeGreaterThan(0);
      act(() => idea(tree, 'Rest')[0].props.onPress());
      expect(mockUpdateUser).toHaveBeenCalledWith({
        selectedTheme: 'rest', selectedType: 'personal', selectedStudySubject: undefined, devotionalLength: 7,
      });
      expect(mockNavigate).toHaveBeenCalledWith({ pathname: '/life-update', params: { next: 'series' } });
    });

    it('leaves out themes the reader has already had', async () => {
      mockDevotionals = [{ themeCategory: 'rest' }];
      const tree = await mountOffline();
      expect(idea(tree, 'Rest')).toHaveLength(0);
      expect(idea(tree, 'Hope').length).toBeGreaterThan(0);
    });

    it('asks the creation gate first', async () => {
      mockUpdateUser.mockClear();
      const tree = await mountOffline({ gateCreation: () => false });
      act(() => idea(tree, 'Rest')[0].props.onPress());
      expect(mockUpdateUser).not.toHaveBeenCalled();
    });
  });

  it('skips the recommendation fetch when storedPick is present', async () => {
    const tree = await mount({
      storedPick,
      gateCreation: () => true,
    });

    expect(mockFetch).not.toHaveBeenCalled();
    expect(tree.root.findByProps({
      accessibilityLabel: 'Start This Study: A Quiet Strength',
    })).toBeTruthy();
  });

  function renderedTexts(tree: ReturnType<typeof renderer.create>): unknown[] {
    const { Text } = require('react-native');
    return tree.root
      .findAllByType(Text)
      .map((node: { props: { children: unknown } }) => node.props.children);
  }

  /** Mounts with a fetched recommendation. Without a body, the test queues the response. */
  async function mountFetched(body?: Record<string, unknown>) {
    mockIsQaToolsEnabled.mockReturnValue(false);
    if (body) mockFetch.mockResolvedValue({ ok: true, json: async () => body });
    const tree = await mount();
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    return tree;
  }

  const fetchedPick = { theme: 'trust', themeName: 'Learning to Trust', type: 'personal', suggestedLength: 7 };

  it('shows the descriptor in place of a stored pick line', async () => {
    const tree = await mount({
      storedPick: { ...storedPick, line: '# Recommendation\n\nBecause this season is asking for patience.' },
    });

    const texts = renderedTexts(tree);
    expect(texts).toContain('A 7-day series on A Quiet Strength — right where you are right now.');
    expect(texts.join(' ')).not.toContain('patience');
  });

  it('shows the descriptor in place of a fetched reason', async () => {
    const tree = await mountFetched({
      ...fetchedPick,
      reason: '# Recommendation\n\nThis series meets you where doubt feels more honest.',
    });

    const texts = renderedTexts(tree);
    expect(texts).toContain('A 7-day series on Learning to Trust — right where you are right now.');
    expect(texts.join(' ')).not.toContain('doubt');
  });

  // Each mount fetches again, and the server writes a new reason each time: a
  // first-person rationale on one fetch, the plain descriptor on the next. A
  // relaunch remounts the card, so the body must not follow the reason.
  it('shows the same descriptor after a relaunch, never the first-person rationale', async () => {
    const descriptor = 'A 7-day series on Learning to Trust — right where you are right now.';
    // Synthetic stand-in for a first-person rationale.
    const rationale = 'Since I know nothing about where you are right now, I picked a study on trust that I think can meet you.';
    mockFetch.mockResolvedValueOnce({ ok: true, json: async () => ({ ...fetchedPick, reason: rationale }) });
    const first = await mountFetched();
    const before = renderedTexts(first);
    act(() => first.unmount());

    mockFetch.mockResolvedValueOnce({ ok: true, json: async () => ({ ...fetchedPick, reason: descriptor }) });
    const after = renderedTexts(await mountFetched());

    expect(mockFetch).toHaveBeenCalledTimes(2);
    expect(before).toContain(descriptor);
    expect(before).not.toContain(rationale);
    expect(after).toEqual(before);
  });

  // The backend theme catalog holds names such as "Honest Before God".
  it('keeps the case of a theme name with a proper noun', async () => {
    const tree = await mountFetched({ ...fetchedPick, theme: 'conviction', themeName: 'Honest Before God', reason: null });

    const texts = renderedTexts(tree);
    expect(texts).toContain('A 7-day series on Honest Before God — right where you are right now.');
    expect(texts.join(' ')).not.toContain('god');
  });

  it.each([
    ['a number', 23],
    ['an object', { name: 'Trust' }],
  ])('renders without a theme name when the fetched one is %s', async (_label, themeName) => {
    const tree = await mountFetched({ ...fetchedPick, themeName, type: 'theme', reason: null });

    expect(renderedTexts(tree)).toContain('A 7-day series on this theme — right where you are right now.');
  });

  it.each([
    ['markdown', '**Trust**\nGod', 'A 7-day series on Trust God — right where you are right now.'],
    ['html', '<b>Trust</b>', 'A new series — right where you are right now.'],
  ])('keeps the fallback plain when the theme name carries %s', async (_label, themeName, expected) => {
    const tree = await mountFetched({ ...fetchedPick, themeName, reason: null });

    expect(renderedTexts(tree)).toContain(expected);
  });

  const pickWithoutLength: Record<string, unknown> = { ...fetchedPick };
  delete pickWithoutLength.suggestedLength;

  it.each([
    ['missing', pickWithoutLength],
    ['null', { ...fetchedPick, suggestedLength: null }],
    ['an unsupported number', { ...fetchedPick, suggestedLength: 21 }],
    ['text', { ...fetchedPick, suggestedLength: '7' }],
  ])('shows the plain descriptor when the fetched length is %s', async (_label, body) => {
    const tree = await mountFetched({ ...body, reason: null });

    const texts = renderedTexts(tree);
    expect(texts).toContain('A new series — right where you are right now.');
    expect(texts.join(' ')).not.toContain('-day series');
  });

  it('shows the descriptor for the QA fixture', async () => {
    const tree = await mount();

    expect(renderedTexts(tree)).toContain('A 7-day series on A Quiet Strength — right where you are right now.');
  });

  it('does not POST /api/jobs on render', async () => {
    await mount({ storedPick, gateCreation: () => true });

    const posts = mockFetch.mock.calls.filter((call) => {
      const init = call[1] as { method?: string } | undefined;
      return init?.method === 'POST' || String(call[0]).includes('/api/jobs');
    });
    expect(posts).toHaveLength(0);
  });

  it('loads the next-series recommendation through authenticatedFetch', async () => {
    mockIsQaToolsEnabled.mockReturnValue(false);
    mockFetch.mockResolvedValue({
      ok: true,
      json: async () => ({
        theme: 'trust',
        themeName: 'Fetched Strength',
        type: 'theme',
        reason: 'Because this season needs courage.',
        suggestedLength: 7,
      }),
    });

    await mount();
    // Let the effect's request chain settle before asserting on the transport.
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(mockAuthenticatedFetch).toHaveBeenCalledWith(
      'https://example.test/api/recommendations/next-series',
      expect.objectContaining({ headers: {} }),
    );
  });
});
