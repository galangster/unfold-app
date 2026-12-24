/**
 * The wait for the first reading. The opening lines play once in about ten
 * seconds; the job can take minutes. Words must stay on screen until it lands,
 * and a reading that is already here is never held back by them.
 */
import React from 'react';
import { AccessibilityInfo } from 'react-native';
import { Colors } from '@/constants/colors';

const renderer = require('react-test-renderer');
const { act } = renderer;

const mockPoll = jest.fn();
const mockFind = jest.fn();
const mockRetry = jest.fn();
let mockDay: { title?: string; scriptureReference?: string } = {};
jest.mock('@/lib/generation-api', () => ({
  ApiError: class ApiError extends Error {},
  findCompletedJob: () => mockFind(),
  pollJobStatus: (...args: unknown[]) => mockPoll(...args),
  retryJob: () => mockRetry(),
}));
jest.mock('@/lib/generation-session', () => ({
  captureSyncSession: () => 1,
  isGenerationSessionInvalidatedError: () => false,
  isSyncSessionCurrent: () => true,
}));
jest.mock('@/lib/mmkv-storage', () => ({
  getDeviceId: () => 'device-1',
  mmkvStorage: { getItem: () => null, setItem: jest.fn(), removeItem: jest.fn() },
}));
jest.mock('@/lib/onboarding-generation-result', () => ({
  buildOnboardingSampleDevotionalId: () => 'sample-1',
  normalizeOnboardingGenerationJobResult: () => ({
    devotionalId: 'sample-1',
    devotionalDay: mockDay,
  }),
  normalizeOnboardingSubmitResult: (value: unknown) => value,
}));
jest.mock('@/hooks/useSuccessRevealCue', () => ({ useSuccessRevealCue: jest.fn() }));
jest.mock('@/hooks/useRevealActivity', () => ({ useRevealActivity: () => false }));
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ reducedMotion: true }) }));
jest.mock('@/components/light/LinesToCome', () => ({ LinesToCome: () => null }));
jest.mock('@/components/reveal/RevealBackdrop', () => ({ RevealGradientSurface: () => null }));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ isDark: true, colors: {} }) }));
jest.mock('@/components/ui/Button', () => {
  const { Text } = require('react-native');
  return { Button: ({ label, onPress }: { label: string; onPress: () => void }) => <Text onPress={onPress}>{label}</Text> };
});
jest.mock('react-native-reanimated', () => {
  const { View, Text } = require('react-native');
  const chain: any = new Proxy(() => chain, { get: () => () => chain });
  return {
    __esModule: true,
    default: { View, Text, createAnimatedComponent: (c: unknown) => c },
    useSharedValue: (value: unknown) => ({ value }),
    useAnimatedStyle: () => ({}),
    useReducedMotion: () => true,
    withTiming: (value: unknown) => value,
    withRepeat: (value: unknown) => value,
    cancelAnimation: jest.fn(),
    Easing: { linear: 0, bezier: () => 0, inOut: () => 0, out: () => 0, in: () => 0, ease: 0, sin: 0 },
    FadeIn: chain,
    FadeOut: chain,
  };
});
jest.mock('expo-haptics', () => ({ impactAsync: jest.fn(), ImpactFeedbackStyle: {} }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

import { DevotionalSegue } from '../DevotionalSegue';

const WAIT = 'Still writing. This can take a few minutes.';
const LEAVE = 'You can leave Unfold if you like. Your reading will be here when you come back.';
const seen = (tree: any) => JSON.stringify(tree.toJSON());
const pass = async (ms: number) => {
  for (let left = ms; left > 0; left -= 500) {
    await act(async () => { jest.advanceTimersByTime(Math.min(left, 500)); });
  }
};

describe('waiting for the first reading', () => {
  let tree: any;
  let announce: jest.SpyInstance;
  const onContinueWithout = jest.fn();

  beforeEach(async () => {
    jest.useFakeTimers();
    announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
    onContinueWithout.mockReset();
    mockDay = { title: "God's door was never locked", scriptureReference: 'Lamentations 3:22' };
    mockFind.mockReset().mockResolvedValue(null);
    mockRetry.mockReset();
    mockPoll.mockReset().mockResolvedValue({ status: 'processing' });
    await act(async () => {
      tree = renderer.create(
        <DevotionalSegue name="Sam" colors={Colors} jobId="job-1" devotionalId="sample-1"
          onDevotionalReady={jest.fn()} onContinue={jest.fn()} onContinueWithout={onContinueWithout} />,
      );
    });
  });

  afterEach(() => {
    act(() => tree.unmount());
    announce.mockRestore();
    jest.useRealTimers();
  });

  it('keeps words on screen after the opening lines, and says them once', async () => {
    await pass(9_000);
    expect(seen(tree)).not.toContain(WAIT);
    await pass(2_500);
    expect(seen(tree)).toContain(WAIT);
    expect(seen(tree)).not.toContain(LEAVE);
    await pass(20_000);
    expect(seen(tree)).toContain(WAIT);
    expect(seen(tree)).toContain(LEAVE);
    await pass(120_000);
    expect(seen(tree)).toContain(WAIT);
    expect(announce.mock.calls.map(([line]) => line)).toEqual([WAIT, LEAVE]);
  });

  it('gives way to the reading when it lands', async () => {
    await pass(20_000);
    mockPoll.mockResolvedValue({ status: 'complete' });
    await pass(4_000);
    expect(seen(tree)).toContain('Your first devotional is ready.');
    expect(seen(tree)).not.toContain(WAIT);
    expect(announce.mock.calls.map(([line]) => line)).toEqual([WAIT, 'Your first devotional is ready.']);
  });

  it('has the reader’s name on the page, then the reading’s own', async () => {
    await pass(500);
    expect(seen(tree)).toContain('A reading for Sam');
    mockPoll.mockResolvedValue({ status: 'complete' });
    await pass(4_000);
    expect(seen(tree)).not.toContain('A reading for Sam');
    expect(seen(tree)).toContain('God’s door was never locked');
    expect(seen(tree)).toContain('Lamentations 3:22');
  });

  it('doesn’t hold back a reading that is already here', async () => {
    act(() => tree.unmount());
    mockPoll.mockResolvedValue({ status: 'complete' });
    const onDevotionalReady = jest.fn();
    await act(async () => {
      tree = renderer.create(
        <DevotionalSegue name="" colors={Colors} jobId="job-1" devotionalId="sample-1"
          onDevotionalReady={onDevotionalReady} onContinue={jest.fn()} onContinueWithout={onContinueWithout} />,
      );
    });
    await pass(1_500);
    expect(onDevotionalReady).toHaveBeenCalledTimes(1);
    expect(seen(tree)).toContain('We’re writing your first devotional.');
    expect(seen(tree)).not.toContain('A reading for');
    await pass(1_500);
    expect(seen(tree)).toContain('Your first devotional is ready.');
  });

  it('shows a reading that was finished while the reader was away', async () => {
    act(() => tree.unmount());
    mockFind.mockResolvedValue({ jobId: 'job-0', status: 'complete' });
    await act(async () => {
      tree = renderer.create(
        <DevotionalSegue name="Sam" colors={Colors} jobId={null} submitFallback={jest.fn()}
          onDevotionalReady={jest.fn()} onContinue={jest.fn()} onContinueWithout={onContinueWithout} />,
      );
    });
    await pass(3_000);
    expect(seen(tree)).toContain('God’s door was never locked');
    expect(seen(tree)).toContain('Lamentations 3:22');
  });

  it('shows the reading that a second try brings', async () => {
    mockPoll.mockResolvedValue({ status: 'failed', canRetry: true });
    await pass(4_000);
    mockRetry.mockResolvedValue({ jobId: 'job-2' });
    mockPoll.mockResolvedValue({ status: 'complete' });
    await act(async () => { tree.root.findAll((n: any) => n.props.onPress && n.props.children === 'Try again')[0].props.onPress(); });
    await pass(4_000);
    expect(seen(tree)).toContain('God’s door was never locked');
  });

  it('is still a page with a heading when the reading has no name', async () => {
    mockDay = {};
    mockPoll.mockResolvedValue({ status: 'complete' });
    await pass(4_000);
    const heading = tree.root.findAll((n: any) => n.type === 'Text' && n.props.accessibilityRole === 'header');
    expect(heading.map((n: any) => n.props.children)).toEqual(['Your first devotional is ready.']);
  });

  it('lets the reader go on when the reading fails for good', async () => {
    mockPoll.mockResolvedValue({ status: 'failed', canRetry: false });
    await pass(20_000);
    expect(seen(tree)).toContain('We couldn’t finish that reading.');
    const labels = () => tree.root.findAll((n: any) => typeof n.type === 'string' && typeof n.props.children === 'string').map((n: any) => n.props.children);
    expect(labels()).not.toContain('Try again');
    expect(seen(tree)).toContain('trying again won’t help');
    expect(seen(tree)).toContain('Your answers are saved, and you can finish setting up without this reading.');
    const skip = tree.root.findAll((n: any) => n.props.onPress && n.props.children === 'Continue without it')[0];
    act(() => skip.props.onPress());
    expect(onContinueWithout).toHaveBeenCalledTimes(1);
  });
});
