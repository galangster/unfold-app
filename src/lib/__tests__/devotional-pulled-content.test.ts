import {
  applyPulledDevotionalContent,
  applyPulledDevotionalContentToDevotionals,
  applyPulledDevotionalMetadataToDevotionals,
  findPulledActiveReading,
} from '@/lib/devotional-pulled-content';
import { isStrictActiveSeriesWinner } from '@/lib/devotional-active-selection';
import type { PulledDevotionalContent } from '@/lib/devotional-sync-pull';
import type { Devotional, DevotionalDay } from '@/lib/store';
import { replaceSyncOutbox } from '@/lib/sync-outbox';
import { rememberDeletedSeries, resetDeletedSeriesForTesting } from '@/lib/deleted-series';

jest.mock('@/lib/full-sync-pull', () => ({ triggerUserDataPullAfterInFlight: jest.fn(async () => undefined) }));

const dayTwo: DevotionalDay = {
  id: 'day-devotional-1-2',
  devotionalId: 'devotional-1',
  dayNumber: 2,
  title: 'The Fire That Speaks Your Name',
  scriptureReference: 'Exodus 3:13-15',
  scriptureText: 'God said to Moses, I AM WHO I AM.',
  bodyText: 'A devotional body from the server.',
  quotableLine: 'God meets you by name in the fire.',
  isRead: false,
  updatedAt: '2026-04-25T11:58:00.000Z',
};

const baseDevotional: Devotional = {
  id: 'devotional-1',
  title: 'The Names That Hold You',
  totalDays: 14,
  currentDay: 1,
  days: [],
  createdAt: '2026-04-24T00:00:00.000Z',
  seriesStartDate: '2026-04-24T00:00:00.000Z',
  updatedAt: '2026-04-25T00:00:00.000Z',
  userContext: {
    name: 'Nick',
    aboutMe: '',
    currentSituation: '',
    emotionalState: '',
  },
  generationMode: 'progressive',
};

function pulledContent(overrides: Partial<PulledDevotionalContent> = {}): PulledDevotionalContent {
  return {
    timestamp: '2026-04-25T12:00:00.000Z',
    days: [dayTwo],
    devotional: {
      id: 'devotional-1',
      title: 'The Names That Hold You',
      totalDays: 14,
      currentDay: 2,
      updatedAt: '2026-04-25T13:29:48.574Z',
    },
    ...overrides,
  };
}

describe('pulled devotional content application', () => {
  afterEach(() => {
    replaceSyncOutbox([]);
    resetDeletedSeriesForTesting();
  });

  it.each(['newer', 'missing', 'equal', 'stale', 'different-series', 'held-competitor', 'wrong-day-owner', 'pending-intent', 'duplicate'])(
    'proves an older active reading against a locally newer series without applying its remote archive (%s)', (proof) => {
      const created = '2026-04-25T07:00:00.000Z';
      const resumed = '2026-04-25T08:00:00.000Z';
      const archived = '2026-04-25T09:00:00.000Z';
      const source = { ...baseDevotional, id: 'source', createdAt: created, archivedAt: null, archivedStateAt: resumed };
      const held = proof === 'held-competitor' ? [source, { ...source, id: 'other-live' }] : [source];
      const active = { ...baseDevotional, archivedAt: null };
      const remote = {
        ...source, id: proof === 'different-series' ? 'another' : source.id, archivedAt: archived,
        archivedStateAt: proof === 'missing' ? undefined : proof === 'equal' ? resumed : proof === 'stale' ? created : archived,
      };
      const canonicalSeries = proof === 'duplicate' ? [active, { ...remote, archivedStateAt: resumed }, remote] : [active, remote];
      const pulled = pulledContent({
        devotional: active, canonicalSeries,
        days: [{ ...dayTwo, dayNumber: 1, id: 'day-devotional-1-1', devotionalId: proof === 'wrong-day-owner' ? source.id : active.id }],
      });
      if (proof === 'pending-intent') {
        replaceSyncOutbox([{
          table: 'devotionals', id: source.id, deleted: false, clientUpdatedAt: resumed,
          data: { archivedAt: null, archivedStateAt: resumed },
        }]);
      }
      const before = JSON.stringify({ held, pulled });
      expect(isStrictActiveSeriesWinner(active.id, canonicalSeries)).toBe(true);
      expect(findPulledActiveReading(active.id, pulled, held, new Date(pulled.timestamp))).toBe(proof === 'newer' ? 1 : null);
      expect(JSON.stringify({ held, pulled })).toBe(before);
    },
  );

  // 2026-10-09 release audit round 7: a sync applied another device's delete
  // while a pull of the same series was out, and the pull then restored it.
  it('applies nothing for a series a sync deleted while the pull was out', () => {
    rememberDeletedSeries('devotional-1', '2026-04-25T13:30:00.000Z');
    const updateDevotionalDays = jest.fn();
    const updateDevotionals = jest.fn();

    applyPulledDevotionalContent({
      devotionalId: 'devotional-1',
      pulled: pulledContent(),
      updateDevotionalDays,
      updateDevotionals,
    });

    expect(updateDevotionals).not.toHaveBeenCalled();
    expect(updateDevotionalDays).not.toHaveBeenCalled();
  });

  // 2026-10-09 release audit sweep: a phone that stayed open never applied
  // another device's delete, and its next read revived the series.
  it('leaves a series another device deleted to the full sync, which applies the delete', () => {
    const updateDevotionalDays = jest.fn();
    const updateDevotionals = jest.fn();
    const { triggerUserDataPullAfterInFlight } = jest.requireMock('@/lib/full-sync-pull') as { triggerUserDataPullAfterInFlight: jest.Mock };
    triggerUserDataPullAfterInFlight.mockClear();

    applyPulledDevotionalContent({
      devotionalId: 'devotional-1',
      pulled: pulledContent({ devotional: undefined, days: [], seriesDeleted: true }),
      updateDevotionalDays,
      updateDevotionals,
    });

    expect(updateDevotionals).not.toHaveBeenCalled();
    expect(updateDevotionalDays).not.toHaveBeenCalled();
    expect(triggerUserDataPullAfterInFlight).toHaveBeenCalledWith('series-deleted');
  });

  // Round 7 again: a delete that lost to a newer server row left the series
  // blocked from every later pull.
  it('applies a copy the server kept past a delete that lost', () => {
    rememberDeletedSeries('devotional-1', '2026-04-25T13:00:00.000Z');
    const updateDevotionalDays = jest.fn();
    const updateDevotionals = jest.fn();

    applyPulledDevotionalContent({
      devotionalId: 'devotional-1',
      pulled: pulledContent(),
      updateDevotionalDays,
      updateDevotionals,
    });

    expect(updateDevotionals).toHaveBeenCalledTimes(1);
    expect(updateDevotionalDays).toHaveBeenCalledTimes(1);
  });

  // 2026-10-09 release audit round 6: an old ready push pulled a series the
  // reader had deleted, before the delete reached the server, and restored it.
  it('applies nothing for a series whose delete still waits in the outbox', () => {
    replaceSyncOutbox([{
      table: 'devotionals', id: 'devotional-1', data: {}, clientUpdatedAt: '2026-04-25T12:30:00.000Z', deleted: true,
    }]);
    const updateDevotionalDays = jest.fn();
    const updateDevotionals = jest.fn();

    applyPulledDevotionalContent({
      devotionalId: 'devotional-1',
      pulled: pulledContent(),
      updateDevotionalDays,
      updateDevotionals,
    });

    expect(updateDevotionals).not.toHaveBeenCalled();
    expect(updateDevotionalDays).not.toHaveBeenCalled();
  });

  it('applies pulled days and metadata through the shared callbacks', () => {
    const updateDevotionalDays = jest.fn();
    const updateDevotionals = jest.fn();
    const pulled = pulledContent();

    applyPulledDevotionalContent({
      devotionalId: 'devotional-1',
      pulled,
      updateDevotionalDays,
      updateDevotionals,
    });

    expect(updateDevotionalDays).toHaveBeenCalledWith(
      'devotional-1',
      [dayTwo],
      'The Names That Hold You',
    );
    expect(updateDevotionals).toHaveBeenCalledTimes(1);

    const updater = updateDevotionals.mock.calls[0][0] as (devotionals: Devotional[]) => Devotional[];
    expect(updater([baseDevotional])).toEqual([
      {
        ...baseDevotional,
        currentDay: 2,
        updatedAt: '2026-04-25T13:29:48.574Z',
      },
    ]);
  });

  it('skips writes when no pulled days or devotional metadata exist', () => {
    const updateDevotionalDays = jest.fn();
    const updateDevotionals = jest.fn();

    applyPulledDevotionalContent({
      devotionalId: 'devotional-1',
      pulled: pulledContent({ days: [], devotional: undefined }),
      updateDevotionalDays,
      updateDevotionals,
    });

    expect(updateDevotionalDays).not.toHaveBeenCalled();
    expect(updateDevotionals).not.toHaveBeenCalled();
  });

  it('does not apply pulled days beyond the server-owned series arc boundary', () => {
    const updateDevotionalDays = jest.fn();
    const updateDevotionals = jest.fn();
    const dayFifteen: DevotionalDay = {
      ...dayTwo,
      id: 'day-devotional-1-15',
      dayNumber: 15,
      title: 'Over Boundary Day',
    };

    applyPulledDevotionalContent({
      devotionalId: 'devotional-1',
      pulled: pulledContent({
        days: [dayFifteen],
        devotional: {
          id: 'devotional-1',
          title: 'The Names That Hold You',
          totalDays: 15,
          currentDay: 16,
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
            createdAt: '2026-04-24T00:00:00.000Z',
          },
          updatedAt: '2026-04-25T13:29:48.574Z',
        } as PulledDevotionalContent['devotional'] & { seriesArc: Devotional['seriesArc'] },
      }),
      updateDevotionalDays,
      updateDevotionals,
    });

    expect(updateDevotionalDays).not.toHaveBeenCalled();
    expect(updateDevotionals).toHaveBeenCalledTimes(1);
  });

  it('creates a local series shell when pull returns server-generated content for a missing devotional', () => {
    const result = applyPulledDevotionalContentToDevotionals(
      [],
      'devotional-1',
      pulledContent(),
    );

    expect(result).toEqual([
      expect.objectContaining({
        id: 'devotional-1',
        title: 'The Names That Hold You',
        totalDays: 14,
        currentDay: 2,
        generationMode: 'progressive',
        days: [dayTwo],
      }),
    ]);
  });

  it('returns the original devotional array when metadata does not change anything', () => {
    const devotionals = [baseDevotional];
    const result = applyPulledDevotionalMetadataToDevotionals(
      devotionals,
      'devotional-1',
      pulledContent({
        days: [],
        devotional: {
          id: 'devotional-1',
          title: baseDevotional.title,
          totalDays: baseDevotional.totalDays,
          currentDay: baseDevotional.currentDay,
        },
      }),
    );

    expect(result).toBe(devotionals);
  });

  it('anchors a rebuilt shell on the server seriesStartDate, not the first pulled day', () => {
    // Restore on a new device three days into a series: the first pulled
    // day may be Day 3 (incremental content) and the parent row's updatedAt
    // is today. Neither is the series start; the server's anchor is.
    const dayThree: DevotionalDay = { ...dayTwo, id: 'day-devotional-1-3', dayNumber: 3, generatedAt: '2026-04-27T04:10:00.000Z' };
    const result = applyPulledDevotionalContentToDevotionals(
      [],
      'devotional-1',
      pulledContent({
        days: [dayThree],
        devotional: {
          id: 'devotional-1',
          title: 'The Names That Hold You',
          totalDays: 14,
          currentDay: 3,
          seriesStartDate: '2026-04-24T14:42:19.225Z',
          updatedAt: '2026-04-27T13:29:48.574Z',
        },
      }),
    );

    expect(result[0]).toMatchObject({
      seriesStartDate: '2026-04-24T14:42:19.225Z',
      createdAt: '2026-04-24T14:42:19.225Z',
      currentDay: 3,
    });
  });

  it('falls back to the first pulled day when the server has no anchor', () => {
    const anchoredDay: DevotionalDay = { ...dayTwo, dayNumber: 1, id: 'day-devotional-1-1', generatedAt: '2026-04-24T15:00:00.000Z' };
    const result = applyPulledDevotionalContentToDevotionals(
      [],
      'devotional-1',
      pulledContent({ days: [anchoredDay] }),
    );

    expect(result[0]).toMatchObject({ seriesStartDate: '2026-04-24T15:00:00.000Z' });
  });
});
