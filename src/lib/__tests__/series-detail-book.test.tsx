import React from 'react';
import { StyleSheet } from 'react-native';
import type { ReactTestRenderer } from 'react-test-renderer';
import { canonicalGeneratedDayId } from '../devotional-canonical-days';
import { referenceToRoute } from '../bible-constants';
import { skyFigureFor } from '../sky-figures';
import type { Devotional, DevotionalDay } from '../store';

jest.mock('react-native-gesture-handler', () => ({ GestureDetector: ({ children }: { children: React.ReactNode }) => children }));

const renderer = require('react-test-renderer');
const { act } = renderer;

const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockNavigate = jest.fn();
const mockSetCurrentDevotional = jest.fn();
let mockParams: { id?: string } = {};
let mockDevotionals: Devotional[] = [];
let mockCurrentDevotionalId: string | null = 'devo-1';
let mockKept: { highlights: object[]; bookmarks: object[]; journalEntries: object[] } = { highlights: [], bookmarks: [], journalEntries: [] };
let mockFontScale = 1;
let mockPairedLayout: object | null = null;

const now = new Date();
const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 3, 12).toISOString();
const todayIso = now.toISOString();

function day(n: number, over: Partial<DevotionalDay> = {}): DevotionalDay {
  return {
    id: over.id ?? canonicalGeneratedDayId('devo-1', n),
    devotionalId: 'devo-1',
    dayNumber: n,
    title: `Day ${n} title`,
    scriptureReference: 'Psalm 46:1–11',
    scriptureText: 'Scripture',
    bodyText: 'Body',
    quotableLine: 'Be still, and know.',
    isRead: false,
    ...over,
  };
}

function withActs(over: Partial<Devotional> = {}): Devotional {
  return {
    id: 'devo-1',
    title: 'Ordinary Hours',
    totalDays: 14,
    currentDay: 4,
    createdAt: start,
    updatedAt: start,
    generationMode: 'progressive',
    seriesStartDate: start,
    days: [
      day(1, { isRead: true, readAt: start }),
      day(2, { isRead: true, readAt: start }),
      day(3, { isRead: true, readAt: start }),
      day(4, { title: 'Be still' }),
    ],
    userContext: { name: '', aboutMe: '', currentSituation: '', emotionalState: '' },
    seriesArc: {
      totalDaysPlanned: 14,
      overarchingTheme: 'God in ordinary hours',
      narrativeShape: 'shape',
      dayHints: [],
      isOpenEnded: false,
      createdAt: start,
      acts: [
        { name: 'Wilderness', fromDay: 1, toDay: 7, function: 'Begin in the quiet.' },
        { name: 'A Quiet Place', fromDay: 8, toDay: 14, function: 'Stay with one word.' },
      ],
    },
    ...over,
  } as Devotional;
}

jest.mock('@/hooks/useCalendarNow', () => ({ useCalendarNow: () => new Date() }));

jest.mock('@/lib/pdf-export', () => ({ exportDevotionalToPDF: jest.fn(async () => true), isPDFExportSupported: () => true }));
jest.mock('@/components/library/SeriesShareSheet', () => ({ SeriesShareSheet: 'SeriesShareSheet' }));
jest.mock('@/components/ui/ActionSheet', () => ({ ActionSheet: () => null }));
jest.mock('expo-router', () => ({
  useRouter: () => ({ canGoBack: () => true, push: mockPush, replace: mockReplace, back: jest.fn(), navigate: (...args: unknown[]) => mockNavigate(...args) }),
  useSegments: () => [],
  useNavigation: () => ({ getState: () => ({ index: 1, routes: [] }) }),
  useLocalSearchParams: () => mockParams,
}));

jest.mock('@/hooks/usePremiumAccessPolicy', () => ({ usePremiumAccessPolicy: () => 'granted' }));
jest.mock('@/lib/store', () => {
  const getState = () => ({
    devotionals: mockDevotionals,
    currentDevotionalId: mockCurrentDevotionalId,
    setCurrentDevotional: mockSetCurrentDevotional,
    bibleReaderSettings: { translation: 'BSB' },
    checkIns: [],
    ...mockKept,
  });
  return { useUnfoldStore: Object.assign((selector: (state: unknown) => unknown) => selector(getState()), { getState }) };
});

jest.mock('@/hooks/useCrossTabBack', () => ({
  useCrossTabBack: () => ({ handleBack: jest.fn() }),
}));

jest.mock('@/hooks/useAdaptiveLayout', () => ({
  useAdaptiveLayout: () => mockPairedLayout ?? { clusterMaxWidth: 560, fontScale: mockFontScale },
}));

jest.mock('@/lib/theme', () => ({
  useTheme: () => ({
    isDark: true,
    colors: {
      accent: '#C8A55C',
      background: '#111111',
      inputBackground: '#231F18',
      text: '#F6EFE3',
      textMuted: '#B8AA96',
      textSubtle: '#8D806D',
      textHint: '#6B6152',
      border: '#3A3328',
    },
  }),
}));

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: 'light' },
}));

jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: { View: 'Animated.View' },
  FadeIn: { duration: () => ({ delay: () => ({ easing: () => undefined }), easing: () => undefined }) },
  useAnimatedStyle: (factory: () => unknown) => factory(),
  useReducedMotion: () => true,
  useSharedValue: (value: unknown) => ({ value }),
  withTiming: (value: unknown) => value,
  withDelay: (_d: number, value: unknown) => value,
  withRepeat: (value: unknown) => value,
  interpolate: () => 0,
  Easing: { bezier: () => (value: number) => value,
    out: () => undefined,
    in: () => undefined,
    inOut: () => undefined,
    cubic: undefined,
    ease: undefined,
  },
}));

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: 'SafeAreaView',
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

jest.mock('@/components/ui', () => ({
  alpha: (color: string) => color,
}));

jest.mock('expo-linear-gradient', () => ({ LinearGradient: 'LinearGradient' }));
jest.mock('react-native-svg', () => ({
  __esModule: true,
  default: 'Svg',
  Svg: 'Svg',
  Circle: 'Circle',
  Defs: 'Defs',
  Ellipse: 'Ellipse',
  LinearGradient: 'LinearGradient',
  Path: 'Path',
  RadialGradient: 'RadialGradient',
  Stop: 'Stop',
}));

jest.mock('phosphor-react-native', () => ({
  CaretLeftIcon: 'CaretLeftIcon',
  CaretRightIcon: 'CaretRightIcon',
  CheckCircleIcon: 'CheckCircleIcon',
  CheckIcon: 'CheckIcon',
  LockSimpleIcon: 'LockSimpleIcon',
  CircleIcon: 'CircleIcon',
  UploadSimpleIcon: 'UploadSimpleIcon',
  FilePdfIcon: 'FilePdfIcon',
  TrashIcon: 'TrashIcon',
}));

jest.mock('@/components/ProfileEntryButton', () => ({
  ProfileEntryButton: 'ProfileEntryButton',
}));

jest.mock('@/components/ExclusiveOfferSheet', () => ({ ExclusiveOfferSheet: () => null }));
jest.mock('@/hooks/useCreationGate', () => ({ useCreationGate: () => ({ gate: jest.fn() }) }));
const mockStartNewSeries = jest.fn();
jest.mock('@/hooks/useStartNewSeries', () => ({ useStartNewSeries: () => mockStartNewSeries }));
jest.mock('@/components/icons', () => ({
  PlusIcon: () => null,
  BookOpenIcon: 'BookOpenIcon',
  MagnifyingGlassIcon: 'MagnifyingGlassIcon',
  CaretLeftIcon: 'CaretLeftIcon',
  CaretRightIcon: 'CaretRightIcon',
  ArrowRightIcon: 'ArrowRightIcon',
  CheckCircleIcon: 'CheckCircleIcon',
  CheckIcon: 'CheckIcon',
  LockSimpleIcon: 'LockSimpleIcon',
  CircleIcon: 'CircleIcon',
  UploadSimpleIcon: 'UploadSimpleIcon',
  FilePdfIcon: 'FilePdfIcon',
  TrashIcon: 'TrashIcon',
}));

const { SeriesArcScreen } = require('@/app/(tabs)/(you)/series-detail');

function renderTab() {
  let tree: { root: { findAll: (p: (n: unknown) => boolean) => unknown[]; findAllByProps: (p: object) => unknown[] } };
  act(() => {
    tree = renderer.create(
      React.createElement(SeriesArcScreen, { hostTab: '(study)', chrome: 'tabRoot' }),
    );
  });
  // @ts-expect-error assigned inside act
  return tree;
}

function textContent(node: { props: Record<string, unknown> }): string {
  const children = node.props.children;
  const flat = Array.isArray(children) ? children : [children];
  return flat
    .map((c) => (typeof c === 'string' || typeof c === 'number' ? String(c) : ''))
    .join('');
}

function allRenderedText(tree: ReturnType<typeof renderTab>): string {
  return (
    tree.root.findAll((node) => {
      const n = node as { props?: Record<string, unknown> };
      return Boolean(n.props && 'children' in (n.props ?? {}));
    }) as { props: Record<string, unknown> }[]
  )
    .map(textContent)
    .join('|');
}

beforeEach(() => {
  mockPush.mockClear();
  mockSetCurrentDevotional.mockClear();
  mockParams = {};
  mockCurrentDevotionalId = 'devo-1';
  mockFontScale = 1;
  mockPairedLayout = null;
  mockDevotionals = [withActs()];
});

describe('Book of Seasons open-book spread', () => {
  const { resolveAdaptiveLayout, resolveAdaptivePanes } = jest.requireActual('@/lib/adaptive-layout');
  // Reported iPhone Duo inner display, open and wider than tall.
  const duoOpen = resolveAdaptiveLayout({ width: 951, height: 669, insetTop: 24, insetBottom: 20 });

  it('opens the current page and the chapters as two facing pages', () => {
    mockPairedLayout = duoOpen;
    const root = renderTab().root as unknown as ReactTestRenderer['root'];
    const current = root.findByProps({ testID: 'book-current-page' });
    expect(current.findByProps({ testID: 'book-start-new-series' }).props.accessibilityRole).toBe('button');
    const contents = root.findByProps({ testID: 'book-contents-page' });

    expect(current.findAllByProps({ testID: 'active-series-book' }).length).toBeGreaterThan(0);
    expect(contents.findAllByProps({ testID: 'book-chapter-journey' }).length).toBeGreaterThan(0);
    expect(contents.findAllByType('ProfileEntryButton' as never)).toHaveLength(1);
    expect(current.findAllByProps({ testID: 'book-chapter-journey' })).toHaveLength(0);
  });

  it('keeps the archive link under the contents page, off the midline', () => {
    mockPairedLayout = duoOpen;
    const tree = renderTab();
    const panes = resolveAdaptivePanes(duoOpen);
    const link = tree.root.findAllByProps({ testID: 'book-past-series' })[0] as {
      props: { style: unknown };
    };
    const style = StyleSheet.flatten(link.props.style as never) as { marginLeft: number; width: number };

    // The frame already starts at the lead, so the link starts after the
    // first page and the gutter.
    expect(style.marginLeft).toBe(panes.first + panes.gutter);
    expect(panes.lead + style.marginLeft).toBeGreaterThan(duoOpen.width / 2);
    expect(style.width).toBe(panes.second);
  });

  it('lines the archive link up with the contents page when the spread is centered', () => {
    const wide = resolveAdaptiveLayout({ width: 1366, height: 1024 });
    mockPairedLayout = wide;
    const tree = renderTab();
    const panes = resolveAdaptivePanes(wide);
    const link = tree.root.findAllByProps({ testID: 'book-past-series' })[0] as {
      props: { style: unknown };
    };
    const style = StyleSheet.flatten(link.props.style as never) as { marginLeft: number; width: number };

    expect(panes.lead).toBeGreaterThan(0);
    expect(style.marginLeft).toBe(panes.first + panes.gutter);
    expect(panes.lead + style.marginLeft).toBeGreaterThan(wide.width / 2);
  });

  it('keeps the current page mounted when the device opens and closes', () => {
    mockParams = { id: 'devo-1' };
    let tree!: ReactTestRenderer;
    const screen = () => React.createElement(SeriesArcScreen);
    act(() => { tree = renderer.create(screen()); });
    const page = tree.root.findByProps({ testID: 'book-current-page' });
    const contents = tree.root.findByProps({ testID: 'book-contents-page' });

    mockPairedLayout = duoOpen;
    act(() => { tree.update(screen()); });
    expect(tree.root.findByProps({ testID: 'book-current-page' })).toBe(page);
    expect(tree.root.findByProps({ testID: 'book-contents-page' })).toBe(contents);

    mockPairedLayout = null;
    act(() => { tree.update(screen()); });
    expect(tree.root.findByProps({ testID: 'book-current-page' })).toBe(page);
    expect(tree.root.findAllByProps({ testID: 'book-day-1' }).length).toBeGreaterThan(0);
  });
});

describe('Book of Seasons tab root', () => {
  it('remounts text content for live font changes without remounting the scroll view', () => {
    let tree!: ReactTestRenderer;
    const screen = () => React.createElement(SeriesArcScreen, { hostTab: '(study)', chrome: 'tabRoot' });
    act(() => { tree = renderer.create(screen()); });

    const scroll = tree.root.findByProps({ testID: 'series-detail-scroll' });
    const archive = tree.root.findByProps({ testID: 'book-past-series' });
    const book = tree.root.findByProps({ testID: 'book-of-seasons' });

    mockFontScale = 2;
    act(() => { tree.update(screen()); });

    expect(tree.root.findByProps({ testID: 'series-detail-scroll' })).toBe(scroll);
    expect(tree.root.findByProps({ testID: 'book-past-series' })).not.toBe(archive);
    expect(tree.root.findByProps({ testID: 'book-of-seasons' })).not.toBe(book);
  });

  it('keeps real days accessible when a legacy series has no chapters', () => {
    mockDevotionals = [withActs({ seriesArc: undefined })];
    const tree = renderTab();
    const firstDay = tree.root.findAllByProps({ testID: 'book-day-1' })[0] as {
      props: { onPress: () => void; disabled: boolean };
    };
    expect(firstDay.props.disabled).toBe(false);
    act(() => { firstDay.props.onPress(); });
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/(tabs)/(study)/reading',
      params: { devotionalId: 'devo-1', dayNumber: '1' },
    });
    expect(mockSetCurrentDevotional).not.toHaveBeenCalled();
    expect(allRenderedText(tree)).not.toContain('In this series');
  });

  it('keeps upcoming real days disabled in the legacy list', () => {
    const devotional = withActs({ seriesArc: undefined });
    mockDevotionals = [{ ...devotional, days: [...devotional.days, day(5)] }];
    const tree = renderTab();
    const futureDay = tree.root.findAllByProps({ testID: 'book-day-5' })[0] as {
      props: { onPress: () => void; disabled: boolean };
    };
    expect(futureDay.props.disabled).toBe(true);
    act(() => { futureDay.props.onPress(); });
    expect(mockPush).not.toHaveBeenCalled();
  });
  it('shows the real series, today page, and act journey', () => {
    const tree = renderTab();
    const text = allRenderedText(tree);
    const cover = tree.root.findAllByProps({ testID: 'active-series-cover' })[0] as { props: { accessibilityLabel: string } };
    expect(cover.props.accessibilityLabel).toContain('Ordinary Hours');
    expect(text).toContain('Be still');
    expect(text).toContain('Continue');
    expect(text).toContain('Wilderness');
    expect(text).toContain('A Quiet Place');
    expect(text).toContain('Still to come');
    expect(text).not.toContain('Season 02');
    expect(text).not.toContain('8 min');
  });

  it('continues the current day without activating a new series', () => {
    const tree = renderTab();
    const button = tree.root.findAllByProps({ testID: 'book-continue-reading' })[0] as {
      props: { onPress: () => void };
    };

    act(() => {
      button.props.onPress();
    });

    expect(mockSetCurrentDevotional).not.toHaveBeenCalled();
    expect(mockPush).toHaveBeenCalledTimes(1);
    expect(mockPush.mock.calls[0][0]).toMatchObject({
      pathname: '/(tabs)/(study)/reading',
      params: { devotionalId: 'devo-1', dayNumber: '4' },
    });
    expect(mockPush.mock.calls[0][0].params.readOnly).toBeUndefined();
  });

  it('does not open an upcoming chapter', () => {
    const tree = renderTab();
    const upcoming = tree.root.findAllByProps({ testID: 'book-chapter-8' })[0] as {
      props: { disabled: boolean; onPress: () => void };
    };
    expect(upcoming.props.disabled).toBe(true);
    act(() => {
      upcoming.props.onPress();
    });
    expect(mockPush).not.toHaveBeenCalled();
  });

  it('keeps the library, profile, and empty-state access on the tab', () => {
    const tree = renderTab();
    expect(tree.root.findAllByProps({ testID: 'study-profile-button' })).toHaveLength(1);
    const text = allRenderedText(tree);
    expect(text).toContain('Your library');
    expect(text.split('|')).not.toContain('Devotional');
    const archive = tree.root.findAllByProps({ testID: 'book-past-series' })[0] as { props: { onPress: () => void } };
    act(() => archive.props.onPress());
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/(tabs)/(study)/past-devotionals', params: { from: 'study' } });

    mockDevotionals = [];
    mockCurrentDevotionalId = null;
    const emptyTree = renderTab();
    const empty = allRenderedText(emptyTree);
    expect(empty).toContain('No series yet');
    // Starts right here. It used to send the reader to Today to look for the same button.
    expect(empty).toContain('New series');
    const startFirst = emptyTree.root.findAllByProps({ testID: 'book-start-first-series' })[0] as { props: { onPress: () => void } };
    act(() => startFirst.props.onPress());
    expect(mockStartNewSeries).toHaveBeenCalledTimes(1);
    expect(empty).toContain('Your library');
    const emptyArchive = emptyTree.root.findAllByProps({ testID: 'book-past-series' })[0] as { props: { onPress: () => void } };
    act(() => emptyArchive.props.onPress());
    expect(mockPush).toHaveBeenCalledTimes(2);
  });

  it('offers recovery when today has no canonical content', () => {
    mockDevotionals = [
      withActs({
        currentDay: 4,
        days: [
          day(1, { isRead: true, readAt: start }),
          day(2, { isRead: true, readAt: start }),
          day(3, { isRead: true, readAt: start }),
        ],
      }),
    ];
    const tree = renderTab();
    const text = allRenderedText(tree);
    expect(text).not.toContain('Not written yet');
    expect(text).not.toContain('Be still');
    expect(text).not.toContain('Tomorrow');

    const button = tree.root.findAllByProps({ testID: 'book-continue-reading' })[0] as {
      props: { onPress: () => void };
    };
    act(() => {
      button.props.onPress();
    });
    expect(mockPush.mock.calls[0][0].params.dayNumber).toBe('4');
    expect(mockPush.mock.calls[0][0].params.readOnly).toBeUndefined();
  });

  describe('a finished series opened from the library', () => {
    const finished = withActs({
      totalDays: 2,
      currentDay: 2,
      seriesArc: undefined,
      days: [day(1, { isRead: true, readAt: start }), day(2, { isRead: true, readAt: start })],
    });
    const open = () => {
      mockDevotionals = [finished];
      mockParams = { id: 'devo-1' };
      let tree!: ReactTestRenderer;
      act(() => { tree = renderer.create(React.createElement(SeriesArcScreen)); });
      return tree;
    };
    afterEach(() => { mockKept = { highlights: [], bookmarks: [], journalEntries: [] }; mockCurrentDevotionalId = 'devo-1'; });

    it('says it is finished and what was kept, and starts again from Day 1', () => {
      mockKept = { highlights: [{ devotionalId: 'devo-1' }, { devotionalId: 'devo-1' }, { devotionalId: 'other' }], bookmarks: [{ devotionalId: 'devo-1' }], journalEntries: [] };
      const tree = open();
      const text = allRenderedText(tree);
      expect(text).toContain('Finished ');
      expect(text).toContain('You kept 2 highlights and 1 bookmark from it.');
      expect(tree.root.findAllByProps({ testID: 'active-series-book' })).toHaveLength(0);
      act(() => { tree.root.findAll((n) => n.props.label === 'Read again from Day 1')[0].props.onPress(); });
      expect(mockPush.mock.calls.at(-1)?.[0].params.dayNumber).toBe('1');
    });

    it('opens the day of a star that is asked for, for reading again', () => {
      const tree = open();
      const stars = tree.root.findAll((n) => typeof n.props.dayOf === 'function')[0].props;
      expect(stars.shown).toEqual([true, true]);
      expect(stars.dayOf(2)).toMatchObject({ day: 2, line: 'Read again', canOpen: true });
      act(() => { stars.onOpen(2); });
      expect(mockPush.mock.calls.at(-1)?.[0].params).toMatchObject({ devotionalId: 'devo-1', dayNumber: '2', readOnly: '1' });
    });

    it('names the picture its days drew, and opens the passage it is from', () => {
      const { name, reference } = skyFigureFor('devo-1', finished.createdAt);
      const tree = open();
      expect(allRenderedText(tree)).toContain(`Your days drew ${name}.`);
      act(() => { tree.root.findAll((n) => n.props.accessibilityLabel === `Your days drew ${name}. ${reference}`)[0].props.onPress(); });
      const place = referenceToRoute(reference)!;
      expect(mockNavigate).toHaveBeenLastCalledWith({
        pathname: '/(tabs)/(bible)/reader',
        params: { bookId: String(place.bookId), chapter: String(place.chapter), verse: String(place.verse) },
      });
    });

    it.each([['(today)', '../../app/(tabs)/(today)/series-detail'], ['(study)', '../../app/(tabs)/(study)/series-detail'], ['(you)', '../../app/(tabs)/(you)/series-detail']])('can be shared and kept as a book from its own page in %s', async (_tab, file) => {
      const Screen = jest.requireActual(file).default;
      const { exportDevotionalToPDF } = jest.requireMock('@/lib/pdf-export');
      mockDevotionals = [finished];
      mockParams = { id: 'devo-1' };
      let tree!: ReactTestRenderer;
      act(() => { tree = renderer.create(React.createElement(Screen)); });
      act(() => { tree.root.findAllByProps({ testID: 'finished-share' })[0].props.onPress(); });
      expect(tree.root.findByType('SeriesShareSheet' as never).props).toMatchObject({ series: finished });
      await act(async () => { tree.root.findAllByProps({ testID: 'finished-book' })[0].props.onPress(); });
      expect(exportDevotionalToPDF).toHaveBeenLastCalledWith(finished, expect.objectContaining({ translation: 'BSB' }));
    });

    it('brings back a line the reader marked, and opens it where it stands', () => {
      mockKept = { highlights: [{ id: 'h1', devotionalId: 'devo-1', dayNumber: 2, highlightedText: 'Held fast', createdAt: start }], bookmarks: [], journalEntries: [] };
      const tree = open();
      const line = tree.root.findAllByProps({ testID: 'shelf-line' })[0].props;
      expect(line.accessibilityLabel).toBe('You marked this on Day 2, Day 2 title. Held fast');
      act(() => { line.onPress(); });
      expect(mockPush.mock.calls.at(-1)?.[0].params).toMatchObject({ dayNumber: '2', readOnly: '1', highlightId: 'h1' });
    });

    it('speaks of one day after a series of one', () => {
      mockDevotionals = [{ ...finished, totalDays: 1, days: [finished.days[0]] }];
      mockParams = { id: 'devo-1' };
      let tree!: ReactTestRenderer;
      act(() => { tree = renderer.create(React.createElement(SeriesArcScreen)); });
      expect(allRenderedText(tree)).toContain('Your day drew ');
    });

    it('keeps the picture a surprise while a day is still to be read', () => {
      mockDevotionals = [{ ...finished, days: [finished.days[0], { ...finished.days[1], isRead: false }] }];
      mockParams = { id: 'devo-1' };
      let tree!: ReactTestRenderer;
      act(() => { tree = renderer.create(React.createElement(SeriesArcScreen)); });
      expect(allRenderedText(tree)).not.toContain('drew');
    });

    it('offers a new series, and says nothing about saves when there are none', () => {
      const text = allRenderedText(open());
      expect(text).toContain('New series');
      expect(text).not.toContain('You kept');
    });

    it('offers the series in progress instead when there is one', () => {
      mockCurrentDevotionalId = 'devo-2';
      mockDevotionals = [finished, withActs({ id: 'devo-2', title: 'Second' })];
      mockParams = { id: 'devo-1' };
      let tree!: ReactTestRenderer;
      act(() => { tree = renderer.create(React.createElement(SeriesArcScreen)); });
      expect(allRenderedText(tree)).toContain('Today’s reading');
      expect(allRenderedText(tree)).not.toContain('New series');
    });
  });

  it('shows a completed series without inventing a next season', () => {
    mockDevotionals = [
      withActs({
        totalDays: 2,
        currentDay: 3,
        seriesArc: {
          totalDaysPlanned: 2,
          overarchingTheme: 'God in ordinary hours',
          narrativeShape: 'shape',
          dayHints: [],
          isOpenEnded: false,
          createdAt: start,
          acts: [{ name: 'Wilderness', fromDay: 1, toDay: 2, function: 'Begin.' }],
        },
        days: [
          day(1, { isRead: true, readAt: start }),
          day(2, { isRead: true, readAt: todayIso, title: 'Last page' }),
        ],
      }),
    ];
    const text = allRenderedText(renderTab());
    expect(text).not.toContain('Series complete');
    expect(text).toContain('Last page');
    expect(text).toContain('Read again');
    expect(text).not.toContain('Season 03');
  });
});


it('names the series once, on the tab and on its own page', () => {
  const named = (tree: { root: { findAll: (match: (node: any) => boolean) => unknown[] } }) => tree.root.findAll((node) => node.type === 'Text' && node.props.children === 'Ordinary Hours');
  expect(named(renderTab() as never)).toHaveLength(1);
  mockParams = { id: 'devo-1' };
  let tree!: ReactTestRenderer;
  act(() => { tree = renderer.create(React.createElement(SeriesArcScreen)); });
  expect(tree.root.findAllByProps({ testID: 'active-series-cover' }).length).toBeGreaterThan(0);
  expect(named(tree as never)).toHaveLength(1);
});

it('uses the planned series total for history progress', () => {
  mockParams = { id: 'devo-1' };
  mockDevotionals = [withActs({ totalDays: 7, seriesArc: { ...withActs().seriesArc!, totalDaysPlanned: 3 }, days: [day(1, { isRead: true }), day(2, { isRead: true })] })];
  let tree!: ReactTestRenderer;
  act(() => { tree = renderer.create(React.createElement(SeriesArcScreen)); });
  expect(allRenderedText(tree)).toContain('2 of 3 completed');
});

it('labels a paused series day not prepared and leaves the check to the reader', () => {
  mockParams = { id: 'devo-1' };
  mockCurrentDevotionalId = 'devo-2';
  const devotional = withActs();
  mockDevotionals = [{ ...devotional, days: [...devotional.days.slice(0, 3), day(4, { id: 'local-day-4' })] }];
  let tree!: ReactTestRenderer;
  act(() => { tree = renderer.create(React.createElement(SeriesArcScreen)); });

  const text = allRenderedText(tree);
  expect(text).toContain('This day wasn’t written');
  expect(text).toContain('Not prepared');
  expect(text).not.toMatch(/being prepared/i);

  const button = tree.root.findAllByProps({ testID: 'book-continue-reading' })[0];
  act(() => { button.props.onPress(); });
  expect(mockPush.mock.calls[0][0].params).toMatchObject({ devotionalId: 'devo-1', dayNumber: '4', readOnly: '1' });
});

it('takes a reader from a missing series to the library in the same tab', () => {
  mockParams = { id: 'gone' };
  mockDevotionals = [];
  let tree!: ReactTestRenderer;
  act(() => { tree = renderer.create(<SeriesArcScreen hostTab="(today)" />); });
  const action = tree.root.findAll((n) => n.props.label === 'Your library')[0];
  act(() => action.props.onPress());
  expect(mockReplace).toHaveBeenCalledWith({ pathname: '/(tabs)/(today)/past-devotionals' });
});
