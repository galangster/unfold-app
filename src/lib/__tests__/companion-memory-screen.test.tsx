const mockPush = jest.fn();
const mockDismissTo = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, dismissTo: mockDismissTo }) }));
jest.mock('@/hooks/useGuardedBack', () => ({ useGuardedBack: () => jest.fn() }));
jest.mock('@/lib/dialog', () => ({ showDialog: jest.fn() }));
jest.mock('@/components/light/PageLight', () => ({ PageLight: () => null }));
jest.mock('@/components/ui/EmptyState', () => {
  const { Text } = require('react-native');
  return { EmptyState: ({ title, children }: { title: string; children?: unknown }) => <><Text>{title}</Text>{children}</> };
});
jest.mock('@/components/ui/Toggle', () => ({ Toggle: 'Toggle' }));
jest.mock('@/components/settings/SettingsRow', () => ({ SettingsRow: ({ label, onPress }: { label: string; onPress: () => void }) => {
  const { Text } = require('react-native');
  return <Text onPress={onPress}>{label}</Text>;
} }));
jest.mock('@/components/ui/Toast', () => {
  const { Pressable } = require('react-native');
  return {
    Toast: ({ message, action }: { message: string | null; action: { accessibilityLabel: string; onPress: () => void } }) =>
      (message ? <Pressable accessibilityLabel={action.accessibilityLabel} onPress={action.onPress} /> : null),
  };
});
jest.mock('react-native-safe-area-context', () => {
  const { View } = require('react-native');
  return {
    SafeAreaView: View,
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  };
});

jest.mock('react-native-reanimated', () => {
  const { View, Text: RNText } = require('react-native');
  const chainable = () => {
    const anim: Record<string, unknown> = {};
    for (const method of ['duration', 'delay', 'easing', 'springify', 'damping', 'build']) {
      anim[method] = () => anim;
    }
    return anim;
  };
  return {
    __esModule: true,
    default: { View, Text: RNText, createAnimatedComponent: (c: unknown) => c },
    FadeIn: chainable(),
    FadeInDown: chainable(),
    FadeOut: chainable(),
    LinearTransition: chainable(),
    Easing: {
      out: () => 'out',
      in: () => 'in',
      inOut: () => 'inOut',
      cubic: 'cubic',
      quad: 'quad',
      linear: 'linear',
      ease: 'ease',
      bezier: () => 'bezier',
    },
    runOnJS: (fn: unknown) => fn,
    useSharedValue: (value: unknown) => ({ value }),
    useAnimatedStyle: () => ({}),
    withSpring: (value: unknown) => value,
    withTiming: (value: unknown) => value,
    withSequence: (value: unknown) => value,
    withDelay: (_delay: number, value: unknown) => value,
    interpolateColor: () => '#000000',
    useReducedMotion: () => true,
    ReduceMotion: {},
  };
});

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(),
  selectionAsync: jest.fn(),
  notificationAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
}));

// Every icon renders as a host component named after itself.
jest.mock('@/components/icons', () =>
  new Proxy({}, { get: (_target, prop) => (typeof prop === 'string' ? prop : undefined) }),
);

jest.mock('@/lib/theme', () => ({
  useTheme: () => ({
    colors: new Proxy({}, { get: (_target, prop) => (typeof prop === 'string' ? '#888888' : undefined) }),
    isDark: true,
  }),
}));
jest.mock('@/lib/api-config', () => ({
  PRIMARY_BACKEND_URL: 'https://api.example.test',
  getAuthHeaders: jest.fn(async () => ({ 'Content-Type': 'application/json' })),
}));
jest.mock('@react-native-community/netinfo', () => ({ addEventListener: jest.fn(() => jest.fn()) }));
jest.mock('@/lib/bug-logger', () => ({ logBugError: jest.fn() }));
jest.mock('@/lib/sync-ids', () => ({
  newId: jest.fn(() => `test-id-${Math.random().toString(36).slice(2, 8)}`),
  compositeId: jest.fn((...parts: unknown[]) => parts.join(':')),
}));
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

import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { RememberedLine } from '@/components/companion/RememberedLine';
import CompanionMemoryScreen from '@/app/companion-memory';
import { companionMemory, rememberNotes } from '@/lib/companion-memory';
import { showDialog } from '@/lib/dialog';
import { useUnfoldStore } from '@/lib/store';

const texts = () => companionMemory().notes.map(({ text }) => text);

beforeEach(() => {
  jest.clearAllMocks();
  useUnfoldStore.setState({ user: { name: 'Sam', companionName: 'Grace' } as never, companionName: null });
});

it('shows each note, forgets one, and brings it back', async () => {
  rememberNotes(['Your daughter is Ellie.', 'You work nights.']);
  await render(<CompanionMemoryScreen />);
  await fireEvent.press(screen.getByLabelText('Forget: Your daughter is Ellie.'));
  expect(texts()).toEqual(['You work nights.']);
  await fireEvent.press(screen.getByLabelText('Undo, remember it again'));
  expect(texts()).toHaveLength(2);
});

it('asks before it forgets everything', async () => {
  rememberNotes(['Your daughter is Ellie.']);
  await render(<CompanionMemoryScreen />);
  await fireEvent.press(screen.getByText('Forget everything'));
  expect(texts()).toHaveLength(1);
  const choices = (showDialog as jest.Mock).mock.calls[0][2];
  await React.act(async () => choices[1].onPress());
  expect(texts()).toEqual([]);
  expect(screen.getByText('Nothing yet')).toBeTruthy();
});

it('switches off, and says so', async () => {
  await render(<CompanionMemoryScreen />);
  await fireEvent(screen.getByTestId('companion-memory-toggle'), 'valueChange', false);
  expect(companionMemory().on).toBe(false);
  expect(screen.getByText('Nothing new is kept.')).toBeTruthy();
  await React.act(async () => useUnfoldStore.getState().updateUser({ companionMemory: { on: false, readsNotes: true, notes: [{ id: 'a', text: 'You sing.', at: 1 }] } }));
  expect(screen.getByText('Nothing new is kept, and these notes are not used.')).toBeTruthy();
});

it('keeps the highlights and notes from the companion, and leaves the memory on', async () => {
  await render(<CompanionMemoryScreen />);
  await fireEvent(screen.getByTestId('companion-reads-notes-toggle'), 'valueChange', false);
  expect(companionMemory()).toMatchObject({ on: true, readsNotes: false });
  expect(screen.getByText(/^From this \w+, Grace can’t see .* What you mark in readings is still seen, and so is your journal unless it’s locked\.$/)).toBeTruthy();
});

it('starts a chat from the empty page in the tabs that are there', async () => {
  await render(<CompanionMemoryScreen />);
  await fireEvent.press(screen.getByText('Start a chat'));
  expect(mockDismissTo).toHaveBeenCalledWith('/(tabs)/(ask)');
});

it('goes back to the tabs that are there for what they shared', async () => {
  await render(<CompanionMemoryScreen />);
  await fireEvent.press(screen.getByText('What you shared'));
  expect(mockDismissTo).toHaveBeenCalledWith({ pathname: '/(tabs)/(you)/settings', params: { section: 'readings' } });
  expect(mockPush).not.toHaveBeenCalled();
});

it('says under a reply what it kept, until the note is forgotten', async () => {
  const ids = rememberNotes(['Your daughter is Ellie.']).map(({ id }) => id);
  await render(<RememberedLine notes={ids} />);
  await fireEvent.press(screen.getByLabelText('Remembered: Your daughter is Ellie.'));
  expect(mockPush).toHaveBeenCalledWith('/companion-memory');
  await React.act(async () => useUnfoldStore.setState({ user: { name: 'Sam' } as never }));
  expect(screen.queryByTestId('companion-remembered')).toBeNull();
});
