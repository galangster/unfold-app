/** An answer being written, with the real store changing under it. */
import React from 'react';
import { AppState, TextInput } from 'react-native';

const renderer = require('react-test-renderer');
const { act } = renderer;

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
jest.mock('@/lib/api-config', () => ({ PRIMARY_BACKEND_URL: 'https://example.test', getAuthHeaders: async () => ({}) }));
jest.mock('@react-native-community/netinfo', () => ({ addEventListener: jest.fn(() => jest.fn()) }));
jest.mock('@/lib/bug-logger', () => ({ logBugError: jest.fn() }));
jest.mock('@/lib/theme', () => ({
  useTheme: () => ({ colors: new Proxy({}, { get: () => '#888888' }) }),
}));
jest.mock('@/lib/useReadingFont', () => ({ useReadingFont: () => 'System' }));
let mockPolicy = 'granted';
jest.mock('@/hooks/usePremiumAccessPolicy', () => ({ usePremiumAccessPolicy: () => mockPolicy }));
jest.mock('@/components/icons', () => new Proxy({}, { get: () => () => null }));
jest.mock('@/components/motion/DrawnCheck', () => ({ DrawnCheck: () => null }));
jest.mock('expo-haptics', () => ({ ImpactFeedbackStyle: { Light: 'light' }, impactAsync: jest.fn() }));
jest.mock('react-native-reanimated', () => {
  const { View } = require('react-native');
  const chain: Record<string, unknown> = {};
  chain.duration = () => chain;
  chain.delay = () => chain;
  chain.easing = () => chain;
  return {
    __esModule: true,
    default: { View, createAnimatedComponent: (component: unknown) => component },
    FadeIn: chain,
    FadeInDown: chain,
    LayoutAnimationConfig: function LayoutAnimationConfig({ children }: { children: React.ReactNode }) {
      return children;
    },
    Easing: { bezier: () => (value: number) => value, cubic: 'cubic', out: () => 'out', in: () => 'in', inOut: () => 'inOut' },
    useReducedMotion: () => true,
  };
});

import { useUnfoldStore } from '@/lib/store';
import { InlineReflectionJournal } from '../InlineReflectionJournal';

const DAY = { devotionalId: 'synthetic-series', dayNumber: 2 };
const QUESTION = 'What stood out?';
const answer = () => useUnfoldStore.getState().journalEntries[0]?.questionResponses?.[0]?.response;

function mount() {
  let tree: any;
  act(() => {
    tree = renderer.create(<InlineReflectionJournal questions={[QUESTION]} {...DAY} onOpenFullJournal={jest.fn()} />);
  });
  return tree;
}
const input = (tree: any) => tree.root.findAllByType(TextInput)[0];

describe('an answer being written while the store changes', () => {
  const listeners: ((state: string) => void)[] = [];

  beforeEach(() => {
    jest.useFakeTimers();
    mockPolicy = 'granted';
    listeners.length = 0;
    useUnfoldStore.getState().reset();
    useUnfoldStore.setState({ devotionals: [{ id: DAY.devotionalId, title: 'Synthetic', totalDays: 7, currentDay: 2, days: [] }] } as never);
    jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, listener: (state: string) => void) => {
      listeners.push(listener);
      return { remove: jest.fn() };
    }) as never);
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  it('is not joined to itself when the app is put away on a keystroke', () => {
    const tree = mount();
    act(() => { input(tree).props.onChangeText('Grace is'); });
    act(() => { jest.advanceTimersByTime(1000); });
    act(() => {
      input(tree).props.onChangeText('Grace is en');
      for (const listener of listeners) listener('inactive');
    });
    expect(input(tree).props.value).toBe('Grace is en');
    act(() => { input(tree).props.onChangeText('Grace is enough'); });
    act(() => { jest.advanceTimersByTime(1000); });
    expect(answer()).toBe('Grace is enough');
    act(() => tree.unmount());
  });

  it('takes in the lines another device wrote', () => {
    const tree = mount();
    act(() => { input(tree).props.onChangeText('First.'); });
    act(() => { jest.advanceTimersByTime(1000); });
    act(() => { input(tree).props.onChangeText('First.\nMine.'); });
    act(() => {
      useUnfoldStore.setState((state) => ({
        journalEntries: state.journalEntries.map((entry) => ({
          ...entry, questionResponses: [{ question: QUESTION, response: 'First.\nFrom the phone.' }],
        })),
      }));
    });
    act(() => { jest.advanceTimersByTime(3000); });
    expect(answer()?.split('\n').sort()).toEqual(['First.', 'From the phone.', 'Mine.']);
    act(() => tree.unmount());
  });

  it('can be written before the subscription check answers', () => {
    mockPolicy = 'unknown';
    const tree = mount();
    expect(input(tree).props.editable).toBe(true);
    act(() => tree.unmount());
  });
});
