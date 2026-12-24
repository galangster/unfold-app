import {
  getCurrentDevotional,
  getHomeDevotionalDayData,
  getTodayDayContext,
  getTodayReadKey,
  hasReadDevotionalToday,
  hasReadTodayGlobal,
  shouldAutoPrepareCurrentDevotionalDay,
  shouldPrepareCurrentDevotionalDay,
} from '../home-devotional-state';
import type { Devotional, DevotionalDay } from '../store';
import { dayIndexFor } from '../variation-bag';
import { getEveningWindDownBody, getMiddayCheckInBody, getMiddayCheckInCopy } from '@/constants/check-in-messages';

const today = new Date(2026, 3, 25, 12, 0, 0);

function day(overrides: Partial<DevotionalDay> = {}): DevotionalDay {
  return {
    id: 'day-1',
    devotionalId: 'dev-1',
    dayNumber: 1,
    title: 'Day 1',
    scriptureReference: 'John 1:1',
    scriptureText: 'In the beginning',
    bodyText: 'Body',
    quotableLine: 'Quote',
    isRead: false,
    ...overrides,
  };
}

function devotional(overrides: Partial<Devotional> = {}): Devotional {
  return {
    id: 'dev-1',
    title: 'Series',
    totalDays: 7,
    currentDay: 1,
    days: [],
    createdAt: '2026-04-24T00:00:00.000Z',
    updatedAt: '2026-04-24T00:00:00.000Z',
    userContext: {
      name: 'Nick',
      aboutMe: '',
      currentSituation: '',
      emotionalState: '',
    },
    generationMode: 'progressive',
    ...overrides,
  };
}

describe('home devotional state helpers', () => {
  it('prepares the due day after a spring-forward boundary', () => {
    const series = devotional({
      currentDay: 3,
      seriesStartDate: new Date(2026, 2, 7, 12, 0, 0).toISOString(),
      days: [],
    });

    expect(shouldPrepareCurrentDevotionalDay(series, new Date(2026, 2, 9, 12, 0, 0))).toBe(true);
  });

  it('finds the current devotional by id', () => {
    const current = devotional({ id: 'current' });
    expect(getCurrentDevotional([devotional({ id: 'other' }), current], 'current')).toBe(current);
    expect(getCurrentDevotional([current], null)).toBeUndefined();
  });

  it('detects whether the current devotional was read today', () => {
    const current = devotional({
      days: [
        day({ isRead: true, readAt: new Date(2026, 3, 24, 23, 0, 0).toISOString() }),
        day({ id: 'day-2', dayNumber: 2, isRead: true, readAt: new Date(2026, 3, 25, 9, 0, 0).toISOString() }),
      ],
    });

    expect(hasReadDevotionalToday({ devotionals: [current], currentDevotionalId: 'dev-1', now: today })).toBe(true);
    expect(hasReadDevotionalToday({ devotionals: [current], currentDevotionalId: 'missing', now: today })).toBe(false);
  });

  it('documents global streak read-today separately from current-devotional completion', () => {
    const readSeries = devotional({
      id: 'read-series',
      days: [day({ devotionalId: 'read-series', isRead: true, readAt: new Date(2026, 3, 25, 9, 0, 0).toISOString() })],
    });
    const currentSeries = devotional({
      id: 'current-series',
      days: [day({ devotionalId: 'current-series', isRead: false })],
    });

    expect(hasReadTodayGlobal({ streakLastReadDate: new Date(2026, 3, 25, 9, 0, 0).toISOString(), now: today })).toBe(true);
    expect(
      hasReadDevotionalToday({
        devotionals: [readSeries, currentSeries],
        currentDevotionalId: 'current-series',
        now: today,
      }),
    ).toBe(false);
  });

  it('keeps the Today hero focused on the completed day when the next generated day is tomorrow-locked', () => {
    const day6ReadToday = day({
      id: 'day-6',
      dayNumber: 6,
      title: "Today's Completed Reading",
      isRead: true,
      readAt: new Date(2026, 3, 25, 9, 0, 0).toISOString(),
    });
    const day7Generated = day({
      id: 'day-7',
      dayNumber: 7,
      title: "Tomorrow's Locked Reading",
      isRead: false,
    });

    const current = devotional({
      currentDay: 7,
      days: [day6ReadToday, day7Generated],
    });

    const homeDayData = getHomeDevotionalDayData(current, today);

    expect(homeDayData).toBe(day6ReadToday);
    expect(homeDayData?.dayNumber).toBe(6);
  });

  it('keeps the completed day available after reading behind the calendar', () => {
    const day6ReadToday = day({
      id: 'day-6',
      dayNumber: 6,
      title: "Yesterday's Catch-up Reading",
      isRead: true,
      readAt: new Date(2026, 3, 25, 9, 0, 0).toISOString(),
    });
    const day7Today = day({
      id: 'day-7',
      dayNumber: 7,
      title: "Today's reading",
      isRead: false,
    });

    const current = devotional({
      currentDay: 7,
      seriesStartDate: new Date(2026, 3, 19, 8, 0, 0).toISOString(),
      days: [day6ReadToday, day7Today],
    });

    const homeDayData = getHomeDevotionalDayData(current, today);

    expect(homeDayData).toBe(day6ReadToday);
    expect(homeDayData?.dayNumber).toBe(6);
  });

  it('prepares a progressive current day only when missing and calendar-eligible', () => {
    expect(
      shouldPrepareCurrentDevotionalDay(
        devotional({ currentDay: 2, seriesStartDate: new Date(2026, 3, 24, 8, 0, 0).toISOString() }),
        today,
      ),
    ).toBe(true);

    expect(
      shouldPrepareCurrentDevotionalDay(
        devotional({ currentDay: 2, seriesStartDate: new Date(2026, 3, 25, 8, 0, 0).toISOString() }),
        today,
      ),
    ).toBe(false);

    expect(
      shouldPrepareCurrentDevotionalDay(
        devotional({ currentDay: 2, days: [day({ dayNumber: 2 })] }),
        today,
      ),
    ).toBe(false);

    expect(shouldPrepareCurrentDevotionalDay(devotional({ generationMode: 'batch' }), today)).toBe(false);
  });

  it('does not prepare a day beyond the server-owned series arc boundary', () => {
    expect(
      shouldPrepareCurrentDevotionalDay(
        devotional({
          totalDays: 15,
          currentDay: 15,
          seriesStartDate: new Date(2026, 3, 10, 8, 0, 0).toISOString(),
          seriesArc: {
            totalDaysPlanned: 14,
            dayHints: Array.from({ length: 14 }, (_unused, index) => ({
              dayNumber: index + 1,
              themeHint: `Theme ${index + 1}`,
              scriptureRegion: 'Psalms',
              narrativeRole: 'deepening' as const,
            })),
            overarchingTheme: 'Boundary',
            narrativeShape: 'Arc',
            isOpenEnded: false,
            createdAt: '2026-04-10T08:00:00.000Z',
          },
        }),
        today,
      ),
    ).toBe(false);
  });

  it('only auto-prepares missing progressive days after premium is confirmed granted', () => {
    const missingEligibleDay = devotional({
      currentDay: 2,
      seriesStartDate: new Date(2026, 3, 24, 8, 0, 0).toISOString(),
    });

    expect(shouldAutoPrepareCurrentDevotionalDay(missingEligibleDay, 'granted', today)).toBe(true);
    expect(shouldAutoPrepareCurrentDevotionalDay(missingEligibleDay, 'denied', today)).toBe(false);
    expect(shouldAutoPrepareCurrentDevotionalDay(missingEligibleDay, 'unknown', today)).toBe(false);
  });
});

describe('getTodayCarryLine', () => {
  const { getTodayCarryLine } = require('../home-devotional-state');

  it('returns the carry line of the day read today', () => {
    const dev = devotional({
      days: [
        day({ dayNumber: 1, isRead: true, readAt: new Date(2026, 3, 24, 8, 0).toISOString(), carryLine: 'Yesterday line' }),
        day({ dayNumber: 2, isRead: true, readAt: new Date(2026, 3, 25, 8, 0).toISOString(), carryLine: 'The hunger was never wrong.' }),
      ],
    });
    expect(getTodayCarryLine([dev], 'dev-1', today)).toBe('The hunger was never wrong.');
  });

  it('returns null when nothing was read today (never a stale line)', () => {
    const dev = devotional({
      days: [
        day({ dayNumber: 1, isRead: true, readAt: new Date(2026, 3, 23, 8, 0).toISOString(), carryLine: 'Old line' }),
      ],
    });
    expect(getTodayCarryLine([dev], 'dev-1', today)).toBeNull();
  });

  it('returns null for missing devotional, unread days, or blank lines', () => {
    expect(getTodayCarryLine([], 'dev-1', today)).toBeNull();
    expect(getTodayCarryLine([devotional({ days: [day({ carryLine: 'Line' })] })], null, today)).toBeNull();
    const blank = devotional({
      days: [day({ isRead: true, readAt: today.toISOString(), carryLine: '   ' })],
    });
    expect(getTodayCarryLine([blank], 'dev-1', today)).toBeNull();
  });

  it('prefers the highest read day when two were read today', () => {
    const dev = devotional({
      days: [
        day({ dayNumber: 3, isRead: true, readAt: today.toISOString(), carryLine: 'Day three line' }),
        day({ dayNumber: 4, isRead: true, readAt: today.toISOString(), carryLine: 'Day four line' }),
      ],
    });
    expect(getTodayCarryLine([dev], 'dev-1', today)).toBe('Day four line');
  });
});

describe('getTodayDayContext', () => {
  // Raised by Greptile on PR #107. Finishing a reading calls advanceDay, so
  // `currentDay` becomes TOMORROW's day from that moment. Copy resolved off
  // currentDay would then carry tomorrow's companion nudge into today's
  // afternoon card, while the notification scheduled from the same state
  // carried today's. Both now resolve here.
  it('prefers the day read today over the advanced currentDay', () => {
    const d = devotional({
      currentDay: 2,
      days: [
        day({
          dayNumber: 1,
          title: 'Read this morning',
          isRead: true,
          readAt: today.toISOString(),
          companionNudge: "Today's nudge",
        }),
        day({ id: 'day-2', dayNumber: 2, title: 'Not read yet', companionNudge: "Tomorrow's nudge" }),
      ],
    });

    const context = getTodayDayContext(d, today);

    expect(context?.title).toBe('Read this morning');
    expect(context?.companionNudge).toBe("Today's nudge");
  });

  it('keeps only what stands on its own while today’s reading is unread', () => {
    const question = 'Where did you need patience today?';
    const d = devotional({
      currentDay: 1,
      days: [day({ dayNumber: 1, title: 'Waiting', checkInQuestion: question, eveningScriptureRef: 'Psalm 4:8' })],
    });

    // "How is “Waiting” landing for you?" asks about a reading nobody has read.
    expect(getTodayDayContext(d, today)).toEqual({ checkInQuestion: question, eveningScriptureRef: 'Psalm 4:8' });
  });

  it('never looks back on a reading that was not read, on any day', () => {
    const d = devotional({ currentDay: 1, days: [day({ dayNumber: 1, title: 'Waiting' })] });
    for (let dayIndex = 0; dayIndex < 60; dayIndex += 1) {
      const variation = { seed: 'install-a', dayIndex };
      const context = getTodayDayContext(d, today);
      for (const line of [getMiddayCheckInBody(context, null, variation), getEveningWindDownBody(context, variation)]) {
        expect(line).not.toMatch(/Waiting|John 1:1|undefined/);
      }
    }
  });

  it('is null once the last day was finished on an earlier date', () => {
    const d = devotional({
      currentDay: 7,
      days: [day({
        dayNumber: 7,
        isRead: true,
        readAt: new Date(2026, 3, 24, 9, 0, 0).toISOString(),
        checkInQuestion: 'An old question?',
      })],
    });
    expect(getTodayDayContext(d, today)).toBeNull();
  });

  it('is null without a devotional', () => {
    expect(getTodayDayContext(null, today)).toBeNull();
  });

  it('names the day finished today, so the check-ins are written again after a read', () => {
    const unread = devotional({ currentDay: 1, days: [day({ dayNumber: 1 })] });
    const read = devotional({ currentDay: 2, days: [day({ dayNumber: 1, isRead: true, readAt: today.toISOString() })] });
    expect(getTodayReadKey([unread], unread.id, today)).toBe('');
    expect(getTodayReadKey([read], read.id, today)).toBe('dev-1:1');
  });

  describe('the companion nudge before the reading (V-03)', () => {
    // Written for a banner some hours after the reading, so it waits for the read.
    const NUDGE = 'Before Thursday’s interview, remember whose name you carry.';
    const variation = { seed: 'install-a', dayIndex: dayIndexFor(today) };
    const unread = () => devotional({
      currentDay: 1,
      days: [day({ dayNumber: 1, title: 'Waiting', companionNudge: NUDGE })],
    });

    it('leaves out the nudge of a day not read yet', () => {
      const context = getTodayDayContext(unread(), today);
      expect(context?.companionNudge).toBeUndefined();
    });

    it('keeps the nudge off the midday card and banner until the read', () => {
      // check-in-write-result.test.ts covers the banner being rewritten after the read.
      const context = getTodayDayContext(unread(), today);
      expect(getMiddayCheckInBody(context, null, variation)).not.toContain('whose name you carry');
      expect(getMiddayCheckInCopy(context, null, variation).body).not.toContain('whose name you carry');
    });

    it('brings the nudge back once the day is read today', () => {
      const read = devotional({
        currentDay: 2,
        days: [
          day({ dayNumber: 1, title: 'Read this morning', isRead: true, readAt: today.toISOString(), companionNudge: NUDGE }),
          day({ id: 'day-2', dayNumber: 2, title: 'Not read yet' }),
        ],
      });
      const context = getTodayDayContext(read, today);
      expect(context?.companionNudge).toBe(NUDGE);
      expect(getMiddayCheckInBody(context, null, variation)).toBe(NUDGE);
    });

    it('leaves out the nudge of a day read on an earlier date', () => {
      const finished = devotional({
        currentDay: 7,
        days: [day({
          dayNumber: 7,
          title: 'Last day',
          isRead: true,
          readAt: new Date(2026, 3, 24, 9, 0, 0).toISOString(),
          companionNudge: NUDGE,
        })],
      });
      expect(getTodayDayContext(finished, today)?.companionNudge).toBeUndefined();
    });
  });
});

describe('getReadingWeek', () => {
  const { getReadingWeek } = jest.requireActual('../home-devotional-state');
  const now = new Date(2026, 11, 23, 0, 30);
  const series = (days: object[]) => ({ id: 's', days }) as never;

  it('ends with today and marks each local day with a finished reading, from any series', () => {
    const week = getReadingWeek([
      series([{ isRead: true, readAt: new Date(2026, 11, 22, 23, 59).toISOString() }]),
      series([
        { isRead: true, readAt: new Date(2026, 11, 17, 6).toISOString() },
        { isRead: true, readAt: new Date(2026, 11, 16, 6).toISOString() },
        { isRead: false, readAt: new Date(2026, 11, 23, 0, 10).toISOString() },
      ]),
    ], now);
    expect(week.map((day: { read: boolean }) => day.read)).toEqual([true, false, false, false, false, true, false]);
    expect(week[6].isToday).toBe(true);
    expect(week[6].date.getDate()).toBe(23);
  });
});
