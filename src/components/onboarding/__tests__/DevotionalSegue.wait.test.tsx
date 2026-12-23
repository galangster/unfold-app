/**
 * The wait for the first reading. The opening lines play once in about eleven
 * seconds; the job can take minutes. Words must stay on screen until it lands.
 */
import React from 'react';
import { AccessibilityInfo } from 'react-native';
import { Colors } from '@/constants/colors';

const renderer = require('react-test-renderer');
const { act } = renderer;

const mockPoll = jest.fn();
jest.mock('@/lib/generation-api', () => ({
  ApiError: class ApiError extends Error {},
  findCompletedJob: jest.fn(async () => null),
  pollJobStatus: (...args: unknown[]) => mockPoll(...args),
  retryJob: jest.fn(),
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
  normalizeOnboardingGenerationJobResult: () => ({ devotionalId: 'sample-1', day: {} }),
  normalizeOnboardingSubmitResult: (value: unknown) => value,
}));
jest.mock('@/hooks/useSuccessRevealCue', () => ({ useSuccessRevealCue: jest.fn() }));
jest.mock('@/hooks/useRevealActivity', () => ({ useRevealActivity: () => false }));
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ reducedMotion: true }) }));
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
    await pass(10_000);
    expect(seen(tree)).not.toContain(WAIT);
    await pass(3_000);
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
