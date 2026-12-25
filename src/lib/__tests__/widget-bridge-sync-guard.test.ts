/**
 * RS10-1: syncWidgets() fingerprint guard.
 *
 * Two calls with identical shared-props inputs must collapse to a single
 * native updateTimeline call per widget. A state change must fire again.
 *
 * The inputs that drive the fingerprint are:
 *   streakCurrent, streakLastReadDate (→ hasReadToday),
 *   current day id/title/scripture, weeklyProgress (from allDevotionals).
 */

// ── Mock native widget modules — jest.fn() inside factory avoids hoisting ──
jest.mock('@/lib/load-day-words', () => ({ loadDayWords: jest.fn(async () => false) }));
jest.mock('@/widgets/ios/UnfoldStreak', () => ({
  __esModule: true,
  default: { updateTimeline: jest.fn() },
}));
jest.mock('@/widgets/ios/UnfoldToday', () => ({
  __esModule: true,
  default: { updateTimeline: jest.fn() },
}));
// "By heart" is sent only its verses, and only when it has others. As here, it mostly has them.
jest.mock('@/widgets/ios/UnfoldDashboard', () => ({
  __esModule: true,
  default: {
    updateTimeline: jest.fn(),
    getTimeline: jest.fn(async () => [{ date: new Date(), props: mockHeart() }]),
  },
}));
const mockHeart = jest.fn((): object => jest.requireActual('@/lib/widget-heart').heartProps('BSB', undefined));
jest.mock('@/widgets/ios/UnfoldVerse', () => ({
  __esModule: true,
  default: { updateTimeline: jest.fn() },
}));

// ── Mock widget-timeline ───────────────────────────────────────────────────────
// The fingerprint runs on the real series fields, so it sees devotional readAt
// changes. Only the timeline the bridge pushes is stubbed.
jest.mock('@/lib/widget-timeline', () => ({
  ...jest.requireActual('@/lib/widget-timeline'),
  buildWidgetTimelineEntries: jest.fn(() => [{ date: new Date(), props: {} }]),
}));

// ── Logger no-op ──────────────────────────────────────────────────────────────
jest.mock('@/lib/logger', () => ({
  logger: { log: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));

// ── Zustand store stub — mutable object shared across tests ───────────────────
const mockStoreState = {
  bibleReaderSettings: { translation: 'BSB' },
  streakCurrent: 3,
  streakLongest: 10,
  streakLastReadDate: null as string | null,
  user: null as null | { readingDuration: number },
  devotionals: [] as {
    id?: string;
    days?: { dayNumber?: number; title?: string; readAt?: string }[];
  }[],
  getCurrentDevotional: (): null | {
    id: string;
    currentDay: number;
    days?: {
      dayNumber: number;
      title?: string;
      scriptureReference?: string;
      scriptureText?: string;
    }[];
  } => null,
};

jest.mock('@/lib/store', () => ({
  useUnfoldStore: { getState: () => mockStoreState },
}));

// ── Imports AFTER all mocks ───────────────────────────────────────────────────
import { syncWidgets, clearWidgets, resetWidgetSyncFingerprintForTesting } from '@/lib/widget-bridge';
import { setDayWords } from '@/lib/day-words';
import { heartProps } from '@/lib/widget-heart';
import { loadDayWords } from '@/lib/load-day-words';
import { WIDGET_DAY_READY_LINES } from '@/lib/widget-timeline';
import UnfoldStreakDefault from '@/widgets/ios/UnfoldStreak';
import UnfoldTodayDefault from '@/widgets/ios/UnfoldToday';
import UnfoldDashboardDefault from '@/widgets/ios/UnfoldDashboard';
import UnfoldVerseDefault from '@/widgets/ios/UnfoldVerse';

// Access mock functions from the already-mocked modules
function updateTimelineMocks(): jest.Mock[] {
  return [
    (UnfoldStreakDefault as unknown as { updateTimeline: jest.Mock }).updateTimeline,
    (UnfoldTodayDefault as unknown as { updateTimeline: jest.Mock }).updateTimeline,
    (UnfoldVerseDefault as unknown as { updateTimeline: jest.Mock }).updateTimeline,
  ];
}

function totalUpdateTimelineCalls(): number {
  return updateTimelineMocks().reduce((acc, fn) => acc + fn.mock.calls.length, 0);
}

beforeEach(() => {
  updateTimelineMocks().forEach((fn) => fn.mockClear());
  resetWidgetSyncFingerprintForTesting();
  // Reset store state to baseline
  mockStoreState.streakCurrent = 3;
  mockStoreState.streakLongest = 10;
  mockStoreState.streakLastReadDate = null;
  mockStoreState.user = null;
  mockStoreState.devotionals = [];
  mockStoreState.getCurrentDevotional = () => null;
});

describe('clearWidgets (P3-4 full reset)', () => {
  it('pushes an empty timeline to every widget regardless of store state and resets the fingerprint', () => {
    mockStoreState.streakCurrent = 5;
    mockStoreState.getCurrentDevotional = () => ({ id: 'd1', currentDay: 2, days: [{ dayNumber: 2, title: 'Day 2' }] });
    syncWidgets();
    expect(totalUpdateTimelineCalls()).toBe(3);

    clearWidgets();
    expect(totalUpdateTimelineCalls()).toBe(6);

    const { buildWidgetTimelineEntries } = jest.requireMock('@/lib/widget-timeline') as {
      buildWidgetTimelineEntries: jest.Mock;
    };
    const calls = buildWidgetTimelineEntries.mock.calls;
    expect(calls[calls.length - 1][0]).toEqual({
      streakCurrent: 0,
      streakLongest: 0,
      streakLastReadDate: null,
      readingDuration: 5,
      currentDevotional: null,
      allDevotionals: [],
    });

    // Fingerprint was reset: an unchanged store still re-syncs afterwards.
    syncWidgets();
    expect(totalUpdateTimelineCalls()).toBe(9);
  });

  it('is non-fatal when a widget module throws', () => {
    updateTimelineMocks()[0].mockImplementationOnce(() => {
      throw new Error('no widget extension');
    });
    expect(() => clearWidgets()).not.toThrow();
  });
});

describe('the Bible’s own words', () => {
  it('follow in a second push once they are looked up', async () => {
    mockStoreState.getCurrentDevotional = () => ({
      id: 'd1', currentDay: 1, days: [{ dayNumber: 1, scriptureReference: 'Psalm 23:1', scriptureText: 'Own text.' }],
    });
    jest.mocked(loadDayWords).mockImplementationOnce(async () => {
      setDayWords({ translation: 'BSB', words: new Map([['Psalm 23:1', 'The LORD is my shepherd.']]) });
      return true;
    });
    syncWidgets();
    expect(totalUpdateTimelineCalls()).toBe(3);
    await Promise.resolve();
    await Promise.resolve();
    expect(jest.mocked(loadDayWords)).toHaveBeenLastCalledWith(['Psalm 23:1', 'Psalm 23:1'], 'BSB');
    expect(totalUpdateTimelineCalls()).toBe(6);
    setDayWords({ translation: 'BSB', words: new Map() });
  });
});

describe('syncWidgets fingerprint guard (RS10-1)', () => {
  it('two consecutive syncs with identical state → only ONE native updateTimeline call per widget', () => {
    syncWidgets();
    syncWidgets();

    // 3 widgets × 1 call each = 3 total (not 6)
    expect(totalUpdateTimelineCalls()).toBe(3);
  });

  it('state change (streakCurrent) → second sync fires updateTimeline again', () => {
    syncWidgets();
    mockStoreState.streakCurrent = 4;
    syncWidgets();

    // 3 widgets × 2 calls each = 6
    expect(totalUpdateTimelineCalls()).toBe(6);
  });

  it('state change (streakLastReadDate) → second sync fires updateTimeline again', () => {
    syncWidgets();
    mockStoreState.streakLastReadDate = '2026-06-10';
    syncWidgets();

    expect(totalUpdateTimelineCalls()).toBe(6);
  });

  it('state change (current day title) → second sync fires updateTimeline again', () => {
    const devo = { id: 'd1', currentDay: 1, days: [{ dayNumber: 1, title: 'Day 1' }] };
    mockStoreState.getCurrentDevotional = () => devo;
    syncWidgets();

    mockStoreState.getCurrentDevotional = () => ({
      ...devo,
      days: [{ dayNumber: 1, title: 'Day 1 Updated' }],
    });
    syncWidgets();

    expect(totalUpdateTimelineCalls()).toBe(6);
  });

  it('another translation → fires again, and only The hours gets its verses', () => {
    syncWidgets();
    mockStoreState.bibleReaderSettings.translation = 'KJV';
    syncWidgets();
    mockStoreState.bibleReaderSettings.translation = 'BSB';
    const sent = (widget: unknown) =>
      (widget as { updateTimeline: jest.Mock }).updateTimeline.mock.calls.map(([entries]) => entries[0].props.hours);
    const [bsb, kjv] = sent(UnfoldVerseDefault);
    expect(bsb).toHaveLength(42);
    expect(bsb[0]).toEqual(['Psalm 63:6', 'When I remember You on my bed, I think of You through the watches of the night.']);
    expect(kjv[0]).toEqual(['Psalm 63:6', 'When I remember thee upon my bed, and meditate on thee in the night watches.']);
    expect(sent(UnfoldTodayDefault)).toEqual([undefined, undefined]);
  });

  it('sends no null, which iOS cannot store', () => {
    syncWidgets();
    clearWidgets();
    for (const push of updateTimelineMocks()) {
      expect(push).toHaveBeenCalledTimes(2);
      for (const [entries] of push.mock.calls) expect(JSON.stringify(entries)).not.toContain('null');
    }
  });

  it('a day read → only Your sky gets the stars', () => {
    const series = (isRead: boolean) => ({
      id: 'd1',
      currentDay: 1,
      totalDays: 3,
      createdAt: '2026-12-01T08:00:00.000Z',
      days: [{ dayNumber: 1, title: 'Day 1', isRead }],
    });
    for (const isRead of [false, true]) {
      mockStoreState.devotionals = [series(isRead)];
      mockStoreState.getCurrentDevotional = () => series(isRead);
      syncWidgets();
    }
    const sent = (widget: unknown) =>
      (widget as { updateTimeline: jest.Mock }).updateTimeline.mock.calls.map(([entries]) => entries[0].props.sky);
    expect(sent(UnfoldTodayDefault).map((sky) => sky.kept)).toEqual([[false, false, false], [true, false, false]]);
    expect(sent(UnfoldVerseDefault)).toEqual([undefined, undefined]);
  });

  it('a finished series removed → fires again, as its picture leaves the sky', () => {
    const now = { id: 'd1', currentDay: 1, totalDays: 3, createdAt: '2026-12-01T08:00:00.000Z', days: [{ dayNumber: 1, title: 'Day 1' }] };
    // Read long ago, so nothing else that the widgets show changes with it.
    const old = { ...now, id: 'd0', totalDays: 1, days: [{ dayNumber: 1, title: 'Day 1', isRead: true, readAt: '2026-01-01T08:00:00.000Z' }] };
    mockStoreState.getCurrentDevotional = () => now;
    mockStoreState.devotionals = [now, old];
    syncWidgets();
    mockStoreState.devotionals = [now];
    syncWidgets();
    expect(totalUpdateTimelineCalls()).toBe(6);
  });

  it('state change (current day scripture) → second sync fires updateTimeline again (UnfoldVerse)', () => {
    const day = {
      dayNumber: 1,
      title: 'Day 1',
      scriptureReference: 'Isaiah 40:28',
      scriptureText: 'Do you not know? Have you not heard?',
    };
    mockStoreState.getCurrentDevotional = () => ({ id: 'd1', currentDay: 1, days: [day] });
    syncWidgets();

    mockStoreState.getCurrentDevotional = () => ({
      id: 'd1',
      currentDay: 1,
      days: [{ ...day, scriptureText: 'The LORD is the everlasting God.' }],
    });
    syncWidgets();
    expect(totalUpdateTimelineCalls()).toBe(6);

    mockStoreState.getCurrentDevotional = () => ({
      id: 'd1',
      currentDay: 1,
      days: [
        {
          ...day,
          scriptureReference: 'Isaiah 40:28-31',
          scriptureText: 'The LORD is the everlasting God.',
        },
      ],
    });
    syncWidgets();
    expect(totalUpdateTimelineCalls()).toBe(9);
  });

  it('finishing the last day after reading another series that day → fires again (days read in this series)', () => {
    jest.useFakeTimers({ now: new Date(2026, 5, 10, 14, 0) });
    try {
      // Series b was read this morning, so the streak and the week already show today.
      const readThisMorning = new Date(2026, 5, 10, 9, 0).toISOString();
      const other = { id: 'b', currentDay: 2, totalDays: 7, days: [{ dayNumber: 1, isRead: true, readAt: readThisMorning }] };
      const series = (lastDayRead: boolean) => ({
        id: 'a',
        currentDay: 7,
        totalDays: 7,
        days: Array.from({ length: 7 }, (_, i) => ({
          dayNumber: i + 1,
          title: `Day ${i + 1}`,
          scriptureReference: 'Psalm 23:1',
          scriptureText: 'The LORD is my shepherd; I shall not want.',
          isRead: i < 6 || lastDayRead,
          readAt: i < 6 ? new Date(2026, 5, 3 + i, 9, 0).toISOString() : lastDayRead ? new Date(2026, 5, 10, 13, 0).toISOString() : undefined,
        })),
      });
      mockStoreState.streakLastReadDate = readThisMorning;
      mockStoreState.devotionals = [other, series(false)];
      mockStoreState.getCurrentDevotional = () => series(false);
      syncWidgets();
      expect(totalUpdateTimelineCalls()).toBe(3);

      // Day 7 read: currentDay cannot advance past the last day, and the
      // streak (already read today) and the week do not change.
      mockStoreState.devotionals = [other, series(true)];
      mockStoreState.getCurrentDevotional = () => series(true);
      syncWidgets();
      expect(totalUpdateTimelineCalls()).toBe(6);
    } finally {
      jest.useRealTimers();
    }
  });

  it('state change (weeklyProgress via devotionals readAt) → second sync fires updateTimeline again', () => {
    syncWidgets();
    mockStoreState.devotionals = [
      { id: 'd1', days: [{ readAt: new Date().toISOString() }] },
    ];
    syncWidgets();

    expect(totalUpdateTimelineCalls()).toBe(6);
  });

  it('state change (readingDuration / readingMinutes) → second sync fires updateTimeline again (FAP-LIB-4)', () => {
    // Baseline: user with readingDuration=5
    mockStoreState.user = { readingDuration: 5 };
    syncWidgets();

    // Change reading duration — widgets render this value (totalMinutes) so
    // the fingerprint must include it to trigger a re-sync.
    mockStoreState.user = { readingDuration: 15 };
    syncWidgets();

    // 3 widgets × 2 calls = 6
    expect(totalUpdateTimelineCalls()).toBe(6);
  });

  it('same readingDuration repeated → second sync does not fire updateTimeline again', () => {
    mockStoreState.user = { readingDuration: 15 };
    syncWidgets();
    syncWidgets(); // identical state

    expect(totalUpdateTimelineCalls()).toBe(3);
  });

  it('three syncs: first fires, second and third (same state) skip', () => {
    syncWidgets();
    syncWidgets();
    syncWidgets();

    // Only the first fires: 3 widgets × 1 call = 3
    expect(totalUpdateTimelineCalls()).toBe(3);
  });
});

describe('syncWidgets follows the day Today shows', () => {
  const readThisMorning = new Date(2026, 9, 7, 8, 0).toISOString();
  // Day 5 was read this morning, so advanceDay moved currentDay to Day 6.
  const series = ({ day5Title = 'Title 5', withDay6 = false } = {}) => ({
    id: 'd1',
    currentDay: 6,
    totalDays: 7,
    days: [
      ...[1, 2, 3, 4, 5].map((n) => ({
        dayNumber: n,
        title: n === 5 ? day5Title : `Title ${n}`,
        scriptureReference: `Psalm ${n}:1`,
        scriptureText: `Verse ${n}.`,
        quotableLine: `Line ${n}`,
        isRead: true,
        readAt: n === 5 ? readThisMorning : new Date(2026, 9, 2 + n, 8, 0).toISOString(),
      })),
      ...(withDay6
        ? [{ dayNumber: 6, title: 'Title 6', scriptureReference: 'Psalm 6:1', scriptureText: 'Verse 6.', quotableLine: 'Line 6', isRead: false }]
        : []),
    ],
  });
  function showSeries(devotional: ReturnType<typeof series>) {
    mockStoreState.streakLastReadDate = readThisMorning;
    mockStoreState.devotionals = [devotional];
    mockStoreState.getCurrentDevotional = () => devotional;
  }

  beforeEach(() => jest.useFakeTimers({ now: new Date(2026, 9, 7, 14, 0) }));
  afterEach(() => jest.useRealTimers());

  it('pushes no extra timeline each day while the next day stays off the device', () => {
    const { buildWidgetTimelineEntries } = jest.requireMock('@/lib/widget-timeline') as {
      buildWidgetTimelineEntries: jest.Mock;
    };
    buildWidgetTimelineEntries.mockImplementation(
      jest.requireActual('@/lib/widget-timeline').buildWidgetTimelineEntries
    );
    try {
      const todayWidget = (UnfoldTodayDefault as unknown as { updateTimeline: jest.Mock }).updateTimeline;
      showSeries(series());
      syncWidgets();
      // Thursday: the read moved to yesterday, so what the widget shows changes once.
      jest.setSystemTime(new Date(2026, 9, 8, 14, 0));
      syncWidgets();
      expect(todayWidget).toHaveBeenCalledTimes(2);
      // Friday and Saturday of the same week: only the midnight line would turn over.
      for (const date of [9, 10]) {
        jest.setSystemTime(new Date(2026, 9, date, 14, 0));
        syncWidgets();
      }
      expect(todayWidget).toHaveBeenCalledTimes(2);
    } finally {
      buildWidgetTimelineEntries.mockImplementation(() => [{ date: new Date(), props: {} }]);
    }
  });

  it('pushes the day read today, then pushes once more when the next day lands', () => {
    const { buildWidgetTimelineEntries } = jest.requireMock('@/lib/widget-timeline') as {
      buildWidgetTimelineEntries: jest.Mock;
    };
    buildWidgetTimelineEntries.mockImplementation(
      jest.requireActual('@/lib/widget-timeline').buildWidgetTimelineEntries
    );
    try {
      const todayWidget = (UnfoldTodayDefault as unknown as { updateTimeline: jest.Mock }).updateTimeline;
      const titles = (call: number) =>
        (todayWidget.mock.calls[call][0] as { props: { dayTitle: string } }[]).map((e) => e.props.dayTitle);

      showSeries(series());
      syncWidgets();
      syncWidgets();
      expect(todayWidget).toHaveBeenCalledTimes(1);
      // At midnight Day 6 is still not on the device: the entry names it as ready.
      const [nowTitle, midnightTitle] = titles(0);
      expect(nowTitle).toBe('Title 5');
      expect(WIDGET_DAY_READY_LINES.map((line) => line(6))).toContain(midnightTitle);

      // The focus pull or the day watch lands Day 6 on the device.
      showSeries(series({ withDay6: true }));
      syncWidgets();
      expect(todayWidget).toHaveBeenCalledTimes(2);
      expect(titles(1)).toEqual(['Title 5', 'Title 6']);
      expect(todayWidget.mock.calls[1][0][0].props.nextDayTitle).toBe('Title 6');
    } finally {
      buildWidgetTimelineEntries.mockImplementation(() => [{ date: new Date(), props: {} }]);
    }
  });

  it('pushes again when the day read today changes, though currentDay did not', () => {
    showSeries(series());
    syncWidgets();

    showSeries(series({ day5Title: 'Title 5, as the server wrote it' }));
    syncWidgets();
    expect(totalUpdateTimelineCalls()).toBe(6);
  });
});

describe('By heart', () => {
  const heart = UnfoldDashboardDefault as unknown as { updateTimeline: jest.Mock; getTimeline: jest.Mock };
  const sent = async () => {
    syncWidgets();
    await new Promise(setImmediate);
    return heart.updateTimeline.mock.calls.map(([entries]) => entries);
  };
  beforeEach(() => heart.updateTimeline.mockClear());
  afterEach(() => { mockStoreState.bibleReaderSettings.translation = 'BSB'; });

  it('is left alone while it has the right verses, since a push would only cost', async () => {
    mockHeart.mockReturnValueOnce({ ...heartProps('BSB', undefined), place: 3, step: 5 });
    expect(await sent()).toEqual([]);
  });

  it('keeps the place its reader tapped to when the translation changes', async () => {
    mockHeart.mockReturnValueOnce({ ...heartProps('BSB', undefined), place: 3, step: 5, shownOn: '2026-12-25' });
    mockStoreState.bibleReaderSettings.translation = 'KJV';
    const [[entry], ...more] = await sent();
    expect(more).toEqual([]);
    expect(entry.props).toEqual({ ...heartProps('KJV', undefined), place: 3, step: 5, shownOn: '2026-12-25' });
  });

  it('gets its verses at the first sync, also over what the widget before it had stored', async () => {
    mockHeart.mockReturnValueOnce({ dayTitle: 'Mercy', weeklyProgress: '1,0' });
    const [[entry]] = await sent();
    expect(entry.props).toEqual(heartProps('BSB', undefined));
    heart.updateTimeline.mockClear();
    heart.getTimeline.mockResolvedValueOnce([]);
    expect((await sent())[0][0].props).toEqual(heartProps('BSB', undefined));
  });

  it('starts over at a full reset', () => {
    clearWidgets();
    expect(heart.updateTimeline.mock.calls[0][0][0].props).toEqual(heartProps('BSB', undefined));
  });

  it('is non-fatal when the widget cannot be read', async () => {
    heart.getTimeline.mockRejectedValueOnce(new Error('no app group'));
    expect(await sent()).toEqual([]);
  });
});
