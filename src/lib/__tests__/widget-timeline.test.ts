import {
  getNextMidnight,
  buildWidgetSharedProps,
  buildWidgetTimelineEntries,
  getTodayReadingProps,
  getWidgetSeriesFields,
  WIDGET_DAY_READY_LINES,
  WIDGET_SERIES_DONE_LINE,
  type WidgetStateSlice,
} from '@/lib/widget-timeline';
import { copyRuleBreaks } from './fixtures/copy-rules';

const day = (over: Record<string, unknown> = {}) => ({
  dayNumber: 1,
  title: 'Day title',
  scriptureReference: 'John 1:1',
  scriptureText: 'In the beginning…',
  bodyText: '',
  quotableLine: 'A line',
  isRead: false,
  ...over,
});

const devo = (days: unknown[], over: Record<string, unknown> = {}) =>
  ({
    id: 'd1',
    title: 'Quiet Path Series',
    totalDays: 3,
    currentDay: 1,
    days,
    createdAt: '2026-06-01',
    userContext: { name: '', aboutMe: '', currentSituation: '', emotionalState: '' },
    ...over,
  }) as never;

const slice = (over: Partial<WidgetStateSlice> = {}): WidgetStateSlice => ({
  readingDuration: 5,
  currentDevotional: null,
  ...over,
});

describe('getNextMidnight', () => {
  it('returns 00:00:00.000 of the next calendar day', () => {
    const now = new Date(2026, 5, 10, 20, 15, 30, 123); // Wed Jun 10, 20:15
    expect(getNextMidnight(now).getTime()).toBe(new Date(2026, 5, 11, 0, 0, 0, 0).getTime());
  });

  it('rolls over month boundaries', () => {
    const now = new Date(2026, 5, 30, 23, 59, 59);
    expect(getNextMidnight(now).getTime()).toBe(new Date(2026, 6, 1, 0, 0, 0, 0).getTime());
  });
});

describe('buildWidgetSharedProps', () => {
  it('fills safe defaults with no devotional', () => {
    const p = buildWidgetSharedProps(slice(), new Date(2026, 5, 10, 14, 0), 'now');
    expect(p.devotionalTitle).toBe('Unfold');
    expect(p.dayTitle).toBe('Start your series');
    expect(p.dayNumber).toBe(0);
    expect(p.totalDays).toBe(0);
    expect(p.seriesReadToday).toBe(false);
  });

  it('uses the series boundary for totalDays', () => {
    const d = devo([day()], {
      totalDays: 7,
      seriesArc: { totalDaysPlanned: 3 },
    });
    const p = buildWidgetSharedProps(slice({ currentDevotional: d }), new Date(2026, 5, 10, 14, 0), 'now');
    expect(p.totalDays).toBe(3);
  });
});

describe('buildWidgetTimelineEntries', () => {
  it('returns [now, nextMidnight] entries built by the SAME helper', () => {
    const now = new Date(2026, 5, 10, 14, 0);
    const d = devo([day({ isRead: true, readAt: new Date(2026, 5, 10, 9, 0).toISOString() }), day({ dayNumber: 2 })], { currentDay: 2 });
    const entries = buildWidgetTimelineEntries(slice({ currentDevotional: d }), now);
    expect(entries).toHaveLength(2);
    expect(entries[0].date.getTime()).toBe(now.getTime());
    expect(entries[1].date.getTime()).toBe(new Date(2026, 5, 11, 0, 0, 0, 0).getTime());
    expect(entries[0].props.seriesReadToday).toBe(true);
    expect(entries[1].props.seriesReadToday).toBe(false); // the staleness fix
  });

  it('keeps the day read today until midnight, though advanceDay moved currentDay on', () => {
    const readAt = new Date(2026, 5, 10, 9, 0).toISOString();
    const d = devo(
      [
        day({ dayNumber: 1, isRead: true, readAt: new Date(2026, 5, 8, 9, 0).toISOString() }),
        day({ dayNumber: 2, isRead: true, readAt: new Date(2026, 5, 9, 9, 0).toISOString() }),
        day({
          dayNumber: 3,
          isRead: true,
          readAt,
          scriptureReference: 'Psalm 23:1-2',
          scriptureText: 'The LORD is my shepherd; I shall not want. He makes me lie down in green pastures.',
        }),
        day({
          dayNumber: 4,
          scriptureReference: 'Psalm 46:10',
          scriptureText: 'Be still, and know that I am God. I will be exalted among the nations.',
        }),
      ],
      { totalDays: 7, currentDay: 4 }
    );
    const [today, midnight] = buildWidgetTimelineEntries(
      slice({ currentDevotional: d }),
      new Date(2026, 5, 10, 14, 0)
    );
    expect(today.props).toMatchObject({
      dayNumber: 3,
      seriesReadToday: true,
      scriptureReference: 'Psalm 23:1-2',
    });
    expect(midnight.props).toMatchObject({
      dayNumber: 4,
      seriesReadToday: false,
      scriptureReference: 'Psalm 46:10',
    });
  });

  it('marks this series read today only for a reading in it', () => {
    // Whatever else was read this morning, this series has not been.
    const d = devo(
      [day({ dayNumber: 1, isRead: true, readAt: new Date(2026, 5, 8, 9, 0).toISOString() }), day({ dayNumber: 2 })],
      { totalDays: 7, currentDay: 2 }
    );
    const p = buildWidgetSharedProps(
      slice({ currentDevotional: d }),
      new Date(2026, 5, 10, 14, 0),
      'now'
    );
    expect(p).toMatchObject({ seriesReadToday: false });
  });

  it('keeps the series day while that day has no content yet', () => {
    const d = devo(
      [day({ dayNumber: 1, isRead: true, readAt: new Date(2026, 5, 8, 9, 0).toISOString() })],
      { totalDays: 7, currentDay: 2 }
    );
    const [entry] = buildWidgetTimelineEntries(
      slice({ currentDevotional: d }),
      new Date(2026, 5, 10, 14, 0)
    );
    expect(entry.props).toMatchObject({ dayNumber: 2, scriptureReference: '' });
  });
});

describe('the widgets name the day Today shows', () => {
  // Day 5 was read this morning, so advanceDay moved currentDay to Day 6,
  // which Today keeps locked until tomorrow.
  const readThisMorning = new Date(2026, 9, 7, 8, 0).toISOString();
  const now = new Date(2026, 9, 7, 14, 0);
  const seriesDay = (dayNumber: number, over: Record<string, unknown> = {}) =>
    day({
      dayNumber,
      title: `Title ${dayNumber}`,
      scriptureReference: `Psalm ${dayNumber}:1`,
      scriptureText: `Verse ${dayNumber}.`,
      quotableLine: `Line ${dayNumber}`,
      ...over,
    });
  const readDays = (lastReadAt: string) =>
    [1, 2, 3, 4, 5].map((n) =>
      seriesDay(n, {
        isRead: true,
        readAt: n === 5 ? lastReadAt : new Date(2026, 9, 2 + n, 8, 0).toISOString(),
      })
    );
  const entriesFor = (days: unknown[]) => {
    const d = devo(days, { totalDays: 7, currentDay: 6 });
    return buildWidgetTimelineEntries(
      slice({ currentDevotional: d }),
      now
    );
  };

  it('keeps the day read today until midnight while the next day is not on the device', () => {
    const [today] = entriesFor(readDays(readThisMorning));
    expect(today.props).toMatchObject({
      dayTitle: 'Title 5',
      dayNumber: 5,
      scriptureReference: 'Psalm 5:1',
      scriptureText: 'Verse 5.',
      nextDayTitle: '',
    });
  });

  // Sync can bring `currentDay` back one past the end.
  it.each([6, 7])('points ahead from the morning after the last day, and keeps its verse (currentDay %i of 6)', (currentDay) => {
    const last = [...readDays(new Date(2026, 9, 7, 8, 0).toISOString()), seriesDay(6, { isRead: true, readAt: readThisMorning })];
    const d = devo(last, { totalDays: 6, currentDay });
    const done = {
      dayTitle: WIDGET_SERIES_DONE_LINE, dayNumber: 6, scriptureText: 'Verse 6.', scriptureReference: 'Psalm 6:1',
    };
    const at = (when: Date) => buildWidgetTimelineEntries(
      slice({ currentDevotional: d }),
      when,
    ).map((entry) => entry.props);

    expect(at(now)[0]).toMatchObject({ dayTitle: 'Title 6', dayNumber: 6 });
    expect(at(now)[1]).toMatchObject(done);
    expect(at(getNextMidnight(now))).toEqual([expect.objectContaining(done), expect.objectContaining(done)]);
    expect(copyRuleBreaks(WIDGET_SERIES_DONE_LINE)).toEqual([]);
  });

  it('does not call a series done while a later day is unread or missing', () => {
    const earlier = readDays(new Date(2026, 9, 7, 8, 0).toISOString());
    for (const days of [earlier, [...earlier, seriesDay(6)]]) {
      const d = devo(days, { totalDays: 7, currentDay: 5 });
      expect(getTodayReadingProps(d, now, 'now').dayTitle).toBe('Title 5');
      expect(getTodayReadingProps(d, getNextMidnight(now), 'midnight').dayTitle).toBe('Title 5');
    }
  });

  it('names the next day at midnight, never "isn’t available" or "Start your series"', () => {
    const [, midnight] = entriesFor(readDays(readThisMorning));
    const readyLines = WIDGET_DAY_READY_LINES.map((line) => line(6));
    expect(readyLines).toContain(midnight.props.dayTitle);
    expect(midnight.props.dayTitle).not.toContain('available');
    expect(midnight.props).toMatchObject({
      dayNumber: 6,
      scriptureReference: '',
      scriptureText: '',
    });
  });

  it('draws a different ready line on consecutive mornings for one series', () => {
    const d = devo(readDays(readThisMorning), { totalDays: 7, currentDay: 6 });
    const lines = Array.from({ length: 60 }, (_, offset) =>
      getTodayReadingProps(d, new Date(2026, 9, 8 + offset), 'midnight').dayTitle
    );
    for (let i = 1; i < lines.length; i += 1) expect(lines[i]).not.toBe(lines[i - 1]);
    expect(new Set(lines).size).toBe(WIDGET_DAY_READY_LINES.length);
  });

  it('builds the sync key fields from the same entries the timeline pushes', () => {
    const d = devo(readDays(readThisMorning), { totalDays: 7, currentDay: 6 });
    const entries = buildWidgetTimelineEntries(slice({ currentDevotional: d }), now);
    const { reading, totalDays, seriesReadToday } = getWidgetSeriesFields(d, now);
    expect(reading).toHaveLength(entries.length);
    reading.forEach(({ dayTitle, readyLineShows, ...props }, i) => {
      const pushed = entries[i].props;
      expect(pushed).toMatchObject(props);
      // The ready line counts only as shown or not shown: its text stays out of the key.
      expect(dayTitle).toBe(readyLineShows ? '' : pushed.dayTitle);
    });
    expect(reading.map(({ readyLineShows }) => readyLineShows)).toEqual([false, true]);
    expect(entries[0].props).toMatchObject({ totalDays, seriesReadToday });
  });

  it('keeps the sync key fields the same each day while the next day stays off the device', () => {
    // Day 5 was read the week before; Day 6 never reached the device. Tuesday to Thursday of one week.
    const d = devo(
      [1, 2, 3, 4, 5].map((n) => seriesDay(n, { isRead: true, readAt: new Date(2026, 9, 1 + n, 8, 0).toISOString() })),
      { totalDays: 7, currentDay: 6 }
    );
    const days = [13, 14, 15].map((date) => new Date(2026, 9, date, 14, 0));
    const keys = days.map((date) => JSON.stringify(getWidgetSeriesFields(d, date)));
    expect(new Set(keys).size).toBe(1);
    // The line each midnight entry pushes still turns over. Only the key leaves its text out.
    const pushed = days.map((date) => getTodayReadingProps(d, getNextMidnight(date), 'midnight').dayTitle);
    expect(new Set(pushed).size).toBeGreaterThan(1);
  });

  it('keeps a behind reader on the day read today though the next day is on the device', () => {
    const [today, midnight] = entriesFor([...readDays(readThisMorning), seriesDay(6)]);
    expect(today.props).toMatchObject({
      dayTitle: 'Title 5',
      dayNumber: 5,
      scriptureReference: 'Psalm 5:1',
      nextDayTitle: 'Title 6',
    });
    expect(midnight.props).toMatchObject({
      dayTitle: 'Title 6',
      dayNumber: 6,
      scriptureReference: 'Psalm 6:1',
      nextDayTitle: '',
    });
  });

  it('names the unread day by number before its content reaches the device', () => {
    // Day 5 was read yesterday: Day 6 is today's reading, not pulled yet.
    const readYesterday = new Date(2026, 9, 6, 8, 0).toISOString();
    const [today] = entriesFor(readDays(readYesterday));
    expect(today.props).toMatchObject({
      dayTitle: 'Day 6 isn’t available yet',
      dayNumber: 6,
      scriptureReference: '',
    });
  });
});

describe('the midnight ready lines', () => {
  const lines = WIDGET_DAY_READY_LINES.map((line) => line(6));

  it.each(lines)('follow the copy rules: %s', (line) => {
    expect(copyRuleBreaks(line)).toEqual([]);
    expect(line).toContain('Day 6');
  });

  it.each(lines)('promise nothing about when the day comes: %s', (line) => {
    // Some readers never get the day: a lapsed subscription, a paused series.
    expect(line).not.toMatch(/\b(?:ready|available|open|opens|start|starts|wait|waits|waiting|arrive|arrives|unlock|unlocks|here)\b/i);
  });

  it.each(lines)('repeat nothing the labels around them say: %s', (line) => {
    // UnfoldVerse reads "Today's reading: <line>. Day 6 of 7. 6 min."
    // Every line names the day once, so the only Day N allowed is that one,
    // never the "Day N of M" beside it.
    expect(line).not.toMatch(/\btoday|\breading\b|\bday\s+\d+\s+of\b|\bof\s+\d|streak|minute/i);
    expect(line.match(/\bDay \d+/g)).toHaveLength(1);
  });
});
