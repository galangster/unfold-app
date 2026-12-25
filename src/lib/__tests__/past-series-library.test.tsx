import React from 'react';
import { Alert } from 'react-native';
import type { Devotional, DevotionalDay } from '../store';

import { PastSeriesLibraryScreen } from '@/app/(tabs)/(you)/past-devotionals';

const renderer = require('react-test-renderer');
const { act } = renderer;

const mockPush = jest.fn();
const mockNavigate = jest.fn();
let mockState: { devotionals: Devotional[]; currentDevotionalId: string | null; highlights: object[]; journalEntries: object[]; removeDevotional: jest.Mock };
let mockHintSeen: string | null = '1';

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, navigate: mockNavigate, back: jest.fn() }),
  useFocusEffect: jest.fn(),
}));
jest.mock('react-native-reanimated', () => {
  const { ScrollView, View } = require('react-native');
  return {
    __esModule: true,
    default: { View, ScrollView, createAnimatedComponent: (c: unknown) => c },
    useAnimatedRef: () => ({ current: null }), useSharedValue: (value: unknown) => ({ value }),
    useAnimatedReaction: jest.fn(), useAnimatedScrollHandler: () => jest.fn(), useAnimatedStyle: () => ({}),
    interpolate: () => 1, runOnJS: (f: unknown) => f, runOnUI: (f: unknown) => f, scrollTo: jest.fn(),
  };
});
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: require('react-native').View, useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@shopify/flash-list', () => ({ FlashList: 'FlashList' }));
jest.mock('@/components/light/LightPass', () => ({ LightPass: 'LightPass' }));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: 'LinearGradient' }));
jest.mock('@/components/bookshelf/SeriesBookCover', () => ({ SeriesBookCover: 'SeriesBookCover' }));
jest.mock('@/components/bookshelf/SeriesBookShareSheet', () => ({ SeriesBookShareSheet: 'SeriesBookShareSheet' }));
jest.mock('@/components/ui/ActionSheet', () => ({ ActionSheet: 'ActionSheet' }));
jest.mock('@/components/ui/SegmentTabs', () => ({ SegmentTabs: 'SegmentTabs' }));
jest.mock('@/components/ui/Input', () => ({ Input: 'Input' }));
jest.mock('@/components/ui/Button', () => ({ Button: 'Button' }));
jest.mock('@/components/ui/ScreenHeader', () => ({ ScreenHeader: ({ right }: { right?: React.ReactNode }) => right ?? null }));
jest.mock('@/hooks/useCrossTabBack', () => ({ useCrossTabBack: () => ({ handleBack: jest.fn(), isFromHome: false }) }));
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ reducedMotion: true }) }));
jest.mock('@/hooks/usePremiumAccessPolicy', () => ({ usePremiumAccessPolicy: () => 'granted' }));
jest.mock('@/hooks/useSideRail', () => ({ useSideRail: () => false }));
jest.mock('@/lib/haptics', () => ({ Touch: { tap: jest.fn(), select: jest.fn() } }));
jest.mock('@/lib/copy-variation', () => ({ copyVariationFor: (date: Date) => require('../variation-bag').copyVariationAt('reader', date) }));
jest.mock('@/lib/sentry', () => ({ addAppBreadcrumb: jest.fn() }));
jest.mock('@/lib/pdf-export', () => ({ exportDevotionalToPDF: jest.fn(), isPDFExportSupported: () => true }));
jest.mock('@/lib/mmkv-storage', () => ({ mmkvStorage: { getItem: () => mockHintSeen, setItem: jest.fn(), removeItem: jest.fn() } }));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ isDark: true, colors: require('@/constants/colors').DarkColors }) }));
jest.mock('@/lib/store', () => ({
  useUnfoldStore: Object.assign((pick: (state: object) => unknown) => pick(mockState), { getState: () => mockState }),
}));

const ago = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();
const days = (id: string, count: number, read: number, last: number) => Array.from({ length: count }, (_, i) => ({
  devotionalId: id, dayNumber: i + 1, title: `Title ${i + 1}`, quotableLine: 'Mercy is not in a hurry.', isRevealed: true,
  isRead: i < read, readAt: i < read ? ago(last + read - i) : undefined,
}) as unknown as DevotionalDay);
const series = (id: string, total: number, read: number, last: number) => ({
  id, title: id, totalDays: total, currentDay: Math.min(total, read + 1), createdAt: ago(last + total), seriesStartDate: ago(last + total),
  generationMode: 'progressive', days: days(id, Math.min(total, read + 1), read, last),
}) as unknown as Devotional;

let tree: any;
const find = (match: (props: any) => boolean) => tree.root.findAll((n: any) => match(n.props))[0]?.props;
const open = async (devotionals: Devotional[], over: Partial<typeof mockState> = {}, hostTab?: '(study)', height = 1400) => {
  mockState = { devotionals, currentDevotionalId: 'now', highlights: [], journalEntries: [], removeDevotional: jest.fn(), ...over };
  await act(async () => { tree = renderer.create(<PastSeriesLibraryScreen hostTab={hostTab} />); });
  const area = tree.root.findAll((n: any) => typeof n.props.onLayout === 'function' && n.props.style?.flex === 1)[0];
  await act(async () => area.props.onLayout({ nativeEvent: { layout: { height } } }));
};

describe('the library of past series', () => {
  beforeEach(() => { jest.clearAllMocks(); mockHintSeen = '1'; });
  afterEach(() => act(() => tree.unmount()));

  it('leads from the current book to the day that waits', async () => {
    await open([series('now', 7, 3, 1)]);
    const button = find((p) => p.testID === 'shelf-read-next');
    expect(button.label).toBe('Read Day 4');
    act(() => button.onPress());
    expect(mockNavigate).toHaveBeenCalledWith({ pathname: '/(tabs)/(today)/reading', params: { devotionalId: 'now', dayNumber: '4' } });
  });

  it('keeps a reader who came from Study there', async () => {
    await open([series('now', 7, 3, 1)], {}, '(study)');
    act(() => find((p) => p.testID === 'shelf-read-next').onPress());
    expect(mockNavigate).toHaveBeenCalledWith({ pathname: '/(tabs)/(study)/reading', params: { devotionalId: 'now', dayNumber: '4' } });
  });

  it('lets a day that waits to be opened keep its own opening', async () => {
    const current = series('now', 7, 3, 1);
    current.days[3].isRevealed = false;
    await open([current], {}, '(study)');
    act(() => find((p) => p.testID === 'shelf-read-next').onPress());
    expect(mockNavigate.mock.calls[0][0].pathname).toBe('/reveal');
  });

  it('counts the books only where there is more than one', async () => {
    const state = () => find((p) => / of \d+ readings$|Book \d+ of/.test(p.accessibilityLabel ?? '')).accessibilityLabel;
    await open([series('now', 7, 3, 1)]);
    expect(state()).not.toMatch(/Book \d of/);
    act(() => tree.unmount());
    await open([series('now', 7, 3, 1), series('past', 7, 7, 30)]);
    expect(state()).toMatch(/Book 1 of 2/);
  });

  it('opens the book when the next day is still to be written', async () => {
    const current = series('now', 7, 3, 1);
    current.days.pop();
    await open([current]);
    expect(find((p) => p.testID === 'shelf-open-book')).toBeTruthy();
  });

  it('opens the book once today has been read, and for any other series', async () => {
    const current = series('now', 7, 3, 1);
    current.days[2].readAt = new Date().toISOString();
    await open([current]);
    expect(find((p) => p.testID === 'shelf-read-next')).toBeUndefined();
    act(() => tree.unmount());
    // The newer one stands in front, and the day that waits is in the other.
    await open([series('past', 7, 7, 1), series('now', 7, 3, 40)]);
    expect(find((p) => p.book && p.selected).book.id).toBe('past');
    expect(find((p) => p.testID === 'shelf-read-next')).toBeUndefined();
    expect(find((p) => p.testID === 'shelf-open-book').label).toBe('Open book');
  });

  it('opens the reading that the line is from, without making it the current one', async () => {
    await open([series('past', 7, 7, 20)], {
      currentDevotionalId: null, highlights: [{ id: 'h1', devotionalId: 'past', dayNumber: 2, highlightedText: 'Held fast', createdAt: ago(5) }],
    });
    const line = find((p) => p.testID === 'shelf-line');
    expect(line.accessibilityLabel).toBe('You marked this on Day 2, Title 2. Held fast');
    act(() => line.onPress());
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/(tabs)/(today)/reading', params: { devotionalId: 'past', dayNumber: '2', readOnly: '1', highlightId: 'h1' } });
  });

  it('tells a new reader how to open the book before it shows a line', async () => {
    mockHintSeen = null;
    await open([series('now', 7, 3, 1)]);
    expect(find((p) => p.children === 'Tap the cover to open your book.')).toBeTruthy();
    expect(find((p) => p.testID === 'shelf-line')).toBeUndefined();
    act(() => tree.unmount());
    // On a shelf of several, only where the button does something else.
    await open([series('now', 7, 3, 1), series('past', 7, 7, 30)]);
    expect(find((p) => p.children === 'Tap the cover to open your book.')).toBeTruthy();
    act(() => tree.unmount());
    await open([series('past', 7, 7, 30), series('older', 7, 7, 60)], { currentDevotionalId: null });
    expect(find((p) => p.testID === 'shelf-line')).toBeTruthy();
  });

  it('sends a light over a finished book in front, and over no other', async () => {
    const light = () => tree.root.findAllByType('LightPass').map((n: any) => n.props.playKey);
    await open([series('past', 4, 4, 9), series('older', 4, 4, 30)], { currentDevotionalId: null });
    expect(light()).toEqual(['past', null]);
    act(() => tree.unmount());
    await open([series('now', 7, 3, 1)]);
    expect(light()).toEqual([]);
  });

  it('leaves the line out where the page is too short for it', async () => {
    await open([series('past', 7, 7, 20)], { currentDevotionalId: null }, undefined, 700);
    expect(find((p) => p.testID === 'shelf-open-book')).toBeTruthy();
    expect(find((p) => p.testID === 'shelf-line')).toBeUndefined();
  });

  it('brings the filter with the seventh book', async () => {
    const shelf = (count: number) => Array.from({ length: count }, (_, i) => series(`s${i}`, 4, 4, i + 1));
    await open(shelf(6), { currentDevotionalId: null });
    expect(find((p) => p.testID === 'shelf-filter')).toBeUndefined();
    act(() => tree.unmount());
    await open(shelf(7), { currentDevotionalId: null });
    act(() => find((p) => p.testID === 'shelf-filter').onChange('progress'));
    expect(find((p) => p.title === 'No series yet')).toBeTruthy();
  });

  it('gives the cover how much has been read', async () => {
    await open([series('past', 4, 4, 9)], { currentDevotionalId: null });
    expect(find((p) => p.read !== undefined).read).toBe(1);
    act(() => find((p) => p.accessibilityLabel === 'Show grid' && p.onPress).onPress());
    const grid = find((p) => p.numColumns > 1);
    expect(grid.renderItem({ item: grid.data[0], index: 0 }).props.children[0].props.read).toBe(1);
  });

  it.each([[393, 2], [834, 3], [1210, 4]])('fits more covers side by side in a wider window (%p)', async (width, columns) => {
    const size = jest.spyOn(require('react-native'), 'useWindowDimensions').mockReturnValue({ width, height: 1000, scale: 2, fontScale: 1 });
    await open([series('past', 4, 4, 9)], { currentDevotionalId: null });
    act(() => find((p) => p.accessibilityLabel === 'Show grid' && p.onPress).onPress());
    const grid = find((p) => p.numColumns > 1);
    expect(grid.numColumns).toBe(columns);
    // The covers and the space around them stay inside the page.
    const cover = grid.renderItem({ item: grid.data[0], index: 0 }).props.children[0].props.width;
    expect((cover + 16) * columns).toBeLessThanOrEqual(Math.min(width, 1040) - 40);
    size.mockRestore();
  });

  it.each([['', false], ['Words from day one.', true]])('asks before it deletes a series, and says where its pages go (%p)', async (content, saysSo) => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    alert.mockClear();
    await open([series('now', 7, 3, 1)], { journalEntries: [{ devotionalId: 'now', content }] });
    act(() => find((p) => p.accessibilityLabel === 'Book options' && p.onPress).onPress());
    act(() => find((p) => Array.isArray(p.actions)).actions[2].onPress());
    expect(alert.mock.calls[0][0]).toBe('Delete this series?');
    expect(alert.mock.calls[0][1]?.includes('Recently deleted')).toBe(saysSo);
    expect(mockState.removeDevotional).not.toHaveBeenCalled();
    alert.mock.calls[0][2]?.[1].onPress?.();
    expect(mockState.removeDevotional).toHaveBeenCalledWith('now');
  });

  it('keeps everything a book can do in its options', async () => {
    await open([series('now', 7, 3, 1)]);
    const sheet = () => find((p) => Array.isArray(p.actions));
    expect(sheet().visible).toBe(false);
    act(() => find((p) => p.accessibilityLabel === 'Book options' && p.onPress).onPress());
    expect(sheet()).toMatchObject({ visible: true, title: 'now' });
    expect(sheet().actions.map((a: { title: string }) => a.title)).toEqual(['Share cover', 'Export PDF', 'Delete series']);
    const share = sheet().actions[0];
    act(() => sheet().onClose());
    act(() => share.onPress());
    expect(find((p) => p.book && p.onClose)).toMatchObject({ book: { id: 'now' }, read: 3 / 7 });
  });
});
