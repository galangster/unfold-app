import { ONBOARDING_FIRST_READING_ORIGIN } from '@/lib/auto-trial-series';
import { PASSAGE_REMINDERS } from '@/constants/passage-reminders';
import {
  buildDailyReminderFingerprint,
  getDailyReminderContent,
  hasNothingLeftToAnnounce,
} from '../daily-reminder-content';
import type { Devotional, DevotionalDay } from '../store';
import {
  FIRST_DAY_TITLES,
  NEXT_DAY_BODIES,
  OVERDUE_TITLES,
  PAST_END_BODIES,
  PAUSED_NO_SERIES_BODIES,
  PAUSED_SERIES_BODIES,
} from '@/constants/reading-reminder-messages';

const now = new Date(2026, 4, 14, 9, 0, 0);
const seed = 'test-install';

function day(overrides: Partial<DevotionalDay> = {}): DevotionalDay {
  return {
    id: 'day-6',
    devotionalId: 'dev-1',
    dayNumber: 6,
    title: 'Learning to Return',
    scriptureReference: 'Luke 15:20',
    scriptureText: 'And he arose and came to his father.',
    bodyText: 'Body',
    quotableLine: 'Grace meets you before you finish explaining yourself.',
    isRead: false,
    generatedAt: now.toISOString(),
    ...overrides,
  };
}

function devotional(overrides: Partial<Devotional> = {}): Devotional {
  return {
    id: 'dev-1',
    title: 'When God Calls You Home',
    totalDays: 7,
    currentDay: 7,
    days: [],
    createdAt: '2026-05-08T00:00:00.000Z',
    updatedAt: '2026-05-14T00:00:00.000Z',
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

describe('daily reminder content', () => {
  it('keeps an overnight-prepared reading specific when no calendar anchor exists', () => {
    const currentDay = day({ generatedAt: new Date(2026, 4, 13, 23).toISOString() });
    const content = getDailyReminderContent({ currentDevotional: devotional({ currentDay: 6, days: [currentDay] }), premiumPolicy: 'granted', now, seed });
    expect(content.title).toBe(currentDay.title);
    expect(content.body).toBe(currentDay.quotableLine);
  });

  it('uses the series calendar for a reading generated ahead of its reading date', () => {
    const currentDay = day({ generatedAt: new Date(2026, 4, 12, 23).toISOString() });
    const series = devotional({ currentDay: 6, days: [currentDay], seriesStartDate: new Date(2026, 4, 9, 12).toISOString() });
    expect(getDailyReminderContent({ currentDevotional: series, premiumPolicy: 'granted', now, seed }).title).toBe(currentDay.title);
    const overdue = getDailyReminderContent({ currentDevotional: series, premiumPolicy: 'granted', now: new Date(2026, 4, 16, 9), seed });
    expect(OVERDUE_TITLES).toContain(overdue.title);
    expect(overdue.body).toMatch(/day 6\b/i);
    expect(overdue.body).toContain('When God Calls You Home');
  });

  it('calls a reader back with the passage first, then the reading’s line, and plain lines between', () => {
    const series = devotional({ currentDay: 6, days: [day()], seriesStartDate: new Date(2026, 4, 9, 12).toISOString() });
    const missed = (days: number) => getDailyReminderContent({ currentDevotional: series, premiumPolicy: 'granted', now: new Date(2026, 4, 14 + days, 9), seed });
    expect(missed(0).body).toBe(day().quotableLine);
    expect(missed(1)).toEqual({ title: day().title, body: 'And he arose and came to his father. (Luke 15:20)' });
    expect(missed(3)).toEqual({ title: day().title, body: day().quotableLine });
    expect(missed(7)).toEqual(missed(1));
    for (const plain of [2, 4, 5, 6]) expect(OVERDUE_TITLES).toContain(missed(plain).title);
  });

  it('says a plain line where the reading has no passage or no line of its own', () => {
    const series = devotional({
      currentDay: 6,
      days: [day({ scriptureText: '', quotableLine: '' })],
      seriesStartDate: new Date(2026, 4, 9, 12).toISOString(),
    });
    for (const at of [new Date(2026, 4, 15, 9), new Date(2026, 4, 17, 9)]) {
      const content = getDailyReminderContent({ currentDevotional: series, premiumPolicy: 'granted', now: at, seed });
      expect(OVERDUE_TITLES).toContain(content.title);
    }
  });

  it('greets a reader who came back with today’s reading, not as someone still behind', () => {
    // Day 6 was due on May 6. The reader missed some days, then read Day 5 yesterday.
    const series = devotional({
      currentDay: 6,
      days: [day({ id: 'day-5', dayNumber: 5, isRead: true, readAt: new Date(2026, 4, 13, 20).toISOString() }), day()],
      seriesStartDate: new Date(2026, 4, 1, 12).toISOString(),
    });
    expect(getDailyReminderContent({ currentDevotional: series, premiumPolicy: 'granted', now, seed })).toEqual({ title: day().title, body: day().quotableLine });
  });

  it('refreshes notification copy when a calendar anchor arrives from sync', () => {
    const series = devotional({ currentDay: 6, days: [day()] });
    const first = buildDailyReminderFingerprint({ currentDevotional: series, premiumPolicy: 'granted', reminderTime: '08:00' });
    const synced = buildDailyReminderFingerprint({ currentDevotional: { ...series, seriesStartDate: now.toISOString() }, premiumPolicy: 'granted', reminderTime: '08:00' });
    expect(synced).not.toBe(first);
    expect(JSON.parse(first)[0]).toBe('reading-calendar-v2');
  });

  it('refreshes notification copy when a read from another device puts the reader back on time', () => {
    const seriesStartDate = new Date(2026, 4, 1, 12).toISOString();
    const dayFive = (readAt: Date) => day({ id: 'day-5', dayNumber: 5, isRead: true, readAt: readAt.toISOString() });
    const fingerprint = (readAt: Date) => buildDailyReminderFingerprint({
      currentDevotional: devotional({ currentDay: 6, days: [dayFive(readAt), day()], seriesStartDate }),
      premiumPolicy: 'granted',
      reminderTime: '08:00',
    });
    expect(fingerprint(new Date(2026, 4, 13, 20))).not.toBe(fingerprint(new Date(2026, 4, 6, 20)));
  });

  it('uses a non-generative Bible/Premium message for churned users whose next day is missing', () => {
    const content = getDailyReminderContent({
      currentDevotional: devotional({ currentDay: 7, days: [day({ dayNumber: 6, isRead: true })] }),
      premiumPolicy: 'denied',
      now,
      seed,
    });

    expect(`${content.title} ${content.body}`).toMatch(/Bible/i);
    expect(`${content.title} ${content.body}`).toMatch(/Premium/i);
    expect(`${content.title} ${content.body}`).not.toMatch(/generat|prepar|created|next day/i);
    expect(PAUSED_SERIES_BODIES).toContain(content.body);
  });

  it('names no series in the paused reminder for a churned reader without one', () => {
    const content = getDailyReminderContent({ currentDevotional: null, premiumPolicy: 'denied', now, seed });

    expect(PAUSED_NO_SERIES_BODIES).toContain(content.body);
    expect(content.body).not.toMatch(/series|devotional/i);
  });

  it('gives an unread Day 1 its own lines, overdue on the device or not there yet', () => {
    const overdue = devotional({ currentDay: 1, days: [day({ id: 'day-1', dayNumber: 1 })], seriesStartDate: new Date(2026, 4, 12, 12).toISOString() });
    const pending = devotional({ currentDay: 1, days: [] });
    for (const currentDevotional of [overdue, pending]) {
      const content = getDailyReminderContent({ currentDevotional, premiumPolicy: 'granted', now, seed });
      expect(FIRST_DAY_TITLES).toContain(content.title);
      expect(content.body).toContain('When God Calls You Home');
      expect(`${content.title} ${content.body}`).not.toMatch(/left off|stopped|again|back|return/i);
    }
  });

  it('keeps generated unread content reminders specific even if premium is denied', () => {
    const content = getDailyReminderContent({
      currentDevotional: devotional({ currentDay: 6, days: [day({ dayNumber: 6 })] }),
      premiumPolicy: 'denied',
      now,
      seed,
    });

    expect(content.title).toBe('Learning to Return');
    expect(content.body).toBe('Grace meets you before you finish explaining yourself.');
  });

  it('changes the fingerprint when premium policy resolves so frozen OS notification copy is refreshed', () => {
    const currentDevotional = devotional({ currentDay: 7, days: [day({ dayNumber: 6, isRead: true })] });

    const unknownFingerprint = buildDailyReminderFingerprint({
      reminderTime: '08:00',
      currentDevotional,
      premiumPolicy: 'unknown',
    });
    const deniedFingerprint = buildDailyReminderFingerprint({
      reminderTime: '08:00',
      currentDevotional,
      premiumPolicy: 'denied',
    });

    expect(deniedFingerprint).not.toBe(unknownFingerprint);
  });

  it('changes the fingerprint when durable reminder intent is toggled off', () => {
    const currentDevotional = devotional({ currentDay: 6, days: [day({ dayNumber: 6 })] });

    const enabledFingerprint = buildDailyReminderFingerprint({
      reminderTime: '8:00 AM',
      dailyReminderEnabled: true,
      currentDevotional,
      premiumPolicy: 'granted',
    });
    const disabledFingerprint = buildDailyReminderFingerprint({
      reminderTime: '8:00 AM',
      dailyReminderEnabled: false,
      currentDevotional,
      premiumPolicy: 'granted',
    });

    expect(disabledFingerprint).not.toBe(enabledFingerprint);
  });

  it('names the next day instead of "being prepared" when tomorrow has not been pulled yet', () => {
    // Bedtime state: Day 6 read today, currentDay advanced to 7, Day 7 is
    // generated overnight and only lands when the app opens. The 8am
    // reminder used to say the reading was still being prepared.
    const content = getDailyReminderContent({
      currentDevotional: devotional({ currentDay: 7, days: [day({ dayNumber: 6, isRead: true })] }),
      premiumPolicy: 'granted',
      now,
      seed,
    });

    expect(content.title).toMatch(/\bday 7\b/i);
    expect(content.title).toContain('When God Calls You Home');
    expect(NEXT_DAY_BODIES).toContain(content.body);
    expect(`${content.title} ${content.body}`).not.toMatch(/prepar|check back/i);
  });

  describe('after the last day', () => {
    const readDays = (count: number) => Array.from({ length: count }, (_, index) => (
      day({ id: `day-${index + 1}`, dayNumber: index + 1, isRead: true, readAt: new Date(2026, 4, 7 + index, 20).toISOString() })
    ));
    const finished = (overrides: Partial<DevotionalDay> = {}, kind: 'auto_trial' | null = 'auto_trial') => devotional({
      currentDay: 7,
      days: [...readDays(6), { ...readDays(7)[6], ...overrides }],
      seriesStartDate: new Date(2026, 4, 7, 12).toISOString(),
      seriesArc: { totalDaysPlanned: 7, seriesKind: kind } as unknown as Devotional['seriesArc'],
    });
    const nextPick = { theme: 'rest', themeName: 'Rest for the Weary', type: 'personal', suggestedLength: 7 as const, line: 'Because you are tired.' };
    const morning = (series: Devotional, days: number, premiumPolicy: 'granted' | 'denied' = 'granted') => (
      getDailyReminderContent({ currentDevotional: series, premiumPolicy, now: new Date(2026, 4, 13 + days, 9), seed })
    );

    it('never announces the reading the reader already finished', () => {
      for (let days = 1; days <= 14; days += 1) {
        const content = morning(finished(), days);
        expect(content.title).toBe('When God Calls You Home');
        expect(PAST_END_BODIES).toContain(content.body);
      }
    });

    it('names the series picked next on the first morning, then every second one', () => {
      const series = finished({ nextPick });
      for (const days of [1, 3, 5]) {
        const { title, body } = morning(series, days);
        expect(title).toContain('Rest for the Weary');
        // The pick's own reason speaks of the reader's life, so it stays off the lock screen.
        expect(body).not.toContain(nextPick.line);
      }
      for (const days of [2, 4, 6]) expect(PAST_END_BODIES).toContain(morning(series, days).body);
    });

    it('offers a churned reader the Bible and Premium, not a next series', () => {
      const content = morning(finished({ nextPick }), 1, 'denied');
      expect(PAUSED_NO_SERIES_BODIES).toContain(content.body);
    });

    it('names a passage, never a renewal, for a reader who has only had the first reading', () => {
      const first = { ...finished(), seriesArc: { origin: ONBOARDING_FIRST_READING_ORIGIN } } as unknown as Devotional;
      const mornings = Array.from({ length: 14 }, (_, days) => morning(first, days + 1, 'denied'));
      for (const content of mornings) {
        expect(PASSAGE_REMINDERS).toContainEqual({ title: content.title, body: content.body, ...content.passage });
      }
      expect(new Set(mornings.map((content) => content.title)).size).toBeGreaterThan(7);
      expect(morning(first, 1, 'granted').passage).toBeUndefined();
      expect(morning(finished(), 1, 'denied').passage).toBeUndefined();
      // A sync can drop the arc; the sample id still marks the first reading.
      const synced = { ...finished(), id: 'onboarding-sample-1' } as unknown as Devotional;
      expect(morning(synced, 1, 'denied').passage).toBeDefined();
    });

    it('rewrites the queued reminders when the pick arrives', () => {
      const fingerprint = (series: Devotional) => buildDailyReminderFingerprint({ currentDevotional: series, premiumPolicy: 'granted', reminderTime: '08:00' });
      expect(fingerprint(finished({ nextPick }))).not.toBe(fingerprint(finished()));
    });

    it('names no pick where Today would show another one', () => {
      for (let days = 1; days <= 6; days += 1) {
        expect(PAST_END_BODIES).toContain(morning(finished({ nextPick }, null), days).body);
      }
    });

    it('hears about a pick that arrives after sync moved the pointer past the end', () => {
      const past = (series: Devotional) => ({ ...series, currentDay: 8 });
      const fingerprint = (series: Devotional) => buildDailyReminderFingerprint({ currentDevotional: past(series), premiumPolicy: 'granted', reminderTime: '08:00' });
      expect(fingerprint(finished({ nextPick }))).not.toBe(fingerprint(finished()));
      expect(morning(past(finished({ nextPick })), 1).title).toContain('Rest for the Weary');
    });

    it('is not over while the last day is unread, and is once every day is read, wherever the pointer sits', () => {
      expect(hasNothingLeftToAnnounce(finished({ isRead: false, readAt: undefined }))).toBe(false);
      expect(hasNothingLeftToAnnounce(finished())).toBe(true);
      expect(hasNothingLeftToAnnounce({ ...finished(), currentDay: 5 })).toBe(true);
      expect(hasNothingLeftToAnnounce(devotional({ currentDay: 6, days: [day({ isRead: true })] }))).toBe(false);
    });

    it('stays quiet about the pick while an earlier day is unread', () => {
      const series = finished({ nextPick });
      const gap = { ...series, days: series.days.filter((candidate) => candidate.dayNumber !== 5) };
      expect(PAST_END_BODIES).toContain(morning(gap, 1).body);
      // Sync fills the gap with a read older than the latest one.
      const fingerprint = (value: Devotional) => buildDailyReminderFingerprint({ currentDevotional: value, premiumPolicy: 'granted', reminderTime: '08:00' });
      expect(fingerprint(series)).not.toBe(fingerprint(gap));
    });
  });

  it('falls back to the series title when the pointer sits past the series end', () => {
    const content = getDailyReminderContent({
      currentDevotional: devotional({ currentDay: 8, totalDays: 7, days: [day({ dayNumber: 7, isRead: true })] }),
      premiumPolicy: 'unknown',
      now,
      seed,
    });

    expect(content.title).toBe('When God Calls You Home');
    expect(`${content.title} ${content.body}`).not.toMatch(/prepar/i);
    // Past the end there is no next reading to promise.
    expect(PAST_END_BODIES).toContain(content.body);
  });

  it('keeps a paused reminder past the series end from saying the series goes on', () => {
    const pastEnd = devotional({ currentDay: 8, totalDays: 7, days: [day({ dayNumber: 7, isRead: true })] });
    for (let offset = 0; offset < 60; offset += 1) {
      const content = getDailyReminderContent({ currentDevotional: pastEnd, premiumPolicy: 'denied', now: new Date(2026, 4, 14 + offset, 9), seed });
      expect(`${content.title} ${content.body}`).toMatch(/Bible/i);
      expect(PAUSED_NO_SERIES_BODIES).toContain(content.body);
      expect(content.body).not.toMatch(/series|devotional/i);
    }
  });
});
