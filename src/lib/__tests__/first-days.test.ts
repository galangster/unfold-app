/* eslint-disable import/first */
/**
 * The three free days: the ask setup makes, what survives a kill or a lost
 * connection, and how the finished series takes over from the setup reading.
 */
jest.mock('../api-config', () => ({
  PRIMARY_BACKEND_URL: 'https://example.test',
  getAuthHeaders: jest.fn(async () => ({ 'Content-Type': 'application/json' })),
}));

jest.mock('@react-native-community/netinfo', () => ({
  addEventListener: jest.fn(() => jest.fn()),
}));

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

jest.mock('../generation-api', () => ({
  ...jest.requireActual('../generation-api'),
  submitGenerationJob: jest.fn(),
  pollJobStatus: jest.fn(),
  retryJob: jest.fn(),
}));

import { dropJournalDraft, keepJournalDraft } from '@/lib/writing-drafts';
import { withOnboardingFirstReadingArc } from '../auto-trial-series';
import { rememberDeletedSeries, resetDeletedSeriesForTesting } from '../deleted-series';
import { beginFirstDays, FIRST_DAYS_MAX_FAILURES, resetFirstDaysForTesting, runFirstDays } from '../first-days';
import { landFirstDays } from '../first-days-landing';
import { FIRST_DAYS_KEY, markWentOnWithoutFirstDays, readFirstDays, writeFirstDays } from '../first-days-record';
import { applyPulledUserData } from '../full-sync-pull';
import { ensureInitialGenerationRequestId } from '../initial-generation-request';
import { ApiError, buildInitialArcUserContext, pollJobStatus, retryJob, submitGenerationJob } from '../generation-api';
import { mmkvStorage } from '../mmkv-storage';
import { persistOnboardingFirstReading } from '../onboarding-first-reading';
import { useUnfoldStore, type Devotional, type DevotionalDay, type SeriesArc } from '../store';
import { peekSyncOutbox, replaceSyncOutbox } from '../sync-outbox';

const submit = submitGenerationJob as jest.Mock;
const poll = pollJobStatus as jest.Mock;
const retry = retryJob as jest.Mock;

const READING_ID = 'onboarding-sample-test';
const SERIES_ID = 'series-1';
const READ_AT = '2026-12-24T18:00:00.000Z';

const reading: DevotionalDay = {
  dayNumber: 1,
  title: 'Rest for the long road',
  scriptureReference: 'Matthew 11:28',
  scriptureText: 'Come to me, all you who are weary.',
  bodyText: 'A long reading about rest. '.repeat(30),
  quotableLine: 'Rest is a gift.',
  isRead: true,
  readAt: READ_AT,
};

const setupRow: Devotional = {
  id: READING_ID,
  title: reading.title,
  totalDays: 1,
  currentDay: 1,
  generationMode: 'progressive',
  days: [reading],
  createdAt: READ_AT,
  userContext: { name: 'Sam', aboutMe: 'A nurse', currentSituation: 'Nights', emotionalState: '' },
  seriesArc: withOnboardingFirstReadingArc(undefined, READ_AT),
};

const arc: SeriesArc = {
  totalDaysPlanned: 3,
  overarchingTheme: 'Rest',
  narrativeShape: 'arc',
  dayHints: [],
  isOpenEnded: false,
  createdAt: READ_AT,
  seriesKind: 'first_days',
};

const result = {
  devotionalId: SERIES_ID,
  devotionalDay: { ...reading, readAt: '2026-12-24T18:00:05.000Z' },
  seriesTitle: 'Rest for the long road',
  totalDays: 3,
  arc,
};

const context = () => buildInitialArcUserContext({
  name: 'Sam', aboutMe: 'A nurse', currentSituation: 'Nights', emotionalState: '', spiritualSeeking: '',
});
const state = () => useUnfoldStore.getState();
const series = () => state().devotionals.find((row) => row.id === SERIES_ID);

beforeEach(() => {
  jest.clearAllMocks();
  mmkvStorage.removeItem(FIRST_DAYS_KEY);
  resetFirstDaysForTesting();
  resetDeletedSeriesForTesting();
  replaceSyncOutbox([]);
  useUnfoldStore.setState({
    devotionals: [setupRow],
    currentDevotionalId: READING_ID,
    journalEntries: [],
    highlights: [],
    bookmarks: [],
    checkIns: [],
    notes: [],
    usedScriptures: [],
  });
  submit.mockResolvedValue({ jobId: 'job-1', status: 'pending', devotionalId: SERIES_ID });
  poll.mockResolvedValue({ jobId: 'job-1', status: 'complete', result });
});

describe('asking for the days', () => {
  it('asks once, then puts the three days on Today with day one read', async () => {
    beginFirstDays(READING_ID);
    await runFirstDays({ context });

    expect(submit).toHaveBeenCalledWith(expect.objectContaining({
      requestId: readFirstDays()?.requestId,
      jobType: 'initial_arc',
      userContext: expect.objectContaining({
        name: 'Sam',
        continuesFirstReading: true,
        firstReadingFinished: { at: new Date(readFirstDays()!.askedAt).toISOString(), timeZone: expect.any(String) },
      }),
    }));
    expect(readFirstDays()).toMatchObject({ status: 'landed', devotionalId: SERIES_ID });
    expect(state().currentDevotionalId).toBe(SERIES_ID);
    expect(series()).toMatchObject({ totalDays: 3, currentDay: 2, seriesArc: { seriesKind: 'first_days' } });
    expect(series()?.days).toHaveLength(1);
    expect(series()?.days[0]).toMatchObject({ isRead: true, readAt: READ_AT });
    expect(state().devotionals.some((row) => row.id === READING_ID)).toBe(false);
  });

  it('keeps the first ask when setup finishes the reading again', () => {
    beginFirstDays(READING_ID);
    const first = readFirstDays()?.requestId;
    beginFirstDays(READING_ID);
    expect(readFirstDays()?.requestId).toBe(first);
  });

  it('ends quietly when the server says this reader has had them', async () => {
    submit.mockRejectedValue(new ApiError('no', 409, 'FIRST_DAYS_UNAVAILABLE', null, 'has_series'));
    beginFirstDays(READING_ID);
    await runFirstDays({ context });

    expect(readFirstDays()?.status).toBe('refused');
    expect(state().currentDevotionalId).toBe(READING_ID);
    await runFirstDays({ context });
    expect(submit).toHaveBeenCalledTimes(1);
  });

  it('asks again with the same request after a lost connection', async () => {
    submit.mockRejectedValueOnce(new TypeError('Network request failed'));
    beginFirstDays(READING_ID);
    await runFirstDays({ context });
    expect(readFirstDays()?.status).toBe('asking');

    await runFirstDays({ context });
    expect(readFirstDays()?.status).toBe('landed');
    expect(submit.mock.calls[1][0].requestId).toBe(submit.mock.calls[0][0].requestId);
  });

  it('waits for the end of a sentence, and brings the words along', async () => {
    jest.useFakeTimers();
    try {
      const draft = { devotionalId: READING_ID, dayNumber: 1, field: 'content' as const };
      keepJournalDraft({ ...draft, base: '', text: 'I was tired, and' });
      beginFirstDays(READING_ID);
      const run = runFirstDays({ context });
      await jest.advanceTimersByTimeAsync(5_000);
      expect(state().currentDevotionalId).toBe(READING_ID);

      state().addJournalEntry({ devotionalId: READING_ID, dayNumber: 1, content: 'I was tired, and still held.' });
      dropJournalDraft(draft);
      await jest.advanceTimersByTimeAsync(1_000);
      await run;
      expect(state().getJournalEntry(SERIES_ID, 1)?.content).toBe('I was tired, and still held.');
      expect(state().journalEntries.some((entry) => entry.devotionalId === READING_ID)).toBe(false);
    } finally {
      jest.useRealTimers();
    }
  });

  it('never lands another series as the first days', async () => {
    poll.mockResolvedValue({ jobId: 'job-1', status: 'complete', result: { ...result, arc: { ...arc, seriesKind: undefined } } });
    beginFirstDays(READING_ID);
    await runFirstDays({ context });

    expect(readFirstDays()?.status).toBe('refused');
    expect(series()).toBeUndefined();
    expect(state().currentDevotionalId).toBe(READING_ID);
  });

  it('remembers that setup went on without them, also when the yes comes after', async () => {
    let answer: (value: unknown) => void = () => undefined;
    submit.mockReturnValue(new Promise((resolve) => { answer = resolve; }));
    beginFirstDays(READING_ID);
    const run = runFirstDays({ context });
    markWentOnWithoutFirstDays();
    answer({ jobId: 'job-1', status: 'pending', devotionalId: SERIES_ID });
    await run;
    expect(readFirstDays()).toMatchObject({ status: 'landed', wentOnWithout: true });
  });

  it('brings no second series once the reader has asked for one of their own', async () => {
    let answer: (value: unknown) => void = () => undefined;
    submit.mockReturnValue(new Promise((resolve) => { answer = resolve; }));
    beginFirstDays(READING_ID);
    const run = runFirstDays({ context });
    ensureInitialGenerationRequestId();
    answer({ jobId: 'job-1', status: 'pending', devotionalId: SERIES_ID });
    await run;
    expect(readFirstDays()?.status).toBe('refused');
    expect(poll).not.toHaveBeenCalled();
    expect(series()).toBeUndefined();

    // Days already on their way stay the reader's.
    writeFirstDays({ ...readFirstDays()!, status: 'writing' });
    ensureInitialGenerationRequestId();
    expect(readFirstDays()?.status).toBe('writing');
  });

  it('waits on the job it already has after a restart', async () => {
    beginFirstDays(READING_ID);
    writeFirstDays({ ...readFirstDays()!, status: 'writing', jobId: 'job-1', devotionalId: SERIES_ID });
    await runFirstDays({ context });

    expect(submit).not.toHaveBeenCalled();
    expect(readFirstDays()?.status).toBe('landed');
  });

  it('is one run at a time, taken over by the screen that calls last', async () => {
    let answer: (value: unknown) => void = () => undefined;
    submit.mockReturnValue(new Promise((resolve) => { answer = resolve; }));
    beginFirstDays(READING_ID);
    const setup = runFirstDays({ context });
    const today = runFirstDays({ context, isCancelled: () => true });
    expect(today).toBe(setup);
    answer({ jobId: 'job-1', status: 'pending' });
    await setup;

    expect(submit).toHaveBeenCalledTimes(1);
    expect(poll).not.toHaveBeenCalled();
    expect(readFirstDays()?.status).toBe('writing');
  });

  it('keeps the promise through failures, and gives up only after several', async () => {
    poll.mockResolvedValue({ jobId: 'job-1', status: 'failed', error: 'no', canRetry: true });
    retry.mockResolvedValue({ jobId: 'job-1', status: 'pending' });
    beginFirstDays(READING_ID);
    await runFirstDays({ context });
    expect(readFirstDays()).toMatchObject({ status: 'writing', jobId: 'job-1', failures: 1 });

    poll.mockResolvedValue({ jobId: 'job-1', status: 'failed', error: 'no', canRetry: false });
    await runFirstDays({ context });
    expect(readFirstDays()?.status).toBe('writing');
    expect(readFirstDays()?.jobId).toBeUndefined();

    for (let failures = 2; failures < FIRST_DAYS_MAX_FAILURES; failures += 1) await runFirstDays({ context });
    expect(readFirstDays()?.status).toBe('refused');
    expect(state().currentDevotionalId).toBe(READING_ID);
  });
});

describe('landing the days', () => {
  it('moves what the reader left on the setup reading, and sends it', () => {
    state().addJournalEntry({ devotionalId: READING_ID, dayNumber: 1, content: 'Tonight I am tired.' });
    const oldPage = state().journalEntries[0].id;
    useUnfoldStore.setState({
      highlights: [{
        id: 'h1', devotionalId: READING_ID, devotionalTitle: 'x', dayNumber: 1, dayTitle: 'y', highlightedText: 'rest', createdAt: READ_AT,
      }],
    });
    landFirstDays(result, READING_ID);

    expect(state().highlights[0]).toMatchObject({ devotionalId: SERIES_ID, devotionalTitle: result.seriesTitle });
    expect(state().journalEntries).toHaveLength(1);
    expect(state().getJournalEntry(SERIES_ID, 1)?.content).toBe('Tonight I am tired.');
    const sent = peekSyncOutbox();
    expect(sent.find((change) => change.id === oldPage)?.deleted).toBe(true);
    expect(sent.find((change) => change.table === 'devotionals' && change.id === SERIES_ID)?.data).toMatchObject({ currentDay: 2 });
    expect(sent.find((change) => change.id === 'h1')?.data).toMatchObject({ devotionalId: SERIES_ID });
  });

  it("keeps the reader's page when a sync brings the server's own swap before the days land", async () => {
    state().addJournalEntry({ devotionalId: READING_ID, dayNumber: 1, content: 'Tonight I am tired.' });
    beginFirstDays(READING_ID);
    writeFirstDays({ ...readFirstDays()!, status: 'writing', jobId: 'job-1' });
    const updatedAt = new Date(Date.now() + 60_000).toISOString();
    applyPulledUserData({
      timestamp: updatedAt,
      changes: {
        devotionals: [{ id: READING_ID, updatedAt, deleted: true, data: {} }],
        devotional_days: [{ id: `day-${READING_ID}-1`, updatedAt, deleted: true, data: { devotionalId: READING_ID, dayNumber: 1 } }],
      },
    });
    expect(state().getJournalEntry(READING_ID, 1)?.content).toBe('Tonight I am tired.');

    await runFirstDays({ context });
    expect(state().getJournalEntry(SERIES_ID, 1)?.content).toBe('Tonight I am tired.');
    expect(state().deletedNotes).toEqual([]);
    expect(state().devotionals.map((row) => row.id)).toEqual([SERIES_ID]);
  });

  it("keeps the reader's page when the days come by sync after this phone gave up on them", () => {
    state().addJournalEntry({ devotionalId: READING_ID, dayNumber: 1, content: 'Tonight I am tired.' });
    beginFirstDays(READING_ID);
    writeFirstDays({ ...readFirstDays()!, status: 'refused' });
    const updatedAt = new Date(Date.now() + 60_000).toISOString();
    applyPulledUserData({
      timestamp: updatedAt,
      changes: { devotionals: [
        { id: SERIES_ID, updatedAt, deleted: false, data: { title: 'Rest', totalDays: 3, currentDay: 1, seriesArc: arc } },
        { id: READING_ID, updatedAt, deleted: true, data: {} },
      ] },
    });
    expect(state().getJournalEntry(READING_ID, 1)?.content).toBe('Tonight I am tired.');
    expect(state().devotionals.map((row) => row.id).sort()).toEqual([READING_ID, SERIES_ID].sort());
  });

  it('completes a series a sync brought first, keeping day two and its progress', () => {
    const dayTwo = { ...reading, dayNumber: 2, title: 'What the night is for', isRead: true };
    useUnfoldStore.setState({
      devotionals: [setupRow, {
        ...setupRow, id: SERIES_ID, title: result.seriesTitle, totalDays: 3, currentDay: 3, days: [dayTwo], seriesArc: arc,
      }],
    });
    landFirstDays(result, READING_ID);

    expect(series()?.currentDay).toBe(3);
    expect(series()?.days.map((day) => day.dayNumber)).toEqual([1, 2]);
    expect(state().currentDevotionalId).toBe(SERIES_ID);
  });

  it('keeps when the reading was finished and how its act went, when a sync brought day one first', () => {
    // The server guesses noon when the plan was made before this phone's read reached it.
    const guessed = { ...reading, readAt: '2026-12-24T12:00:00.000Z' };
    useUnfoldStore.setState({
      devotionals: [
        { ...setupRow, days: [{ ...reading, actOutcome: 'done' }] },
        { ...setupRow, id: SERIES_ID, totalDays: 3, currentDay: 1, days: [guessed], seriesArc: arc },
      ],
    });
    landFirstDays({ ...result, devotionalDay: guessed }, READING_ID);
    expect(series()?.days[0]).toMatchObject({ isRead: true, readAt: READ_AT, actOutcome: 'done' });

    landFirstDays({ ...result, devotionalDay: guessed }, READING_ID);
    expect(series()?.days[0]).toMatchObject({ isRead: true, readAt: READ_AT, actOutcome: 'done' });
  });

  it('changes nothing the second time', () => {
    landFirstDays(result, READING_ID);
    const once = series();
    landFirstDays(result, READING_ID);
    expect(series()).toMatchObject({ currentDay: once?.currentDay, days: [{ dayNumber: 1, isRead: true }] });
    expect(state().devotionals).toHaveLength(1);
  });

  it('leaves Today to a series the reader chose', () => {
    useUnfoldStore.setState({
      devotionals: [{ ...setupRow, id: 'chosen', totalDays: 7, seriesArc: undefined }, setupRow],
      currentDevotionalId: 'chosen',
    });
    landFirstDays(result, READING_ID);
    expect(state().currentDevotionalId).toBe('chosen');
    expect(series()).toBeDefined();
  });

  it('does not bring back days the reader deleted', () => {
    rememberDeletedSeries(SERIES_ID, new Date().toISOString());
    expect(landFirstDays(result, READING_ID)).toBeNull();
    expect(series()).toBeUndefined();
  });

  it('keeps the end of setup from saving the reading a second time', () => {
    landFirstDays(result, READING_ID);
    expect(persistOnboardingFirstReading({ id: READING_ID, day: reading })).toBe(true);
    expect(state().devotionals.map((row) => row.id)).toEqual([SERIES_ID]);
  });
});
