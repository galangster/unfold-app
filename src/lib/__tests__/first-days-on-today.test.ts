/**
 * The three free days on Today and in the reminders, for a reader without
 * Premium: open like any series, and finished with a word about what comes next.
 */
import { computeDevotionalState, type ComputeInput } from '@/components/home/compute-devotional-state';
import { PAUSED_SERIES_BODIES } from '@/constants/reading-reminder-messages';
import { withOnboardingFirstReadingArc } from '../auto-trial-series';
import { getDailyReminderContent, getDailyReminderOwner } from '../daily-reminder-content';
import { shouldAutoPrepareCurrentDevotionalDay } from '../home-devotional-state';
import { policyForSeriesDays } from '../premium-access-policy';
import type { Devotional, DevotionalDay, SeriesArc } from '../store';

const YESTERDAY = new Date(2026, 11, 24, 18);
const NOW = new Date(2026, 11, 25, 8);
const noop = () => {};

const TITLES = ['The long way home', 'What the night is for', 'Morning, slowly'];
const day = (dayNumber: number, readAt?: Date): DevotionalDay => ({
  dayNumber,
  title: TITLES[dayNumber - 1],
  scriptureReference: 'Psalm 4:8',
  scriptureText: '',
  bodyText: 'Body',
  quotableLine: '',
  isRead: readAt !== undefined,
  ...(readAt ? { readAt: readAt.toISOString() } : {}),
});

const arc: SeriesArc = {
  totalDaysPlanned: 3,
  overarchingTheme: 'Rest',
  narrativeShape: '',
  dayHints: TITLES.map((dayTitle, index) => ({
    dayNumber: index + 1, dayTitle, themeHint: '', scriptureRegion: 'psalms', narrativeRole: 'deepening',
  })) as SeriesArc['dayHints'],
  isOpenEnded: false,
  createdAt: YESTERDAY.toISOString(),
  seriesKind: 'first_days',
};

const series = (days: DevotionalDay[], over: Partial<Devotional> = {}): Devotional => ({
  id: 'series-1',
  title: 'Rest for the long road',
  totalDays: 3,
  currentDay: Math.min(3, days.filter((row) => row.isRead).length + 1),
  days,
  createdAt: YESTERDAY.toISOString(),
  seriesStartDate: YESTERDAY.toISOString(),
  generationMode: 'progressive',
  userContext: { name: 'Sam', aboutMe: '', currentSituation: '', emotionalState: '' },
  seriesArc: arc,
  ...over,
});

const today = (currentDevotional: Devotional, over: Partial<ComputeInput> = {}) => computeDevotionalState({
  currentDevotional,
  currentDayData: null,
  hasReadToday: false,
  dayLabel: 'Today',
  isJourneyComplete: false,
  isPreparing: false,
  premiumPolicy: 'denied',
  daysCompleted: 1,
  totalDays: 3,
  progress: 33,
  tomorrowTeaser: null,
  onContinue: noop,
  onCreateNew: noop,
  onOpenBible: noop,
  onRenewPremium: noop,
  onReveal: noop,
  readerName: 'Sam',
  ...over,
});

describe('the days of the three free days', () => {
  it('are open without Premium, and no other series is', () => {
    for (const policy of ['denied', 'unknown', 'granted'] as const) {
      expect(policyForSeriesDays(policy, series([]))).toBe('granted');
      expect(policyForSeriesDays(policy, series([], { seriesArc: { ...arc, seriesKind: 'auto_trial' } }))).toBe(policy);
      expect(policyForSeriesDays(policy, null)).toBe(policy);
    }
  });

  it('are asked for in the morning when one has not come', () => {
    expect(shouldAutoPrepareCurrentDevotionalDay(series([day(1, YESTERDAY)]), 'denied', NOW)).toBe(true);
    expect(today(series([day(1, YESTERDAY)]), { isPreparing: true })).toMatchObject({ type: 'preparing', dayNumber: 2 });
  });
});

describe('the evening', () => {
  it('names the next day before it is on the phone', () => {
    const read = day(1, NOW);
    expect(today(series([read]), { currentDayData: read, hasReadToday: true })).toMatchObject({
      type: 'complete-today',
      nextMorning: { line: 'Day two opens in the morning.', title: 'What the night is for' },
    });
  });

  it('goes by the title the day came with once it is here', () => {
    const next = { ...day(3), title: 'Morning, at last' };
    expect(today(series([day(1, YESTERDAY), day(2, NOW), next]), { currentDayData: next, hasReadToday: true })).toMatchObject({
      type: 'tomorrow-locked',
      nextMorning: { line: 'Day three opens in the morning.', title: 'Morning, at last' },
    });
  });

  it('leaves every other series as it was', () => {
    const read = day(1, NOW);
    const other = series([read], { seriesArc: { ...arc, seriesKind: 'auto_trial' } });
    expect(today(other, { currentDayData: read, hasReadToday: true })).not.toHaveProperty('nextMorning');
  });
});

describe('the reading from setup, while its next days are written', () => {
  const reading = (readAt: Date) => series([day(1, readAt)], {
    id: 'onboarding-sample-1', totalDays: 1, currentDay: 1,
    seriesArc: withOnboardingFirstReadingArc(undefined, YESTERDAY.toISOString()),
  });
  const waiting = (readAt: Date, over: Partial<ComputeInput>) => {
    const row = reading(readAt);
    return today(row, { currentDayData: row.days[0], isJourneyComplete: true, totalDays: 1, ...over });
  };

  it('is day one of three that evening', () => {
    expect(waiting(NOW, { hasReadToday: true, areFirstDaysComing: true })).toMatchObject({
      type: 'complete-today',
      totalDays: 3,
      daysCompleted: 1,
      nextMorning: { line: 'Day two opens in the morning.', title: null },
    });
  });

  it('says day two is being written the next morning', () => {
    expect(waiting(YESTERDAY, { areFirstDaysComing: true })).toMatchObject({ type: 'preparing', dayNumber: 2, activity: 'active' });
  });

  it('is complete when no days were promised', () => {
    const state = waiting(NOW, { hasReadToday: true });
    expect(state.type).toBe('journey-complete');
    expect(state).not.toHaveProperty('firstDaysTitle');
  });
});

describe('after the last day', () => {
  const finished = series([day(1, YESTERDAY), day(2, YESTERDAY), day(3, NOW)]);

  it('says so by name to a reader without Premium only', () => {
    const over = { currentDayData: finished.days[2], hasReadToday: true, isJourneyComplete: true, daysCompleted: 3 };
    expect(today(finished, over)).toMatchObject({ type: 'journey-complete', firstDaysTitle: 'You finished it, Sam.' });
    expect(today(finished, { ...over, readerName: ' ' }))
      .toMatchObject({ firstDaysTitle: 'You finished it.' });
    expect(today(finished, { ...over, premiumPolicy: 'granted' })).not.toHaveProperty('firstDaysTitle');
  });
});

describe('the morning reminder', () => {
  const input = { premiumPolicy: 'denied' as const, now: NOW, seed: 'install' };

  it('names the next day, and leaves its morning to the server', () => {
    const waiting = series([day(1, YESTERDAY)]);
    const content = getDailyReminderContent({ ...input, currentDevotional: waiting });
    expect(content.title).toContain('Rest for the long road');
    expect(PAUSED_SERIES_BODIES).not.toContain(content.body);
    expect(getDailyReminderOwner({ currentDevotional: waiting, premiumPolicy: 'denied', pushRegistered: true })).toBe('server');
  });

  it('opens a passage once the days are over, with no Premium to renew', () => {
    const finished = series([day(1, YESTERDAY), day(2, YESTERDAY), day(3, YESTERDAY)]);
    const content = getDailyReminderContent({ ...input, currentDevotional: finished });
    expect(content.passage).toBeDefined();
    expect(content.body).not.toMatch(/premium/i);
  });
});
