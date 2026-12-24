/**
 * The onboarding devotional is read today but does not count toward the
 * streak. Today's rhythm card, its spoken label and Streak Settings all say
 * the streak starts with tomorrow's reading, before and after a relaunch.
 */
/* eslint-disable @typescript-eslint/no-require-imports, import/first */
import React from 'react';

const renderer = require('react-test-renderer');
const { act } = renderer;

jest.mock('react-native-mmkv', () => ({
  MMKV: jest.fn().mockImplementation(() => {
    const values = new Map<string, string>();
    return {
      getString: jest.fn((key: string) => values.get(key)),
      set: jest.fn((key: string, value: string) => values.set(key, value)),
      delete: jest.fn((key: string) => values.delete(key)),
    };
  }),
}));

jest.mock('../../lib/api-config', () => ({
  PRIMARY_BACKEND_URL: 'https://example.test',
  getAuthHeaders: jest.fn(async () => ({ 'Content-Type': 'application/json' })),
}));

jest.mock('@react-native-community/netinfo', () => ({
  addEventListener: jest.fn(() => jest.fn()),
}));

jest.mock('../../lib/bug-logger', () => ({
  logBugError: jest.fn(),
  logBugEvent: jest.fn(),
}));

jest.mock('../../lib/mmkv-storage', () => {
  const values = new Map<string, string>();
  return {
    mmkvStorage: {
      getItem: jest.fn((key: string) => values.get(key) ?? null),
      setItem: jest.fn((key: string, value: string) => values.set(key, value)),
      removeItem: jest.fn((key: string) => values.delete(key)),
    },
    getDeviceId: jest.fn(() => 'test-device-id'),
    getSharedEncryptionKey: jest.fn(() => 'test-key'),
    isRecoverySession: jest.fn(() => false),
  };
});

jest.mock('react-native-reanimated', () => {
  const { View } = require('react-native');
  const animation: Record<string, unknown> = {};
  animation.duration = () => animation;
  animation.delay = () => animation;
  animation.easing = () => animation;
  return {
    __esModule: true,
    default: { View },
    FadeIn: animation,
    FadeInDown: animation,
    FadeOut: animation,
    useReducedMotion: () => true,
    Easing: { bezier: () => 'bezier', out: () => 'out', in: () => 'in', inOut: () => 'inOut', cubic: 'cubic' },
  };
});

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: require('react-native').View,
}));

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: 'light' },
}));

jest.mock('@/components/icons', () => new Proxy({}, { get: () => () => null }));

jest.mock('@/components/ui/GlassSurface', () => ({
  GlassSurface: ({ children }: { children?: React.ReactNode }) => require('react').createElement(
    require('react-native').View,
    null,
    children,
  ),
}));

jest.mock('@/components/ui', () => ({
  alpha: (color: string, opacity: number) => `${color}:${opacity}`,
  Button: ({ label, onPress }: { label: string; onPress: () => void }) => require('react').createElement(
    require('react-native').Text,
    { onPress, accessibilityRole: 'button' },
    label,
  ),
}));

const mockDismissTo = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ dismissTo: mockDismissTo }) }));

jest.mock('@/lib/theme', () => ({
  useTheme: () => ({
    isDark: true,
    colors: {
      accent: '#c8a55c',
      background: '#0a0a0a',
      backgroundElevated: '#181614',
      border: '#2c2823',
      text: '#f5f0e8',
      textHint: '#7d7368',
      textMuted: '#b9ad9e',
      textSubtle: '#8c8176',
    },
  }),
}));

jest.mock('@/hooks/useGuardedBack', () => ({ useGuardedBack: () => jest.fn() }));
jest.mock('@/hooks/usePremiumAccessPolicy', () => ({ usePremiumAccessPolicy: () => 'denied' }));

import { StreakBox } from '../StreakBox';
import { StreakSky } from '../light/StreakSky';
import StreakSettingsScreen from '../../app/streak-settings';
import { hasReadDevotionalToday } from '@/lib/home-devotional-state';
import { persistOnboardingFirstReading } from '@/lib/onboarding-first-reading';
import { flushUnfoldStorePersist, useUnfoldStore, type DevotionalDay } from '@/lib/store';
import { RHYTHM_LINES, rhythmLine } from '@/constants/daily-copy';
import { copyVariationFor } from '@/lib/copy-variation';

const SAMPLE_ID = 'onboarding-sample-streak-copy';
const STARTS_TOMORROW = 'Your streak starts with tomorrow’s reading.';
/** The rhythm lines for a streak of zero with nothing read today; the bag picks one per day. */
const BEGIN_LINES: readonly string[] = RHYTHM_LINES.begin;
const showsBeginLine = (texts: string[]) => texts.some((text) => BEGIN_LINES.includes(text));

const firstDay: DevotionalDay = {
  dayNumber: 1,
  title: 'Synthetic First Reading',
  scriptureReference: 'Psalm 23:1',
  scriptureText: 'Synthetic scripture text.',
  bodyText: 'Synthetic devotional body.',
  quotableLine: 'Synthetic quotable line.',
  isRead: false,
};

function readFirstDevotionalInOnboarding() {
  expect(persistOnboardingFirstReading({ id: SAMPLE_ID, day: firstDay })).toBe(true);
  useUnfoldStore.getState().markDayAsRead(SAMPLE_ID, 1);
}

async function relaunch() {
  flushUnfoldStorePersist();
  await useUnfoldStore.persist.rehydrate();
}

function texts(tree: ReturnType<typeof renderer.create>): string[] {
  const { Text } = require('react-native');
  return tree.root.findAllByType(Text).map((node: { props: { children: unknown } }) => (
    ([] as unknown[]).concat(node.props.children).join('')
  ));
}

/** What Today renders: the store's streak and the store's read-today answer. */
function renderTodayRhythm() {
  const state = useUnfoldStore.getState();
  const hasReadToday = hasReadDevotionalToday({
    devotionals: state.devotionals,
    currentDevotionalId: state.currentDevotionalId,
  });
  let tree!: ReturnType<typeof renderer.create>;
  act(() => {
    tree = renderer.create(<StreakBox streakCount={state.streakCurrent} hasReadToday={hasReadToday} />);
  });
  const label = tree.root.findByProps({ accessibilityRole: 'button' }).props.accessibilityLabel as string;
  const rendered = { texts: texts(tree), label };
  act(() => tree.unmount());
  return rendered;
}

function renderStreakSettings() {
  let tree!: ReturnType<typeof renderer.create>;
  act(() => {
    tree = renderer.create(<StreakSettingsScreen />);
  });
  const rendered = texts(tree);
  act(() => tree.unmount());
  return rendered;
}

describe('streak copy after the onboarding devotional', () => {
  beforeEach(() => {
    useUnfoldStore.getState().reset();
    flushUnfoldStorePersist();
  });

  it('says the streak starts tomorrow on Today and in Streak Settings, before and after a relaunch', async () => {
    readFirstDevotionalInOnboarding();
    expect(useUnfoldStore.getState().streakCurrent).toBe(0);

    const todayBefore = renderTodayRhythm();
    const settingsBefore = renderStreakSettings();

    await relaunch();
    expect(useUnfoldStore.getState().streakCurrent).toBe(0);
    const todayAfter = renderTodayRhythm();
    const settingsAfter = renderStreakSettings();

    for (const today of [todayBefore, todayAfter]) {
      expect(today.texts).toContain(STARTS_TOMORROW);
      expect(today.texts).toContain('0');
      expect(showsBeginLine(today.texts)).toBe(false);
      expect(today.label).toContain(STARTS_TOMORROW);
      expect(today.label).not.toContain('Today is complete.');
    }
    for (const settings of [settingsBefore, settingsAfter]) {
      expect(settings).toContain(STARTS_TOMORROW);
      expect(settings).not.toContain('It starts with one reading.');
    }
    expect(todayAfter).toEqual(todayBefore);
    expect(settingsAfter).toEqual(settingsBefore);
  });

  it('names each streak fact in words, and offers no freeze countdown without Premium', () => {
    useUnfoldStore.setState({ streakCurrent: 6, streakLongest: 1, streakFreezes: 0, streakLastReadDate: new Date().toISOString() });
    const settings = renderStreakSettings();
    expect(settings).toEqual(expect.arrayContaining(['1 day to Glow', 'Read today', 'Best streak', '1 day', 'Weekly grace day']));
    expect(settings).not.toContain('Next freeze');
    expect(settings).not.toContain('Freezes saved');
  });

  // Streak Settings can stay mounted overnight. Yesterday's reading must not
  // keep the starts-tomorrow line once the local date moves on.
  it('drops the starts-tomorrow line in an open Streak Settings after local midnight', () => {
    jest.useFakeTimers({ now: new Date(2026, 4, 10, 23, 59, 50) });
    let tree!: ReturnType<typeof renderer.create>;
    try {
      readFirstDevotionalInOnboarding();
      act(() => {
        tree = renderer.create(<StreakSettingsScreen />);
      });
      expect(texts(tree)).toContain(STARTS_TOMORROW);

      act(() => {
        jest.advanceTimersByTime(20_000);
      });

      const afterMidnight = texts(tree);
      expect(afterMidnight).not.toContain(STARTS_TOMORROW);
      expect(afterMidnight).toContain('Go to Today');
    } finally {
      act(() => tree?.unmount());
      jest.useRealTimers();
    }
  });

  // Today can stay mounted overnight too. The rhythm line is drawn by local
  // day, so it moves on at midnight even when the streak and the read state
  // hold still.
  it('draws the next day’s rhythm line in an open Today after local midnight', () => {
    jest.useFakeTimers({ now: new Date(2026, 4, 10, 23, 59, 50) });
    let tree!: ReturnType<typeof renderer.create>;
    try {
      act(() => {
        tree = renderer.create(<StreakBox streakCount={0} hasReadToday={false} />);
      });
      const before = texts(tree).find((text) => BEGIN_LINES.includes(text));

      act(() => {
        jest.advanceTimersByTime(20_000);
      });

      const after = texts(tree).find((text) => BEGIN_LINES.includes(text));
      expect(before).toBe(rhythmLine(0, copyVariationFor(new Date(2026, 4, 10, 12))));
      expect(after).toBe(rhythmLine(0, copyVariationFor(new Date(2026, 4, 11, 12))));
      expect(after).not.toBe(before);
    } finally {
      act(() => tree?.unmount());
      jest.useRealTimers();
    }
  });

  it('keeps the begin-today copy for a reader with nothing read today', () => {
    const today = renderTodayRhythm();
    expect(showsBeginLine(today.texts)).toBe(true);
    expect(today.label).toContain('Today is not complete yet.');
    const settings = renderStreakSettings();
    expect(settings).toContain('It starts with one reading.');
    // No zero, and no levels to climb before there is anything to count.
    expect(settings).not.toContain('0');
    expect(settings).not.toContain('Glow');
  });

  it('gives a reader with no streak a way to start, and no card of zeros', () => {
    let tree!: ReturnType<typeof renderer.create>;
    act(() => {
      tree = renderer.create(<StreakSettingsScreen />);
    });
    expect(texts(tree)).not.toContain('Best streak');
    act(() => tree.root.findByProps({ accessibilityRole: 'button', children: 'Go to Today' }).props.onPress());
    expect(mockDismissTo).toHaveBeenCalledWith('/(tabs)/(today)');
    act(() => tree.unmount());
  });

  it('invites a reader whose streak ended to start again, with no zero to look at', () => {
    useUnfoldStore.setState({ streakCurrent: 0, streakLongest: 5, streakLastReadDate: new Date(2026, 0, 5).toISOString() });
    const settings = renderStreakSettings();
    expect(settings).toContain('Start again with one reading.');
    expect(settings).toContain('5 days');
    expect(settings).not.toContain('0');
  });

  it('leads with the days kept and what is ahead, and with a way to today’s reading until it is done', () => {
    useUnfoldStore.setState({ streakCurrent: 12, streakLongest: 12, streakLastReadDate: new Date(2026, 0, 5).toISOString() });
    const before = renderStreakSettings();
    expect(before).toEqual(expect.arrayContaining(['12 days', '18 days to Shine', 'Go to Today']));

    useUnfoldStore.setState({ streakLastReadDate: new Date().toISOString() });
    expect(renderStreakSettings()).not.toContain('Go to Today');
  });

  it('looks to the next hundred past the last level', () => {
    useUnfoldStore.setState({ streakCurrent: 120, streakLongest: 120, streakLastReadDate: new Date().toISOString() });
    expect(renderStreakSettings()).toContain('80 days to day 200');
  });

  it('gives the ring what it draws, and reads the whole scene out as one sentence', () => {
    useUnfoldStore.setState({ streakCurrent: 12, streakLongest: 12, streakLastReadDate: new Date(2026, 0, 5).toISOString() });
    let tree!: ReturnType<typeof renderer.create>;
    act(() => { tree = renderer.create(<StreakSettingsScreen />); });
    expect(tree.root.findByType(StreakSky).props).toMatchObject({ days: 12, toward: 30, waits: true });
    expect(tree.root.findAllByProps({ accessibilityLabel: '12 days in a row. Glow. 18 days to Shine. Not read yet today' }).length).toBeGreaterThan(0);
    act(() => useUnfoldStore.setState({ streakLastReadDate: new Date().toISOString() }));
    expect(tree.root.findByType(StreakSky).props.waits).toBe(false);
    act(() => tree.unmount());
  });

  it('says the streak starts tomorrow when today’s reading was in another series', () => {
    readFirstDevotionalInOnboarding();
    useUnfoldStore.setState({ currentDevotionalId: null });
    expect(renderStreakSettings()).toContain(STARTS_TOMORROW);
  });

  it('offers no start button once today is read', () => {
    readFirstDevotionalInOnboarding();
    expect(renderStreakSettings()).not.toContain('Go to Today');
  });
});
