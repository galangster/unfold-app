import type { Devotional, DevotionalDay } from '../store';
import { resolveWayBack, wayBackTo } from '../way-back';

const now = new Date(2026, 4, 14, 9);

function day(dayNumber: number, overrides: Partial<DevotionalDay> = {}): DevotionalDay {
  return {
    dayNumber,
    title: `Title ${dayNumber}`,
    scriptureReference: 'Psalm 23:1',
    scriptureText: '',
    bodyText: '',
    quotableLine: '',
    isRead: false,
    ...overrides,
  };
}

const read = (dayNumber: number, at: Date) => day(dayNumber, { isRead: true, readAt: at.toISOString() });

function series(overrides: Partial<Devotional> = {}): Devotional {
  return {
    id: 'dev-1',
    title: 'Psalm Walk',
    totalDays: 7,
    currentDay: 3,
    days: [read(1, new Date(2026, 4, 12, 8)), read(2, new Date(2026, 4, 13, 8)), day(3)],
    seriesStartDate: new Date(2026, 4, 12, 7).toISOString(),
    createdAt: new Date(2026, 4, 12, 7).toISOString(),
    userContext: { name: 'Sam', aboutMe: '', currentSituation: '', emotionalState: '' },
    generationMode: 'progressive',
    ...overrides,
  };
}

const wayBack = (devotional: Devotional | null, at = now, premiumPolicy: 'granted' | 'denied' | 'unknown' = 'granted') => resolveWayBack({
  devotionals: devotional ? [devotional] : [],
  currentDevotionalId: devotional?.id ?? null,
  premiumPolicy,
  now: at,
});

describe('resolveWayBack', () => {
  it('names today’s reading and lifts its curtain the first time', () => {
    expect(wayBack(series())).toMatchObject({
      kind: 'ready',
      note: 'Today’s reading',
      title: 'Title 3',
      href: {
        pathname: '/reveal',
        params: { devotionalId: 'dev-1', dayNumber: '3', dayTitle: 'Title 3', seriesTitle: 'Psalm Walk', totalDays: '7' },
      },
    });
  });

  it('opens the reading itself on day 1 and once the day was revealed', () => {
    const reading = (dayNumber: string) => ({ pathname: '/(tabs)/(today)/reading', params: { devotionalId: 'dev-1', dayNumber } });
    expect(wayBack(series({ days: [read(1, new Date(2026, 4, 12)), read(2, new Date(2026, 4, 13)), day(3, { isRevealed: true })] }))?.href).toEqual(reading('3'));
    expect(wayBack(series({ currentDay: 1, days: [day(1)] }))?.href).toEqual(reading('1'));
  });

  it('says a missed reading is still here, without counting the days', () => {
    expect(wayBack(series(), new Date(2026, 4, 20, 9))?.note).toBe('Day 3 is still here');
  });

  it('goes away once the reader has read today, in any series', () => {
    expect(wayBack(series({ days: [read(1, new Date(2026, 4, 12)), read(2, now), day(3)] }))).toBeNull();
    const other = series({ id: 'dev-2', days: [read(1, now)] });
    expect(resolveWayBack({ devotionals: [series(), other], currentDevotionalId: 'dev-1', premiumPolicy: 'granted', now })).toBeNull();
  });

  it('leads to Today when the next day is not on the phone yet', () => {
    const ahead = series({ days: [read(1, new Date(2026, 4, 12)), read(2, new Date(2026, 4, 13))] });
    expect(wayBack(ahead)).toMatchObject({ kind: 'ahead', note: 'Day 3 is next', title: 'Psalm Walk', href: '/(tabs)/(today)' });
    expect(wayBack(series({ currentDay: 1, days: [] }))?.note).toBe('Your series starts here');
  });

  const all = (last: Partial<DevotionalDay> = {}) => [1, 2, 3, 4, 5, 6, 7].map((n) => ({ ...read(n, new Date(2026, 4, 6 + n)), ...(n === 7 ? last : {}) }));

  it('names the next series after the last day, and only the pick Today shows', () => {
    const nextPick = { theme: 'rest', themeName: 'Rest', type: 'personal', suggestedLength: 7 as const, line: 'Because you are tired.' };
    const autoTrial = { totalDaysPlanned: 7, seriesKind: 'auto_trial' } as unknown as Devotional['seriesArc'];
    expect(wayBack(series({ currentDay: 7, days: all({ nextPick }), seriesArc: autoTrial }))).toMatchObject({ kind: 'next-series', title: 'Rest', href: '/(tabs)/(today)' });
    const choose = { kind: 'next-series', title: 'Choose what comes next' };
    expect(wayBack(series({ currentDay: 7, days: all({ nextPick }) }))).toMatchObject(choose);
    // Sync can leave the pointer behind the reads.
    expect(wayBack(series({ currentDay: 5, days: all() }))).toMatchObject(choose);
  });

  it('claims no finished series while a read is missing on this phone', () => {
    const gap = all().filter((candidate) => candidate.dayNumber !== 5);
    expect(wayBack(series({ currentDay: 7, days: gap }))).toBeNull();
    expect(wayBack(series({ currentDay: 8, days: gap }))).toBeNull();
  });

  it('shows nothing without a series, or when a lapsed reader has no reading left', () => {
    expect(wayBack(null)).toBeNull();
    expect(wayBack(series({ days: [read(2, new Date(2026, 4, 13))] }), now, 'denied')).toBeNull();
    expect(wayBack(series({ currentDay: 7, days: all() }), now, 'denied')).toBeNull();
    // A reading already on the phone stays theirs to read.
    expect(wayBack(series(), now, 'denied')?.kind).toBe('ready');
  });
});

it('never pauses the three free days, but goes quiet once they are over without Premium', () => {
  const seriesArc = { totalDaysPlanned: 3, overarchingTheme: '', narrativeShape: '', dayHints: [], isOpenEnded: false, createdAt: '', seriesKind: 'first_days' as const };
  const yesterday = new Date(2026, 4, 13, 8);
  const waiting = series({ totalDays: 3, currentDay: 2, days: [read(1, yesterday)], seriesArc });
  expect(wayBack(waiting, now, 'denied')).toMatchObject({ kind: 'ahead', note: 'Day 2 is next' });
  const finished = series({ totalDays: 3, currentDay: 3, days: [read(1, yesterday), read(2, yesterday), read(3, yesterday)], seriesArc });
  expect(wayBack(finished, now, 'denied')).toBeNull();
});

describe('the way back to the reading a reader left for Saved', () => {
  const from = { tab: '(today)' as const, devotionalId: 'dev-1', dayNumber: 2 };

  it('names the day that was open, though it is read, in the tab it is open in', () => {
    expect(wayBackTo(from, [series()])).toMatchObject({
      note: 'Back to your reading', title: 'Title 2', action: 'Opens day 2',
      href: { pathname: '/(tabs)/(today)/reading', params: { devotionalId: 'dev-1', dayNumber: '2' } },
    });
    expect(wayBackTo({ ...from, tab: '(study)' }, [series()])?.href).toMatchObject({ pathname: '/(tabs)/(study)/reading' });
  });

  it('leads nowhere once the day is gone', () => {
    expect(wayBackTo({ ...from, dayNumber: 9 }, [series()])).toBeNull();
    expect(wayBackTo(from, [])).toBeNull();
  });
});
