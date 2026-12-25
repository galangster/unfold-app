/* eslint-disable import/first */
/**
 * The mornings after setup, for a reader without Premium: the days that landed
 * open one at a time, on the right date, also when one was skipped.
 */
jest.mock('../bug-logger', () => ({ logBugError: jest.fn(), logBugEvent: jest.fn() }));

jest.mock('../mmkv-storage', () => {
  const store = new Map<string, string>();
  return {
    mmkvStorage: {
      getItem: jest.fn((key: string) => store.get(key) ?? null),
      setItem: jest.fn((key: string, value: string) => store.set(key, value)),
      removeItem: jest.fn((key: string) => store.delete(key)),
    },
    getDeviceId: jest.fn(() => 'test-device-id'),
    getSharedEncryptionKey: jest.fn(() => 'test-key'),
    isRecoverySession: jest.fn(() => false),
  };
});

import { withOnboardingFirstReadingArc } from '../auto-trial-series';
import { getReadingDayLabel, isDevotionalDaySelectable, resolveInitialReadingDayNumber } from '../devotional-day-access';
import { landFirstDays } from '../first-days-landing';
import { getHomeDevotionalDayData, shouldAutoPrepareCurrentDevotionalDay } from '../home-devotional-state';
import { useUnfoldStore, type Devotional, type DevotionalDay } from '../store';
import { replaceSyncOutbox } from '../sync-outbox';

const READING_ID = 'onboarding-sample-test';
const SERIES_ID = 'series-1';
const at = (date: number, hour: number) => new Date(2026, 11, date, hour);
const FINISHED = at(24, 21);

const written = (dayNumber: number): DevotionalDay => ({
  dayNumber,
  title: `Day ${dayNumber}`,
  scriptureReference: 'Matthew 11:28',
  scriptureText: 'Come to me, all you who are weary.',
  bodyText: 'A long reading about rest. '.repeat(30),
  quotableLine: 'Rest is a gift.',
  isRead: false,
});
const reading = { ...written(1), isRead: true, readAt: FINISHED.toISOString() };

const state = () => useUnfoldStore.getState();
const series = (): Devotional => state().devotionals.find((row) => row.id === SERIES_ID)!;
/** The app is opened again: the store as it comes back from disk. */
const reopen = () => useUnfoldStore.setState({ devotionals: JSON.parse(JSON.stringify(state().devotionals)) });
const arrive = (dayNumber: number) => state().addGeneratedDay(SERIES_ID, written(dayNumber));
const read = (dayNumber: number, when: Date) => {
  state().markDayAsRead(SERIES_ID, dayNumber, when.toISOString());
  state().advanceDay(SERIES_ID);
};
const opens = (dayNumber: number, now: Date) => isDevotionalDaySelectable(series(), dayNumber, now);

function land(when: Date) {
  jest.setSystemTime(when);
  landFirstDays({
    devotionalId: SERIES_ID,
    devotionalDay: reading,
    seriesTitle: 'Rest',
    totalDays: 3,
    seriesStartDate: at(24, 12).toISOString(),
    arc: {
      totalDaysPlanned: 3, overarchingTheme: 'Rest', narrativeShape: 'arc', dayHints: [], isOpenEnded: false,
      createdAt: FINISHED.toISOString(), seriesKind: 'first_days',
    },
  }, READING_ID);
  reopen();
}

beforeEach(() => {
  jest.useFakeTimers();
  replaceSyncOutbox([]);
  useUnfoldStore.setState({
    devotionals: [{
      id: READING_ID, title: reading.title, totalDays: 1, currentDay: 1, generationMode: 'progressive', days: [reading],
      createdAt: FINISHED.toISOString(),
      userContext: { name: 'Sam', aboutMe: '', currentSituation: '', emotionalState: '' },
      seriesArc: withOnboardingFirstReadingArc(undefined, FINISHED.toISOString()),
    }],
    currentDevotionalId: READING_ID,
    journalEntries: [],
  });
});

afterEach(() => { jest.useRealTimers(); });

it('opens day two the next morning and day three the one after', () => {
  land(at(24, 22));
  expect(shouldAutoPrepareCurrentDevotionalDay(series(), 'denied', at(24, 22))).toBe(false);
  expect(shouldAutoPrepareCurrentDevotionalDay(series(), 'denied', at(25, 8))).toBe(true);
  arrive(2);
  expect(opens(2, at(24, 23))).toBe(false);

  reopen();
  expect(opens(2, at(25, 8))).toBe(true);
  expect(opens(3, at(25, 8))).toBe(false);
  expect(getHomeDevotionalDayData(series(), at(25, 8))?.dayNumber).toBe(2);
  expect(resolveInitialReadingDayNumber(series(), null, at(25, 8))).toBe(2);
  read(2, at(25, 8));
  arrive(3);
  expect(opens(3, at(25, 20))).toBe(false);

  reopen();
  expect(opens(3, at(26, 8))).toBe(true);
  expect(getHomeDevotionalDayData(series(), at(26, 8))?.dayNumber).toBe(3);
  expect(getReadingDayLabel(series(), series().days[2], at(26, 8))).toBe('Today');
});

it('keeps day two open when it was skipped, and gives day three the morning after it is read', () => {
  land(at(24, 22));
  arrive(2);
  arrive(3);
  reopen();
  expect(getHomeDevotionalDayData(series(), at(26, 8))?.dayNumber).toBe(2);
  expect(opens(2, at(26, 8))).toBe(true);
  expect(opens(3, at(26, 8))).toBe(false);

  read(2, at(26, 8));
  expect(opens(3, at(26, 20))).toBe(false);
  expect(opens(3, at(27, 8))).toBe(true);
});

it('opens day two at once when the days land the next morning', () => {
  land(at(25, 7));
  arrive(2);
  expect(series().days[0].readAt).toBe(FINISHED.toISOString());
  expect(opens(2, at(25, 7))).toBe(true);
});
