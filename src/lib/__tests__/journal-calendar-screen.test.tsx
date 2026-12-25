/** The calendar opens on today, turns to months with writing and opens the page that is pressed. */
import { AccessibilityInfo } from 'react-native';
import renderer, { act } from 'react-test-renderer';

const mockPush = jest.fn();
const mockSaveCopy = jest.fn();
const mockRouter = { push: mockPush, setParams: jest.fn() };
let mockParams: { save?: string } = {};
let mockPanes: object | null = null;
jest.mock('expo-router', () => ({ useRouter: () => mockRouter, useLocalSearchParams: () => mockParams }));
jest.mock('@/components/journal/SaveCopy', () => ({ SaveCopy: (props: object) => { mockSaveCopy(props); return null; } }));
jest.mock('@/hooks/useGuardedBack', () => ({ useGuardedBack: () => jest.fn() }));
jest.mock('@/hooks/useCalendarNow', () => ({ useCalendarNow: () => mockNow }));
jest.mock('@/hooks/useAdaptiveLayout', () => ({ useAdaptiveLayout: () => ({}) }));
jest.mock('@/lib/adaptive-layout', () => ({
  ...jest.requireActual('@/lib/adaptive-layout'),
  resolveAdaptivePanes: () => mockPanes,
}));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ isDark: true, colors: { accent: '#C9A227' } }) }));
jest.mock('@/lib/ambient-sound-chrome', () => ({ useAmbientPlayerScrollPadding: (base: number) => base }));
jest.mock('@/lib/haptics', () => ({ Touch: { tap: jest.fn() } }));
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
  };
});
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: 'SafeAreaView', useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const mockNow = new Date(2026, 11, 25, 9);
const at = (year: number, month: number, day: number) => new Date(year, month - 1, day, 8).toISOString();
const mockState = {
  journalEntries: [
    { id: 'today', devotionalId: 's', dayNumber: 2, content: 'Quiet morning.', createdAt: at(2026, 12, 25), updatedAt: at(2026, 12, 25) },
    { id: 'autumn', devotionalId: 's', dayNumber: 1, content: 'Leaves on the path.', createdAt: at(2026, 10, 9), updatedAt: at(2026, 10, 9) },
  ],
  notes: [{ id: 'last-year', title: 'Carols', content: '<p>We sang by candlelight.</p>', createdAt: at(2025, 12, 25), updatedAt: at(2025, 12, 25) }],
  devotionals: [{ id: 's', days: [{ dayNumber: 2, title: 'A Quiet Heart' }] }],
};
jest.mock('@/lib/store', () => ({ useUnfoldStore: (select: (state: unknown) => unknown) => select(mockState) }));

import JournalCalendarScreen from '@/app/(tabs)/(journal)/calendar';

const words = (node: any): string => (typeof node === 'string' ? node : (node?.children ?? []).map(words).join(' '));
const press = (tree: renderer.ReactTestRenderer, label: RegExp) => act(() => {
  tree.root.findAll((node) => label.test(node.props.accessibilityLabel ?? '') && typeof node.props.onPress === 'function')[0].props.onPress();
});
const shown = (tree: renderer.ReactTestRenderer) => [tree.toJSON()].flat().map(words).join(' ').replace(/\s+/g, ' ');

describe('the journal calendar', () => {
  let tree: renderer.ReactTestRenderer;
  const open = () => act(() => { tree = renderer.create(<JournalCalendarScreen />); });
  beforeEach(() => { mockPush.mockClear(); mockPanes = null; });
  afterEach(() => act(() => tree.unmount()));

  it('offers a copy, at once when it was asked for elsewhere, and asks only once', () => {
    open();
    expect(mockSaveCopy.mock.lastCall[0].asked).toBe(false);
    act(() => tree.unmount());
    mockParams = { save: 'true' };
    open();
    expect(mockSaveCopy.mock.lastCall[0].asked).toBe(true);
    mockSaveCopy.mock.lastCall[0].onAsked();
    expect(mockRouter.setParams).toHaveBeenCalledWith({ save: '' });
    mockParams = {};
  });

  it.each([['on a phone', null], ['beside the month on an iPad', { axis: 'row', lead: 0, first: 400, gutter: 40, second: 400 }]])('shows the day %s, with this day in earlier years', (_, panes) => {
    mockPanes = panes;
    open();
    expect(shown(tree)).toContain('December 2026');
    expect(shown(tree)).toContain('Friday, December 25 Quiet morning. A Quiet Heart · Day 2 This day in earlier years We sang by candlelight. Carols · Note · 2025');
    press(tree, /We sang/);
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/(tabs)/(journal)/note-detail', params: { noteId: 'last-year' } });
  });

  it('turns to an earlier month and opens on its last written day', () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
    open();
    expect(announce).not.toHaveBeenCalled();
    press(tree, /^Earlier month/);
    expect(announce.mock.calls).toEqual([['November 2026']]);
    expect(shown(tree)).toContain('No pages from November.');
    press(tree, /^Earlier month/);
    expect(shown(tree)).toContain('Friday, October 9 Leaves on the path.');
    announce.mockClear();
    press(tree, /October 10/);
    expect(announce.mock.calls).toEqual([['No pages from this day.']]);
    expect(shown(tree)).toContain('No pages from this day.');
  });

  it('goes no later than this month and no earlier than the first page', () => {
    open();
    const off = (label: string) => tree.root.findAll((node) => node.props.accessibilityLabel === label)[0].props.disabled;
    expect([off('Later month'), off('Earlier month')]).toEqual([true, false]);
    for (let month = 0; month < 12; month += 1) press(tree, /^Earlier month/);
    expect(shown(tree)).toContain('December 2025');
    expect([off('Later month'), off('Earlier month')]).toEqual([false, true]);
  });

  it('tells VoiceOver which days hold pages', () => {
    open();
    const labels = tree.root.findAll((node) => typeof node.props.onPress === 'function').map((node) => node.props.accessibilityLabel);
    expect(labels).toContain('Today, Friday, December 25, 1 page');
    expect(labels).toContain('Thursday, December 24');
    expect(labels.join()).not.toContain('December 26');
  });
});
