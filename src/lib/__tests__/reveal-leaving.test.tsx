/** How the reveal's curtain is let go: it leaves once, whatever else touches it, and only then does the reading open. */
import React from 'react';

// react-test-renderer types are not installed in this app; keep this aligned
// with the existing component-test pattern.
const renderer = require('react-test-renderer');
const { act } = renderer;

const mockRouterReplace = jest.fn();
let mockRevealParams: Record<string, string> = {};

jest.mock('expo-router', () => ({
  useRouter: () => ({ replace: mockRouterReplace, push: jest.fn() }),
  useLocalSearchParams: () => mockRevealParams,
}));

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

let mockLift: any;
const mockTiming = jest.fn();
const mockPans: { enabled: boolean; [step: string]: any }[] = [];
jest.mock('react-native-reanimated', () => {
  const { View, Text } = require('react-native');
  const chainable = () => {
    const anim: Record<string, unknown> = {};
    for (const method of ['duration', 'delay', 'easing']) anim[method] = () => anim;
    return anim;
  };
  return {
    __esModule: true,
    default: { View, Text },
    FadeIn: chainable(),
    Easing: { bezier: (...points: number[]) => points, out: () => 'out', in: () => 'in', inOut: () => 'inOut', cubic: 'cubic', ease: 'ease' },
    useSharedValue: (value: unknown) => require('react').useRef({ value }).current,
    useAnimatedStyle: () => ({}),
    withRepeat: (value: unknown) => value,
    withTiming: (...asked: unknown[]) => { mockTiming(...asked); return asked[0]; },
    withDelay: (_delay: number, value: unknown) => value,
    withSpring: (value: unknown) => value,
    runOnJS: (fn: (...args: unknown[]) => unknown) => fn,
    cancelAnimation: () => undefined,
  };
});

jest.mock('react-native-gesture-handler', () => ({
  Gesture: {
    Pan: () => {
      const gesture: any = { enabled: true };
      const pan: any = { enabled: (on: boolean) => { gesture.enabled = on; return pan; } };
      for (const step of ['onBegin', 'onUpdate', 'onEnd']) pan[step] = (does: unknown) => { gesture[step] = does; return pan; };
      mockPans.push(gesture);
      return pan;
    },
  },
  GestureDetector: ({ children }: { children: React.ReactNode }) => children,
}));

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(),
  notificationAsync: jest.fn(),
  selectionAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success' },
}));

jest.mock('@/components/icons', () => ({ CaretUp: () => null }));
jest.mock('@/components/ScatterTitle', () => ({ ScatterTitle: () => null }));
jest.mock('@/components/ShimmerText', () => ({ ShimmerText: () => null }));
jest.mock('@/components/reveal/MorningLines', () => ({ MorningLines: (props: unknown) => { mockLift = props; return null; } }));
jest.mock('@/hooks/useSuccessRevealCue', () => ({ useSuccessRevealCue: () => undefined }));
jest.mock('@/hooks/useRevealActivity', () => ({ useRevealActivity: () => true }));
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ reducedMotion: false }) }));
jest.mock('@/lib/theme', () => ({
  useTheme: () => ({
    colors: new Proxy({}, { get: (_target, prop) => (typeof prop === 'string' ? '#888888' : undefined) }),
    isDark: true,
  }),
}));
jest.mock('@/lib/day-unlock-telemetry', () => ({ reportReadyPushForLockedDay: jest.fn() }));
// The reveal pulls a series it does not hold; the sync module reads the app version.
jest.mock('expo-application', () => ({ nativeApplicationVersion: '1.0.0', nativeBuildVersion: '1' }));
jest.mock('@/lib/logger', () => ({ logger: { log: jest.fn(), warn: jest.fn(), error: jest.fn() } }));
jest.mock('@/lib/bug-logger', () => ({ logBugError: jest.fn(), logBugEvent: jest.fn() }));
jest.mock('@/lib/mmkv-storage', () => {
  const store = new Map<string, string>();
  return {
    mmkvStorage: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => { store.set(key, value); },
      removeItem: (key: string) => { store.delete(key); },
    },
    getDeviceId: () => 'test-device-id',
    getSharedEncryptionKey: () => 'test-key',
    isRecoverySession: () => false,
  };
});

/* eslint-disable import/first -- imports must run after the module mocks are registered. */
import RevealScreen from '../../app/reveal';
import { useUnfoldStore, type Devotional } from '@/lib/store';
/* eslint-enable import/first */

const SERIES = {
  id: 'series', title: 'Series', totalDays: 7, currentDay: 1, generationMode: 'progressive',
  createdAt: '2026-09-20T00:00:00.000Z', seriesStartDate: '2026-09-20T00:00:00.000Z', updatedAt: '2026-09-20T00:00:00.000Z',
  userContext: { name: '', aboutMe: '', currentSituation: '', emotionalState: '' },
  days: [{ id: 'day-1', devotionalId: 'series', dayNumber: 1, title: 'Day 1', scriptureReference: 'Psalm 23', scriptureText: 'x', bodyText: 'x', quotableLine: 'x', isRead: false }],
} as unknown as Devotional;

let tree: any;
const lift = () => mockLift.lift.value as number;
const pan = () => mockPans.findLast(({ enabled }) => enabled)!;
const swipe = (translationY: number, velocityY = 0) => act(() => {
  pan().onBegin();
  pan().onUpdate({ translationY });
  pan().onEnd({ translationY, velocityY });
});
/** Moves toward the top of the page, which open the reading once they are done. */
const leaves = () => mockTiming.mock.calls.filter(([to, , done]) => to < -100 && done);

beforeEach(() => {
  jest.clearAllMocks();
  mockPans.length = 0;
  useUnfoldStore.getState().reset();
  useUnfoldStore.setState({ devotionals: [SERIES], currentDevotionalId: 'series' });
  mockRevealParams = { devotionalId: 'series', dayNumber: '1', seriesTitle: 'Series', dayTitle: 'Day 1', totalDays: '7' };
  act(() => { tree = renderer.create(<RevealScreen />); });
});
afterEach(() => act(() => tree.unmount()));

it('goes back under a short swipe', () => {
  swipe(-119, -900);
  expect(leaves()).toHaveLength(0);
  expect(lift()).toBe(0);
});

it('leaves at the speed it was let go, and opens the reading once it is gone', () => {
  swipe(-150);
  const [[, slow, done]] = leaves();
  expect(slow.easing[1]).toBe(0);
  expect(mockRouterReplace).not.toHaveBeenCalled();
  act(() => done(true));
  expect(mockRouterReplace).toHaveBeenCalledTimes(1);
});

it('carries a flick on, but never faster than calm', () => {
  swipe(-150, -9000);
  expect(leaves()[0][1].easing[1]).toBeCloseTo(1.6 / 3);
});

it('cannot be held back or started again once it is leaving', () => {
  swipe(-150);
  const away = lift();
  swipe(-30);
  swipe(-200);
  act(() => tree.root.findByProps({ accessibilityLabel: "Reveal today's reading" }).props.onPress());
  expect(lift()).toBe(away);
  expect(leaves()).toHaveLength(1);
  act(() => leaves()[0][2](true));
  expect(mockRouterReplace).toHaveBeenCalledTimes(1);
});

it('leaves the same way from the button', () => {
  act(() => tree.root.findByProps({ accessibilityLabel: "Reveal today's reading" }).props.onPress());
  expect(leaves()).toHaveLength(1);
  act(() => leaves()[0][2](true));
  expect(mockRouterReplace).toHaveBeenCalledTimes(1);
});
