import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { Text } from 'react-native';
import { JournalGate, useHasOpened } from '@/components/journal/JournalGate';
import { useIsCovered } from '@/lib/covered';
import { openJournal, useJournalLock } from '@/lib/journal-lock';

let mockFocused = true;
jest.mock('expo-router', () => ({ useIsFocused: () => mockFocused }));
jest.mock('react-native-reanimated', () => ({ __esModule: true, default: { View: jest.requireActual('react-native').View }, useReducedMotion: () => true }));
jest.mock('@/lib/arrive', () => ({ Leave: { quick: jest.fn() } }));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ colors: {} }) }));
jest.mock('@/components/ui/EmptyState', () => ({ EmptyState: 'EmptyState' }));
jest.mock('@/components/ui/Button', () => ({ Button: 'Button' }));
const mockBack = jest.fn();
jest.mock('@/hooks/useGuardedBack', () => ({ useGuardedBack: () => mockBack }));
jest.mock('expo', () => ({ requireOptionalNativeModule: () => null }));
jest.mock('@/hooks/useAppForegrounded', () => ({ useAppForegrounded: () => true }));
jest.mock('@/hooks/useUnlocksWith', () => ({ useUnlocksWith: () => 'Face ID' }));
jest.mock('@/lib/journal-lock', () => ({ ...jest.requireActual('@/lib/journal-lock'), openJournal: jest.fn(async () => {}) }));

const mounted = jest.fn();
function Page() {
  React.useEffect(() => { mounted(); }, []);
  return <Text>Dear God</Text>;
}
const gate = () => <JournalGate><JournalGate><Page /></JournalGate></JournalGate>;
const covers = (tree: any) => tree.root.findAll((node: any) => node.props.testID === 'journal-cover' && typeof node.type === 'string');
const hidden = (tree: any) => tree.root.findAll((node: any) => node.props.accessibilityElementsHidden === true && typeof node.type === 'string').length > 0;

describe('JournalGate', () => {
  let tree: any;
  beforeEach(() => {
    mockFocused = true;
    mounted.mockClear();
    (openJournal as jest.Mock).mockClear();
    useJournalLock.setState({ enabled: false, opened: false, timesLeft: 0 });
  });
  afterEach(() => act(() => tree.unmount()));

  it('stands aside for a journal that is not locked', () => {
    act(() => { tree = renderer.create(gate()); });
    expect(covers(tree)).toHaveLength(0);
    expect(openJournal).not.toHaveBeenCalled();
  });

  it('covers a locked journal once, asks once, and hides the words from VoiceOver', () => {
    useJournalLock.setState({ enabled: true });
    act(() => { tree = renderer.create(gate()); });
    expect(covers(tree)).toHaveLength(1);
    expect(hidden(tree)).toBe(true);
    expect(openJournal).toHaveBeenCalledTimes(1);
    act(() => tree.update(gate()));
    expect(openJournal).toHaveBeenCalledTimes(1);

    act(() => tree.root.findByProps({ actionLabel: 'Open with Face ID' }).props.onAction());
    expect(openJournal).toHaveBeenCalledTimes(2);
    act(() => useJournalLock.setState({ opened: true }));
    expect(covers(tree)).toHaveLength(0);
    expect(hidden(tree)).toBe(false);
  });

  it('keeps the page being written while the app is away, and asks again on return', () => {
    useJournalLock.setState({ enabled: true, opened: true });
    act(() => { tree = renderer.create(gate()); });
    act(() => useJournalLock.setState({ opened: false, timesLeft: 1 }));
    expect(covers(tree)).toHaveLength(1);
    expect(openJournal).toHaveBeenCalledTimes(1);
    act(() => useJournalLock.setState({ timesLeft: 2 }));
    expect(openJournal).toHaveBeenCalledTimes(2);
    act(() => useJournalLock.setState({ opened: true }));
    expect(mounted).toHaveBeenCalledTimes(1);
  });

  it('does not ask from behind another tab', () => {
    mockFocused = false;
    useJournalLock.setState({ enabled: true });
    act(() => { tree = renderer.create(gate()); });
    expect(openJournal).not.toHaveBeenCalled();
    mockFocused = true;
    act(() => tree.update(gate()));
    expect(openJournal).toHaveBeenCalledTimes(1);
  });

  it('tells the sheets of its pages to hide, and lets the keyboard wait', () => {
    const seen: [boolean, boolean][] = [];
    function Sheet() { seen.push([useIsCovered(), useHasOpened()]); return null; }
    useJournalLock.setState({ enabled: true });
    act(() => { tree = renderer.create(<JournalGate><Sheet /></JournalGate>); });
    expect(seen.at(-1)).toEqual([true, false]);
    mockFocused = false;
    act(() => useJournalLock.setState({ opened: true }));
    expect(seen.at(-1)).toEqual([true, true]);
    mockFocused = true;
    act(() => tree.update(<JournalGate><Sheet /></JournalGate>));
    expect(seen.at(-1)).toEqual([false, true]);
    act(() => useJournalLock.setState({ opened: false }));
    expect(seen.at(-1)).toEqual([true, true]);
  });

  it('keeps a way back on a page opened from elsewhere', () => {
    useJournalLock.setState({ enabled: true });
    act(() => { tree = renderer.create(<JournalGate withBack><Page /></JournalGate>); });
    act(() => tree.root.findByProps({ label: 'Back' }).props.onPress());
    expect(mockBack).toHaveBeenCalledTimes(1);
  });
});
