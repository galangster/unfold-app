/**
 * The companion's greeting is drawn per local day. An Ask tab left mounted
 * overnight greets with the next day's line after local midnight.
 */
import React from 'react';
import renderer, { act, type ReactTestRenderer } from 'react-test-renderer';
import { ScrollView, Text, View } from 'react-native';
import { useJournalLock } from '@/lib/journal-lock';
import { CompanionEmptyState } from '../CompanionEmptyState';
import { companionGreeting } from '@/constants/daily-copy';
import { dayIndexFor } from '@/lib/variation-bag';

jest.mock('react-native-reanimated', () => {
  const { View } = jest.requireActual('react-native');
  const animation: Record<string, unknown> = {};
  animation.duration = () => animation;
  animation.easing = () => animation;
  return {
    __esModule: true,
    default: { View },
    FadeOut: animation,
    Easing: { bezier: () => (value: number) => value, out: () => 'out', in: () => 'in', inOut: () => 'inOut', cubic: 'cubic' },
    useReducedMotion: () => true,
    useSharedValue: (value: number) => ({ value }),
    useAnimatedStyle: () => ({}),
    withTiming: (value: number) => value,
    withDelay: (_delay: number, value: number) => value,
  };
});
jest.mock('@/components/ui/PressScale', () => ({
  PressScale: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('@/components/icons', () => new Proxy({}, {
  get: (_target, name) => (name === '__esModule' ? true : () => null),
}));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ colors: new Proxy({}, { get: () => '#888888' }) }) }));
let mockEntries: unknown[] = [];
jest.mock('@/lib/store', () => ({
  useUnfoldStore: (selector: (state: unknown) => unknown) => selector({ user: { name: 'Sam' }, devotionals: [], journalEntries: mockEntries }),
}));
jest.mock('@/lib/mmkv-storage', () => ({ getDeviceId: () => 'install-a', mmkvStorage: { getItem: () => null, setItem: () => undefined } }));
let mockWayBack: object | null = null;
jest.mock('@/hooks/useWayBack', () => ({ useWayBack: () => mockWayBack }));
jest.mock('@/components/WayBackRow', () => ({ WayBackRow: () => { const { View } = jest.requireActual('react-native'); return <View testID="way-back-row" />; } }));

type Tree = ReactTestRenderer;

const greetingOn = (date: Date) => companionGreeting('Sam', { seed: 'install-a', dayIndex: dayIndexFor(date) });
const spaced = (words: string) => words.replace(/\u00A0/g, ' ');

it('greets with the next day’s line after local midnight on a mounted Ask tab', () => {
  jest.useFakeTimers({ now: new Date(2026, 9, 16, 23, 59, 50) });
  let tree: Tree | undefined;
  try {
    act(() => {
      tree = renderer.create(<CompanionEmptyState onSelectStarter={jest.fn()} />);
    });
    const texts = () => tree!.root.findAllByType(Text).map((node) => spaced(node.props.children));
    expect(texts()).toContain(greetingOn(new Date(2026, 9, 16)));

    act(() => {
      jest.advanceTimersByTime(20_000);
    });

    expect(texts()).toContain(greetingOn(new Date(2026, 9, 17)));
    expect(texts()).not.toContain(greetingOn(new Date(2026, 9, 16)));
  } finally {
    act(() => tree?.unmount());
    jest.useRealTimers();
  }
});

describe('a place for the companion’s face', () => {
  const place = (page: number, onFacePlace: jest.Mock) => {
    let tree!: Tree;
    act(() => {
      tree = renderer.create(<CompanionEmptyState onSelectStarter={jest.fn()} faceSize={128} onFacePlace={onFacePlace} />);
    });
    const lay = (node: { props: Record<string, any> }, height: number) =>
      act(() => node.props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 345, height } } }));
    const [scroll, cards] = [ScrollView, View].map((type) => tree.root.findAll((n) => n.type === type && n.props.onLayout)[0]);
    lay(scroll, page);
    lay(tree.root.findAll((n) => n.type === Text && n.props.onLayout)[0], 72);
    lay(cards, 234);
    act(() => tree.unmount());
    return onFacePlace.mock.calls.at(-1)?.[0];
  };

  it('stands above the greeting where both fit over the cards', () => {
    const middle = place(620, jest.fn());
    // Clear of the toolbar above it.
    expect(middle).toBeGreaterThan(128 / 2);
    expect(middle).toBeLessThan(620 / 2);
  });

  it('stays in the toolbar on a small page or with the keyboard up', () => {
    expect(place(400, jest.fn())).toBeNull();
  });
});

it('puts a reading that waits above the starters, in the place of one of them', () => {
  const show = () => {
    let tree!: Tree;
    act(() => { tree = renderer.create(<CompanionEmptyState onSelectStarter={jest.fn()} />); });
    const rows = tree.root.findAll((node) => node.type === View && node.props.testID === 'way-back-row').length;
    const starters = tree.root.findAllByType(Text).length - 1;
    act(() => tree.unmount());
    return { rows, starters };
  };
  const usual = show();
  mockWayBack = {};
  expect(show()).toEqual({ rows: 1, starters: usual.starters - 1 });
  mockWayBack = null;
  expect(usual.rows).toBe(0);
});

it('offers to look back at prayers only while the journal is open', () => {
  mockEntries = [{ prayerRequests: [{ id: 'p', text: 'For my sister', isAnswered: false, createdAt: '2026-10-16' }] }];
  let tree!: Tree;
  act(() => { tree = renderer.create(<CompanionEmptyState onSelectStarter={jest.fn()} />); });
  const offers = () => tree.root.findAllByType(Text).map((node) => spaced(String(node.props.children))).join();
  expect(offers()).toContain('Look back at my prayers');
  act(() => useJournalLock.setState({ enabled: true, opened: false }));
  expect(offers()).not.toContain('Look back at my prayers');
  act(() => useJournalLock.setState({ opened: true }));
  expect(offers()).toContain('Look back at my prayers');
  act(() => tree.unmount());
  useJournalLock.setState({ enabled: false, opened: false });
  mockEntries = [];
});
