jest.mock('../mmkv-storage', () => {
  const values = new Map<string, string>();
  return {
    mmkvStorage: {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
    },
    getDeviceId: () => 'test-device-id',
  };
});
jest.mock('../api-config', () => ({
  PRIMARY_BACKEND_URL: 'https://backend.test',
  getAuthHeaders: jest.fn(async () => ({ 'X-Device-ID': 'test-device-id' })),
}));

import {
  acknowledgeDailyGenerationResume,
  acknowledgeVerifiedDailyGenerationResume,
  createDailyGenerationRecovery,
  hasDailyGenerationReadOnlyVerdict,
  resetDailyGenerationRecoveryForTesting,
  type DailyGenerationRecoveryDependencies,
  type DailyGenerationRecoveryState,
} from '../daily-generation-recovery';
import { ApiError, type GenerationJobResponse } from '../generation-api';
import { captureSyncSession } from '../generation-session';
import { drainSyncChange, drainSyncOutbox, enqueueSyncChanges, peekSyncOutbox, replaceSyncOutbox, resetDrainStateForTesting } from '../sync-outbox';
import type { SyncPushChange, SyncPushResult } from '../sync-types';

function generatedDay(dayNumber = 2, devotionalId = 'devo-1') {
  return {
    id: `server-${dayNumber}`,
    devotionalId,
    dayNumber,
    title: `Day ${dayNumber}`,
    scriptureReference: 'John 1:1',
    scriptureText: 'In the beginning was the Word.',
    bodyText: 'Body',
    quotableLine: 'Line',
    isRead: false,
  };
}

function job(overrides: Partial<GenerationJobResponse> = {}): GenerationJobResponse {
  return {
    jobId: 'job-1',
    jobType: 'day',
    status: 'processing',
    devotionalId: 'devo-1',
    dayNumber: 2,
    createdAt: '2026-09-08T11:59:30.000Z',
    ...overrides,
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((done, fail) => { resolve = done; reject = fail; });
  return { promise, resolve, reject };
}

const NOW = new Date('2026-09-08T12:00:00.000Z').getTime();

function activationProof(activated: number, pulled = 10_000) {
  const winner = {
    id: 'devo-1', generationMode: 'progressive' as const, archivedAt: null,
    archivedStateAt: new Date(NOW + activated).toISOString(),
  };
  return { devotional: winner, canonicalSeries: [winner], timestamp: new Date(NOW + pulled).toISOString() };
}

function queuedRead(dayNumber = 1, devotionalId = 'devo-1'): SyncPushChange {
  return {
    table: 'devotional_days',
    id: `day-${devotionalId}-${dayNumber}`,
    clientUpdatedAt: '2026-09-07T21:00:00.000Z',
    data: { devotionalId, dayNumber, isRead: true, readAt: '2026-09-07T21:00:00.000Z', schemaVersion: 1 },
    deleted: false,
  };
}

function dayNotReady(reason: 'ahead_of_reading' | 'ahead_of_calendar' | 'profile_not_synced') {
  return new ApiError("Day 2 isn't ready yet.", 425, 'DAY_NOT_READY', undefined, reason);
}

function completedJob() {
  return job({ status: 'complete', result: { devotionalDay: generatedDay(), devotionalId: 'devo-1' } });
}

/** The poll loop runs detached; with immediate sleeps one macrotask drains it. */
function settle() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

function setup(overrides: Partial<DailyGenerationRecoveryDependencies> = {}, session = 7, dayNumber = 2) {
  const states: DailyGenerationRecoveryState[] = [];
  const onDay = jest.fn();
  const pendingSleep = deferred<void>();
  const dependencies: DailyGenerationRecoveryDependencies = {
    findDayJob: jest.fn(async () => null),
    submitGenerationJob: jest.fn(async () => ({ jobId: 'job-new', status: 'pending' as const, devotionalId: 'devo-1' })),
    pollJobStatus: jest.fn(async () => job()),
    recoverCompletedGenerationResult: jest.fn(async () => null),
    retryJob: jest.fn(async () => ({ jobId: 'job-1', status: 'pending' })),
    peekSyncOutbox: jest.fn(() => []),
    drainSyncChange: jest.fn(async () => undefined),
    requeueLocalRead: jest.fn(() => undefined),
    sleep: jest.fn(() => pendingSleep.promise),
    now: () => NOW,
    isSessionCurrent: () => true,
    ...overrides,
  };
  const controller = createDailyGenerationRecovery({
    devotionalId: 'devo-1',
    dayNumber,
    session,
    canMutate: true,
    dependencies,
    onDay,
    onState: (state) => states.push(state),
  });
  return { controller, dependencies, states, onDay, pendingSleep };
}

describe('daily generation recovery', () => {
  beforeEach(() => {
    resetDailyGenerationRecoveryForTesting();
  });

  it('applies a completed discovered job with canonical day identity', async () => {
    const result = job({
      status: 'complete',
      result: { devotionalDay: generatedDay(), devotionalId: 'devo-1' },
    });
    const { controller, dependencies, states, onDay } = setup({
      findDayJob: jest.fn(async () => result),
    });

    await controller.start();

    expect(onDay).toHaveBeenCalledWith('devo-1', expect.objectContaining({
      id: 'day-devo-1-2',
      devotionalId: 'devo-1',
      dayNumber: 2,
    }));
    expect(states.at(-1)?.status).toBe('complete');
    expect(dependencies.submitGenerationJob).not.toHaveBeenCalled();
  });

  it('applies a day when an active job completes', async () => {
    const completed = job({
      status: 'complete',
      result: { devotionalDay: generatedDay(), devotionalId: 'devo-1' },
    });
    const { controller, dependencies, onDay, pendingSleep } = setup({
      findDayJob: jest.fn(async () => job({ status: 'processing' })),
      pollJobStatus: jest.fn(async () => completed),
    });

    await controller.start();
    pendingSleep.resolve();
    await Promise.resolve();
    await Promise.resolve();

    expect(dependencies.pollJobStatus).toHaveBeenCalledWith('job-1', 7);
    expect(onDay).toHaveBeenCalledWith('devo-1', expect.objectContaining({ dayNumber: 2 }));
  });

  it('shows a terminal failed job and does not submit a replacement', async () => {
    const { controller, dependencies, states } = setup({
      findDayJob: jest.fn(async () => job({ status: 'failed', error: 'worker failed', canRetry: true })),
    });

    await controller.start();

    expect(states.at(-1)).toMatchObject({ status: 'failed', jobId: 'job-1', canRetry: true });
    expect(dependencies.submitGenerationJob).not.toHaveBeenCalled();
  });

  it('recovers completed initial-arc day one before submitting a replacement day job', async () => {
    const recoveredDay = generatedDay(1);
    const states: DailyGenerationRecoveryState[] = [];
    const onDay = jest.fn();
    const dependencies: DailyGenerationRecoveryDependencies = {
      findDayJob: jest.fn(async () => null),
      submitGenerationJob: jest.fn(async () => ({ jobId: 'job-new', status: 'pending' as const, devotionalId: 'devo-1' })),
      pollJobStatus: jest.fn(async () => job()),
      retryJob: jest.fn(async () => ({ jobId: 'job-1', status: 'pending' })),
      recoverCompletedGenerationResult: jest.fn(async () => ({ devotionalId: 'devo-1', devotionalDay: recoveredDay })),
      sleep: jest.fn(() => new Promise(() => undefined)),
      now: () => Date.now(),
      isSessionCurrent: () => true,
      peekSyncOutbox: jest.fn(() => []),
      drainSyncChange: jest.fn(async () => undefined),
      requeueLocalRead: jest.fn(() => undefined),
    };
    const controller = createDailyGenerationRecovery({
      devotionalId: 'devo-1',
      dayNumber: 1,
      session: 7,
      canMutate: true,
      dependencies,
      onDay,
      onState: (state) => states.push(state),
    });

    await controller.start();

    expect(onDay).toHaveBeenCalledWith('devo-1', recoveredDay);
    expect(states.at(-1)?.status).toBe('complete');
    expect(dependencies.submitGenerationJob).not.toHaveBeenCalled();
  });

  it('discovers for a non-premium reader without submitting or retrying', async () => {
    const dependencies: DailyGenerationRecoveryDependencies = {
      findDayJob: jest.fn(async () => null),
      submitGenerationJob: jest.fn(async () => ({ jobId: 'job-new', status: 'pending' as const, devotionalId: 'devo-1' })),
      pollJobStatus: jest.fn(async () => job()),
      retryJob: jest.fn(async () => ({ jobId: 'job-1', status: 'pending' })),
      recoverCompletedGenerationResult: jest.fn(async () => null),
      sleep: jest.fn(() => new Promise(() => undefined)),
      now: () => Date.now(),
      isSessionCurrent: () => true,
      peekSyncOutbox: jest.fn(() => []),
      drainSyncChange: jest.fn(async () => undefined),
      requeueLocalRead: jest.fn(() => undefined),
    };
    const states: DailyGenerationRecoveryState[] = [];
    const controller = createDailyGenerationRecovery({
      devotionalId: 'devo-1',
      dayNumber: 2,
      session: 7,
      canMutate: false,
      dependencies,
      onDay: jest.fn(),
      onState: (state) => states.push(state),
    });

    await controller.start();
    await controller.retry();

    expect(states.at(-1)).toEqual({ status: 'idle', discovered: true });
    expect(dependencies.submitGenerationJob).not.toHaveBeenCalled();
    expect(dependencies.retryJob).not.toHaveBeenCalled();
  });

  it('disables retry for a discovered failed job when generation mutations are not allowed', async () => {
    const states: DailyGenerationRecoveryState[] = [];
    const dependencies: DailyGenerationRecoveryDependencies = {
      findDayJob: jest.fn(async () => job({ status: 'failed', canRetry: true })),
      submitGenerationJob: jest.fn(async () => ({ jobId: 'job-new', status: 'pending' as const, devotionalId: 'devo-1' })),
      pollJobStatus: jest.fn(async () => job()),
      retryJob: jest.fn(async () => ({ jobId: 'job-1', status: 'pending' })),
      recoverCompletedGenerationResult: jest.fn(async () => null),
      sleep: jest.fn(() => new Promise(() => undefined)),
      now: () => Date.now(),
      isSessionCurrent: () => true,
      peekSyncOutbox: jest.fn(() => []),
      drainSyncChange: jest.fn(async () => undefined),
      requeueLocalRead: jest.fn(() => undefined),
    };
    const controller = createDailyGenerationRecovery({
      devotionalId: 'devo-1',
      dayNumber: 2,
      session: 7,
      canMutate: false,
      dependencies,
      onDay: jest.fn(),
      onState: (state) => states.push(state),
    });

    await controller.start();
    await controller.retry();

    expect(states.at(-1)).toMatchObject({ status: 'failed', canRetry: false });
    // The server still allows a retry; only this reader cannot ask for one.
    expect(states.at(-1)).not.toHaveProperty('retriesExhausted');
    expect(dependencies.retryJob).not.toHaveBeenCalled();
    expect(dependencies.submitGenerationJob).not.toHaveBeenCalled();
  });

  it('reports connection loss and discovers the authoritative job after reconnecting', async () => {
    const findDayJob = jest.fn(async () => job({
      status: 'complete',
      result: { devotionalDay: generatedDay(), devotionalId: 'devo-1' },
    }));
    const { controller, states, onDay } = setup({ findDayJob });

    await controller.setOnline(false);
    await controller.start();
    expect(states.at(-1)?.status).toBe('offline');
    expect(findDayJob).not.toHaveBeenCalled();

    await controller.setOnline(true);
    expect(findDayJob).toHaveBeenCalledTimes(1);
    expect(onDay).toHaveBeenCalledTimes(1);
  });

  it('reports DAY_NOT_READY as a server pacing block, not connection loss', async () => {
    const { controller, states } = setup({
      submitGenerationJob: jest.fn(async () => {
        throw new ApiError("Day 2 isn't ready yet.", 425, 'DAY_NOT_READY');
      }),
    });

    await controller.start();

    expect(states.at(-1)).toEqual({ status: 'blocked', reason: 'day-not-ready' });
    expect(states).not.toContainEqual(expect.objectContaining({ status: 'offline' }));
  });

  describe('after the server says the day is not ready', () => {
    const MINUTE = 60_000;
    let clock: number;

    /** A server that refuses until told otherwise, and sleeps a test can end. */
    function refusing(reason: Parameters<typeof dayNotReady>[0] = 'ahead_of_calendar') {
      const sleeps: { ms: number; wake: () => void }[] = [];
      const submitGenerationJob = jest.fn<Promise<{ jobId: string; status: 'pending'; devotionalId: string }>, []>()
        .mockImplementation(async () => { throw dayNotReady(reason); });
      const overrides = {
        submitGenerationJob,
        now: () => clock,
        sleep: jest.fn((ms: number) => new Promise<void>((resolve) => { sleeps.push({ ms, wake: resolve }); })),
      };
      return { sleeps, submitGenerationJob, overrides };
    }

    beforeEach(() => {
      clock = new Date(2026, 6, 13, 0, 0, 30).getTime();
    });

    it('asks again by itself, quietly, and shows the day being written', async () => {
      const { sleeps, submitGenerationJob, overrides } = refusing();
      const { controller, states } = setup(overrides);
      await controller.start();
      expect(sleeps.map(({ ms }) => ms)).toEqual([2 * MINUTE]);

      submitGenerationJob.mockResolvedValue({ jobId: 'job-new', status: 'pending', devotionalId: 'devo-1' });
      const before = states.length;
      clock += sleeps[0].ms;
      sleeps[0].wake();
      await settle();

      expect(submitGenerationJob).toHaveBeenCalledTimes(2);
      expect(states.slice(before)).toEqual([expect.objectContaining({ status: 'running', jobId: 'job-new' })]);
      controller.cancel();
    });

    it('waits longer after each refusal', async () => {
      const { sleeps, overrides } = refusing();
      clock = new Date(2026, 6, 13, 8).getTime();
      const { controller } = setup(overrides);
      await controller.start();
      for (let i = 0; i < 4; i += 1) {
        clock += sleeps[i].ms;
        sleeps[i].wake();
        await settle();
      }

      expect(sleeps.map(({ ms }) => ms / MINUTE)).toEqual([2, 10, 30, 60, 60]);
      controller.cancel();
    });

    it('does not submit again when the reader leaves and returns, but still checks later', async () => {
      const { sleeps, submitGenerationJob, overrides } = refusing();
      const first = setup(overrides);
      await first.controller.start();
      first.controller.cancel();

      clock += MINUTE;
      const second = setup(overrides);
      await second.controller.start();

      expect(second.dependencies.findDayJob).toHaveBeenCalledTimes(1);
      expect(submitGenerationJob).toHaveBeenCalledTimes(1);
      expect(second.states.at(-1)).toEqual({ status: 'blocked', reason: 'day-not-ready' });

      clock += sleeps[1].ms;
      sleeps.forEach(({ wake }) => wake());
      await settle();
      expect(submitGenerationJob).toHaveBeenCalledTimes(2);
      second.controller.cancel();
    });

    it('always asks when the reader taps Check again, also during an automatic check', async () => {
      const { submitGenerationJob, overrides } = refusing();
      const { controller } = setup(overrides);
      await controller.start();
      await controller.checkAgain();
      expect(submitGenerationJob).toHaveBeenCalledTimes(2);

      const automatic = controller.start();
      await Promise.all([automatic, controller.checkAgain()]);
      expect(submitGenerationJob).toHaveBeenCalledTimes(3);

      await controller.start();
      expect(submitGenerationJob).toHaveBeenCalledTimes(3);
      controller.cancel();
    });

    it('asks again at midnight and starts over with short waits', async () => {
      clock = new Date(2026, 6, 13, 23, 59, 30).getTime();
      const { sleeps, submitGenerationJob, overrides } = refusing();
      const { controller } = setup(overrides);
      await controller.start();
      clock += sleeps[0].ms;
      sleeps[0].wake();
      await settle();

      expect(submitGenerationJob).toHaveBeenCalledTimes(2);
      expect(sleeps.map(({ ms }) => ms)).toEqual([30_000, 2 * MINUTE]);
      controller.cancel();
    });

    it('counts one refusal when two pages share the request', async () => {
      const { sleeps, submitGenerationJob, overrides } = refusing();
      const today = setup(overrides);
      const reader = setup(overrides);
      await Promise.all([today.controller.start(), reader.controller.start()]);

      expect(submitGenerationJob).toHaveBeenCalledTimes(1);
      expect(sleeps.map(({ ms }) => ms / MINUTE)).toEqual([2, 2]);
      today.controller.cancel();
      reader.controller.cancel();
    });

    it('does not wait longer because the reader taps Check again', async () => {
      const { sleeps, overrides } = refusing();
      const { controller } = setup(overrides);
      await controller.start();
      for (let i = 0; i < 3; i += 1) {
        clock += 20_000;
        await controller.checkAgain();
      }

      // Every tap leaves the next automatic check at the same moment.
      expect(sleeps.map(({ ms }) => ms / 1000)).toEqual([120, 100, 80, 60]);
      controller.cancel();
    });

    it.each([
      ['a lost connection', () => new TypeError('Network request failed'), 0],
      ['a server fault', () => new ApiError('Unavailable', 503, 'UNAVAILABLE'), 0],
      ['a spent budget', () => new ApiError('Rate limited', 429, 'RATE_LIMITED'), 0],
      ['a server fault just after midnight', () => new ApiError('Unavailable', 503, 'UNAVAILABLE'), 23],
    ])('keeps the card and the later checks through %s', async (_label, failure, hour) => {
      clock = new Date(2026, 6, 13, hour, 59).getTime();
      const { sleeps, submitGenerationJob, overrides } = refusing();
      const findDayJob = jest.fn(async () => null);
      const { controller, states } = setup({ ...overrides, findDayJob });
      await controller.start();
      const before = states.length;

      findDayJob.mockRejectedValueOnce(failure());
      clock += sleeps[0].ms;
      sleeps[0].wake();
      await settle();
      expect(states).toHaveLength(before);
      expect(sleeps).toHaveLength(2);

      clock += sleeps[1].ms;
      sleeps[1].wake();
      await settle();
      expect(submitGenerationJob).toHaveBeenCalledTimes(2);
      controller.cancel();
    });

    it('waits longer when the asks after a refusal fail on the way', async () => {
      const { sleeps, submitGenerationJob, overrides } = refusing();
      clock = new Date(2026, 6, 13, 8).getTime();
      const { controller, states } = setup(overrides);
      await controller.start();
      const before = states.length;
      submitGenerationJob.mockRejectedValue(new ApiError('Unavailable', 503, 'UNAVAILABLE'));
      for (let i = 0; i < 7; i += 1) {
        clock += sleeps[i].ms;
        sleeps[i].wake();
        await settle();
      }

      expect(states).toHaveLength(before);
      expect(sleeps.slice(0, 7).map(({ ms }) => ms / MINUTE)).toEqual([2, 10, 30, 60, 60, 60, 60]);
      expect(new Date(clock + sleeps[7].ms)).toEqual(new Date(2026, 6, 14));
      controller.cancel();
    });

    it('asks on a return when the day changed and only a failure came since', async () => {
      const { sleeps, submitGenerationJob, overrides } = refusing();
      clock = new Date(2026, 6, 13, 23, 59).getTime();
      const { controller } = setup(overrides);
      await controller.start();
      submitGenerationJob.mockRejectedValueOnce(new ApiError('Unavailable', 503, 'UNAVAILABLE'));
      clock += sleeps[0].ms;
      sleeps[0].wake();
      await settle();
      controller.cancel();

      submitGenerationJob.mockResolvedValue({ jobId: 'job-new', status: 'pending', devotionalId: 'devo-1' });
      clock += MINUTE;
      const returned = setup(overrides);
      await returned.controller.start();

      expect(submitGenerationJob).toHaveBeenCalledTimes(3);
      expect(returned.states.at(-1)).toMatchObject({ status: 'running', jobId: 'job-new' });
      returned.controller.cancel();
    });

    it('checks soon after the clock was set back days and a lookup failed', async () => {
      const { sleeps, overrides } = refusing();
      const findDayJob = jest.fn(async () => null);
      const { controller } = setup({ ...overrides, findDayJob });
      await controller.start();
      clock -= 7 * 24 * 60 * MINUTE;
      findDayJob.mockRejectedValueOnce(new TypeError('Network request failed'));
      sleeps[0].wake();
      await settle();

      expect(sleeps[1].ms).toBe(2 * MINUTE);
      controller.cancel();
    });

    it('shows a tap during a quiet check, and its failure', async () => {
      const { sleeps, overrides } = refusing();
      const lookup = deferred<null>();
      const findDayJob = jest.fn(async (): Promise<null> => null);
      const { controller, states } = setup({ ...overrides, findDayJob });
      await controller.start();

      findDayJob.mockReturnValueOnce(lookup.promise);
      clock += sleeps[0].ms;
      sleeps[0].wake();
      await settle();
      const tapped = controller.checkAgain();
      expect(states.at(-1)).toEqual({ status: 'checking', operation: 'discover' });
      lookup.reject(new TypeError('Network request failed'));
      await tapped;

      expect(states.at(-1)).toEqual({ status: 'offline' });
      expect(sleeps).toHaveLength(2);
      controller.cancel();
    });

    it('leaves the day alone until tomorrow after eight refusals, also on a return', async () => {
      const { sleeps, submitGenerationJob, overrides } = refusing();
      clock = new Date(2026, 6, 13, 1).getTime();
      const { controller } = setup(overrides);
      await controller.start();
      for (let i = 0; i < 7; i += 1) {
        clock += sleeps[i].ms;
        sleeps[i].wake();
        await settle();
      }
      expect(submitGenerationJob).toHaveBeenCalledTimes(8);

      clock += 3 * 60 * MINUTE;
      await controller.start();
      expect(submitGenerationJob).toHaveBeenCalledTimes(8);
      const next = sleeps[sleeps.length - 1];
      expect(new Date(clock + next.ms)).toEqual(new Date(2026, 6, 14));

      await controller.checkAgain();
      expect(submitGenerationJob).toHaveBeenCalledTimes(9);

      clock = new Date(2026, 6, 14).getTime();
      sleeps[sleeps.length - 1].wake();
      await settle();
      expect(submitGenerationJob).toHaveBeenCalledTimes(10);
      controller.cancel();
    });

    it.each(['ahead_of_reading', 'profile_not_synced'] as const)('asks on every return after %s', async (reason) => {
      const { submitGenerationJob, overrides } = refusing(reason);
      const { controller } = setup(overrides);
      await controller.start();
      await controller.start();

      expect(submitGenerationJob).toHaveBeenCalledTimes(2);
      controller.cancel();
    });

    it('does not check later once the page is gone or the phone is offline', async () => {
      const { sleeps, overrides } = refusing();
      const { controller, dependencies } = setup(overrides);
      await controller.start();
      await controller.setOnline(false);
      clock += sleeps[0].ms;
      sleeps[0].wake();
      await settle();

      expect(dependencies.findDayJob).toHaveBeenCalledTimes(1);
      controller.cancel();
    });
  });

  it.each(['SERIES_ARCHIVED', 'SERIES_NOT_ACTIVE'])(
    'reports %s as a read-only series block, not connection loss',
    async (code) => {
      const { controller, states } = setup({
        submitGenerationJob: jest.fn(async () => {
          throw new ApiError('Series mutation refused.', 409, code);
        }),
      });

      await controller.start();

      expect(states.at(-1)).toEqual({ status: 'blocked', reason: 'series-read-only' });
      expect(states).not.toContainEqual(expect.objectContaining({ status: 'offline' }));
    },
  );

  it('reports an HTTP service response separately from connection loss', async () => {
    const { controller, states } = setup({
      submitGenerationJob: jest.fn(async () => {
        throw new ApiError('Service unavailable.', 503, 'UNAVAILABLE');
      }),
    });

    await controller.start();

    expect(states.at(-1)).toEqual({ status: 'service-error' });
    expect(states).not.toContainEqual(expect.objectContaining({ status: 'offline' }));
  });

  it.each(['pending', 'processing'] as const)(
    'keeps a slow %s job active without submitting another job',
    async (status) => {
      const { controller, dependencies, states } = setup({
        findDayJob: jest.fn(async () => job({ status, createdAt: '2026-09-08T11:55:00.000Z' })),
      });

      await controller.start();

      expect(states.at(-1)).toMatchObject({ status: 'slow', jobId: 'job-1' });
      expect(dependencies.sleep).toHaveBeenCalledTimes(1);
      expect(dependencies.submitGenerationJob).not.toHaveBeenCalled();
      controller.cancel();
    },
  );

  it('keeps a read-only slow batched job active without demanding it', async () => {
    const states: DailyGenerationRecoveryState[] = [];
    const submitGenerationJob = jest.fn(async () => ({
      jobId: 'job-1',
      status: 'pending' as const,
    }));
    const dependencies: DailyGenerationRecoveryDependencies = {
      findDayJob: jest.fn(async () => job({
        status: 'batched',
        createdAt: '2026-09-08T11:55:00.000Z',
      })),
      submitGenerationJob,
      pollJobStatus: jest.fn(async () => job({ status: 'batched' })),
      retryJob: jest.fn(async () => ({ jobId: 'job-1', status: 'pending' })),
      recoverCompletedGenerationResult: jest.fn(async () => null),
      sleep: jest.fn(() => new Promise(() => undefined)),
      now: () => new Date('2026-09-08T12:00:00.000Z').getTime(),
      isSessionCurrent: () => true,
      peekSyncOutbox: jest.fn(() => []),
      drainSyncChange: jest.fn(async () => undefined),
      requeueLocalRead: jest.fn(() => undefined),
    };
    const controller = createDailyGenerationRecovery({
      devotionalId: 'devo-1',
      dayNumber: 2,
      session: 7,
      canMutate: false,
      dependencies,
      onDay: jest.fn(),
      onState: (state) => states.push(state),
    });

    await controller.start();

    expect(states.at(-1)).toMatchObject({ status: 'slow', jobId: 'job-1' });
    expect(submitGenerationJob).not.toHaveBeenCalled();
    controller.cancel();
  });

  it('reclaims an allowed batched job once and polls the same job', async () => {
    const { controller, dependencies } = setup({
      findDayJob: jest.fn(async () => job({ status: 'batched' })),
      submitGenerationJob: jest.fn(async () => ({ jobId: 'job-1', status: 'pending' as const })),
      pollJobStatus: jest.fn(async () => job({ status: 'processing' })),
    });

    await controller.start();

    expect(dependencies.submitGenerationJob).toHaveBeenCalledTimes(1);
    expect(dependencies.pollJobStatus).toHaveBeenCalledWith('job-1', 7);
    controller.cancel();
  });

  it('applies a completed terminal race returned while reclaiming a batched job', async () => {
    const { controller, dependencies, onDay, states } = setup({
      findDayJob: jest.fn(async () => job({ status: 'batched' })),
      submitGenerationJob: jest.fn(async () => {
        throw new ApiError('Already generated', 409, 'ALREADY_GENERATED', 'job-1');
      }),
      pollJobStatus: jest.fn(async () => job({
        status: 'complete',
        result: { devotionalDay: generatedDay(), devotionalId: 'devo-1' },
      })),
    });

    await controller.start();

    expect(dependencies.pollJobStatus).toHaveBeenCalledWith('job-1', 7);
    expect(onDay).toHaveBeenCalledTimes(1);
    expect(states.at(-1)?.status).toBe('complete');
  });

  it('keeps a failed terminal race on the same job retry path', async () => {
    const { controller, dependencies, states } = setup({
      findDayJob: jest.fn(async () => job({ status: 'batched' })),
      submitGenerationJob: jest.fn(async () => {
        throw new ApiError('Job failed', 409, 'JOB_FAILED', 'job-1');
      }),
      pollJobStatus: jest.fn(async () => job({ status: 'failed', canRetry: true })),
    });

    await controller.start();
    await controller.retry();

    expect(states).toContainEqual(expect.objectContaining({ status: 'failed', jobId: 'job-1' }));
    expect(dependencies.retryJob).toHaveBeenCalledWith('job-1', 7);
    expect(dependencies.submitGenerationJob).toHaveBeenCalledTimes(1);
    controller.cancel();
  });

  it('does not repeat an ambiguous batched demand or submit a replacement', async () => {
    const { controller, dependencies, states } = setup({
      findDayJob: jest.fn(async () => job({ status: 'batched' })),
      submitGenerationJob: jest.fn(async () => { throw new Error('request timed out'); }),
    });

    await controller.start();
    await controller.checkAgain();

    expect(dependencies.submitGenerationJob).toHaveBeenCalledTimes(1);
    expect(states).toContainEqual(expect.objectContaining({ status: 'offline', jobId: 'job-1' }));
    controller.cancel();
  });

  it('deduplicates batched demand across Today and reading in one session', async () => {
    const demand = deferred<{ jobId: string; status: 'pending' }>();
    const submitGenerationJob = jest.fn(() => demand.promise);
    const first = setup({
      findDayJob: jest.fn(async () => job({ status: 'batched' })),
      submitGenerationJob,
    });
    const second = setup({
      findDayJob: jest.fn(async () => job({ status: 'batched' })),
      submitGenerationJob,
    });

    const firstStart = first.controller.start();
    const secondStart = second.controller.start();
    await Promise.resolve();
    await Promise.resolve();
    expect(submitGenerationJob).toHaveBeenCalledTimes(1);
    demand.resolve({ jobId: 'job-1', status: 'pending' });
    await Promise.all([firstStart, secondStart]);
    first.controller.cancel();
    second.controller.cancel();
  });

  it('deduplicates rapid retries and retries the failed job instead of submitting', async () => {
    const retryResponse = deferred<{ jobId: string; status: string }>();
    const retryJob = jest.fn(() => retryResponse.promise);
    const { controller, dependencies } = setup({
      findDayJob: jest.fn(async () => job({ status: 'failed', canRetry: true })),
      retryJob,
    });
    await controller.start();

    const first = controller.retry();
    const second = controller.retry();
    expect(retryJob).toHaveBeenCalledTimes(1);
    retryResponse.resolve({ jobId: 'job-1', status: 'pending' });
    await Promise.all([first, second]);

    expect(dependencies.submitGenerationJob).not.toHaveBeenCalled();
  });

  it('does not reuse a retry promise across generation sessions', async () => {
    const firstRetry = deferred<{ jobId: string; status: string }>();
    const retryJob = jest.fn()
      .mockImplementationOnce(() => firstRetry.promise)
      .mockResolvedValueOnce({ jobId: 'job-1', status: 'pending' });
    const dependencies: DailyGenerationRecoveryDependencies = {
      findDayJob: jest.fn(async () => job({ status: 'failed', canRetry: true })),
      submitGenerationJob: jest.fn(async () => ({ jobId: 'job-new', status: 'pending' as const, devotionalId: 'devo-1' })),
      pollJobStatus: jest.fn(async () => job()),
      retryJob,
      recoverCompletedGenerationResult: jest.fn(async () => null),
      sleep: jest.fn(() => new Promise(() => undefined)),
      now: () => Date.now(),
      isSessionCurrent: () => true,
      peekSyncOutbox: jest.fn(() => []),
      drainSyncChange: jest.fn(async () => undefined),
      requeueLocalRead: jest.fn(() => undefined),
    };
    const makeController = (session: number) => createDailyGenerationRecovery({
      devotionalId: 'devo-1',
      dayNumber: 2,
      session,
      canMutate: true,
      dependencies,
      onDay: jest.fn(),
      onState: jest.fn(),
    });
    const oldSession = makeController(7);
    const newSession = makeController(8);
    await oldSession.start();
    await newSession.start();

    const oldRetry = oldSession.retry();
    await newSession.retry();

    expect(retryJob).toHaveBeenCalledTimes(2);
    expect(retryJob).toHaveBeenNthCalledWith(1, 'job-1', 7);
    expect(retryJob).toHaveBeenNthCalledWith(2, 'job-1', 8);
    firstRetry.resolve({ jobId: 'job-1', status: 'pending' });
    await oldRetry;
    oldSession.cancel();
    newSession.cancel();
  });

  it('does not retry or submit when the failed job exhausted its manual retry budget', async () => {
    const { controller, dependencies, states } = setup({
      findDayJob: jest.fn(async () => job({ status: 'failed', canRetry: false })),
    });
    await controller.start();

    await controller.retry();

    expect(states.at(-1)).toMatchObject({ status: 'failed', canRetry: false });
    expect(dependencies.retryJob).not.toHaveBeenCalled();
    expect(dependencies.submitGenerationJob).not.toHaveBeenCalled();
  });

  it.each(['SERIES_ARCHIVED', 'SERIES_NOT_ACTIVE'])('honors %s on retry without looking up the same failed job', async (code) => {
    const { controller, dependencies, states } = setup({
      findDayJob: jest.fn(async () => job({ status: 'failed', canRetry: true })),
      retryJob: jest.fn(async () => { throw new ApiError('Series is read-only', 409, code); }),
    });
    await controller.start();
    await controller.retry();
    await controller.retry();

    expect(states.at(-1)).toEqual({ status: 'blocked', reason: 'series-read-only' });
    expect(dependencies.findDayJob).toHaveBeenCalledTimes(1);
    expect(dependencies.retryJob).toHaveBeenCalledTimes(1);
    expect(dependencies.submitGenerationJob).not.toHaveBeenCalled();
  });

  it.each(['SERIES_ARCHIVED', 'SERIES_NOT_ACTIVE'])('keeps %s read-only during checks and remounts but still delivers the exact missing day', async (code) => {
    const findDayJob = jest.fn().mockResolvedValue(null);
    const submitGenerationJob = jest.fn().mockRejectedValue(new ApiError('Read-only', 409, code));
    const first = setup({ findDayJob, submitGenerationJob });
    await first.controller.start();
    await first.controller.checkAgain();
    await first.controller.setOnline(false);
    await first.controller.setOnline(true);
    expect(first.states.at(-1)).toEqual({ status: 'blocked', reason: 'series-read-only' });
    first.controller.cancel();

    const next = setup({ findDayJob, submitGenerationJob });
    await next.controller.start();
    expect(next.states.at(-1)).toEqual({ status: 'blocked', reason: 'series-read-only' });
    findDayJob.mockResolvedValueOnce(job({ status: 'batched' }));
    await next.controller.checkAgain();
    findDayJob.mockResolvedValueOnce(job({ status: 'failed', canRetry: true }));
    await next.controller.checkAgain();
    await next.controller.retry();
    expect(next.states.at(-1)).toEqual({ status: 'blocked', reason: 'series-read-only' });
    expect(next.dependencies.retryJob).not.toHaveBeenCalled();
    expect(submitGenerationJob).toHaveBeenCalledTimes(1);

    findDayJob.mockResolvedValueOnce({ ...completedJob(), dayNumber: 3 });
    await next.controller.checkAgain();
    expect(next.onDay).not.toHaveBeenCalled();
    findDayJob.mockResolvedValueOnce(completedJob());
    await next.controller.checkAgain();
    expect(next.onDay).toHaveBeenCalledWith('devo-1', expect.objectContaining({ id: 'day-devo-1-2' }));
    expect(next.states.at(-1)?.status).toBe('complete');
  });

  it('rechecks mutation rights on a retry offered before a sibling watch learned the series is read-only', async () => {
    const findDayJob = jest.fn(async () => job({ status: 'failed', canRetry: true }));
    const retryJob = jest.fn().mockRejectedValue(new ApiError('Paused', 409, 'SERIES_NOT_ACTIVE'));
    const first = setup({ findDayJob, retryJob });
    const second = setup({ findDayJob, retryJob });
    await first.controller.start();
    await second.controller.start();
    await first.controller.retry();
    await second.controller.retry();
    expect(retryJob).toHaveBeenCalledTimes(1);
    expect(second.states.at(-1)).toEqual({ status: 'blocked', reason: 'series-read-only' });
  });

  it('does not promote a refused batched job or let a conflict ID override the series verdict', async () => {
    const findDayJob = jest.fn().mockResolvedValueOnce(job({ status: 'batched' }))
      .mockResolvedValue(job({ jobId: 'different-batch', status: 'batched' }));
    const { controller, dependencies, states } = setup({
      findDayJob,
      submitGenerationJob: jest.fn().mockRejectedValue(new ApiError('Paused', 409, 'SERIES_ARCHIVED', 'conflict')),
    });
    await controller.start();
    expect(states.at(-1)).toEqual({ status: 'blocked', reason: 'series-read-only' });
    await controller.checkAgain();
    expect(dependencies.submitGenerationJob).toHaveBeenCalledTimes(1);
    expect(dependencies.pollJobStatus).not.toHaveBeenCalled();
  });

  it('a refusal survives leaving Today without changing any other series, session or paused continuation', async () => {
    const session = captureSyncSession();
    const pending = deferred<never>();
    const today = setup({ submitGenerationJob: jest.fn(() => pending.promise) }, session);
    const start = today.controller.start();
    await settle();
    today.controller.cancel();
    pending.reject(new ApiError('Paused', 409, 'SERIES_NOT_ACTIVE'));
    await start;
    expect(today.states.at(-1)?.status).toBe('checking');

    const next = setup({}, session);
    const paused = jest.fn();
    const watch = (devotionalId: string, canMutate: boolean) => createDailyGenerationRecovery({
      devotionalId, dayNumber: 2, session, canMutate, dependencies: next.dependencies, onDay: next.onDay, onState: paused,
    });
    await watch('devo-1', false).start();
    expect(paused).toHaveBeenLastCalledWith({ status: 'blocked', reason: 'series-read-only', discovered: true });
    expect(hasDailyGenerationReadOnlyVerdict(session, 'devo-1')).toBe(true);
    expect(hasDailyGenerationReadOnlyVerdict(session, 'another-series')).toBe(false);
    expect(hasDailyGenerationReadOnlyVerdict(session + 1, 'devo-1')).toBe(false);
    acknowledgeDailyGenerationResume(session, 'another-series');
    await next.controller.start();
    expect(next.states.at(-1)).toEqual({ status: 'blocked', reason: 'series-read-only' });
    expect(next.dependencies.submitGenerationJob).not.toHaveBeenCalled();
    await watch('another-series', true).start();
    expect(next.dependencies.submitGenerationJob).toHaveBeenCalledTimes(1);
    const otherSession = setup({}, session + 1);
    await otherSession.controller.start();
    expect(otherSession.dependencies.submitGenerationJob).toHaveBeenCalledTimes(1);

    acknowledgeDailyGenerationResume(session, 'devo-1');
    expect(hasDailyGenerationReadOnlyVerdict(session, 'devo-1')).toBe(false);
    const resumed = setup({}, session);
    await resumed.controller.start();
    expect(resumed.dependencies.submitGenerationJob).toHaveBeenCalledTimes(1);
    expect(resumed.states.at(-1)?.status).toBe('running');
  });

  it('keeps a locally paused reader read-only without treating a job as absence, then delivers the exact fulfilled day', async () => {
    const session = captureSyncSession();
    const first = setup({ submitGenerationJob: jest.fn().mockRejectedValue(new ApiError('Paused', 409, 'SERIES_ARCHIVED')) }, session);
    await first.controller.start();
    const onState = jest.fn();
    const onDay = jest.fn();
    const findDayJob = jest.fn()
      .mockResolvedValueOnce(job({ status: 'failed', dayNumber: 3, canRetry: true }))
      .mockResolvedValueOnce(job({ status: 'complete', dayNumber: 3, result: { devotionalId: 'devo-1', devotionalDay: generatedDay(3) } }));
    const reader = createDailyGenerationRecovery({
      devotionalId: 'devo-1', dayNumber: 3, session, canMutate: false, onState, onDay,
      dependencies: { ...first.dependencies, findDayJob },
    });
    await reader.start();
    expect(onState).toHaveBeenLastCalledWith({ status: 'blocked', reason: 'series-read-only' });
    await reader.checkAgain();
    expect(onDay).toHaveBeenCalledWith('devo-1', expect.objectContaining({ id: 'day-devo-1-3' }));
    expect(first.dependencies.submitGenerationJob).toHaveBeenCalledTimes(1);
    expect(first.dependencies.retryJob).not.toHaveBeenCalled();
  });

  it('only a fresh unambiguous server winner on an explicit check can release a cross-device refusal', async () => {
    const session = captureSyncSession();
    const first = setup({ submitGenerationJob: jest.fn().mockRejectedValue(new ApiError('Paused', 409, 'SERIES_NOT_ACTIVE')) }, session);
    await first.controller.start();
    const clock = (ms: number) => new Date(NOW + ms).toISOString();
    const winner = { id: 'devo-1', generationMode: 'progressive' as const, archivedAt: null, archivedStateAt: clock(2_000) };
    const response = { devotional: winner, canonicalSeries: [winner], timestamp: clock(3_000) };
    const stale = { ...winner, archivedStateAt: clock(0) };
    const future = { ...winner, archivedStateAt: clock(4_100) };
    const archived = { ...winner, archivedAt: clock(1_500) };
    const wall = jest.spyOn(Date, 'now').mockReturnValue(NOW + 4_000);
    try {
      for (const rejected of [
        { ...response, seriesDeleted: true },
        { ...response, devotional: undefined },
        { ...response, canonicalSeries: undefined },
        { ...response, canonicalSeries: [] },
        { ...response, devotional: archived, canonicalSeries: [archived] },
        { ...response, devotional: future, canonicalSeries: [future], timestamp: clock(4_200) },
        { ...response, canonicalSeries: [winner, { ...winner, id: 'other' }] },
        { ...response, canonicalSeries: [winner, { ...winner, id: 'newer', archivedStateAt: clock(2_100) }] },
        { ...response, canonicalSeries: [winner, winner] },
        { ...response, canonicalSeries: [stale] },
        { ...response, devotional: stale, canonicalSeries: [stale] },
        { ...response, timestamp: clock(1_000) },
        { ...response, timestamp: clock(7_000) },
        { ...response, timestamp: 'unknown' },
      ]) {
        expect(acknowledgeVerifiedDailyGenerationResume(session, 'devo-1', rejected)).toBe(false);
      }
      expect(acknowledgeVerifiedDailyGenerationResume(session + 1, 'devo-1', response)).toBe(false);
      expect(acknowledgeVerifiedDailyGenerationResume(session, 'other', response)).toBe(false);
      expect(hasDailyGenerationReadOnlyVerdict(session, 'devo-1')).toBe(true);
      expect(acknowledgeVerifiedDailyGenerationResume(session, 'devo-1', response)).toBe(true);
      expect(acknowledgeVerifiedDailyGenerationResume(session, 'devo-1', response)).toBe(false);
      expect(hasDailyGenerationReadOnlyVerdict(session, 'devo-1')).toBe(false);
      expect(first.dependencies.submitGenerationJob).toHaveBeenCalledTimes(1);
      const today = setup({}, session);
      await today.controller.start();
      expect(today.dependencies.submitGenerationJob).toHaveBeenCalledTimes(1);
    } finally {
      wall.mockRestore();
    }
  });

  it.each(['submit', 'retry', 'demand'])('orders a delayed %s refusal by the original request, not its arrival', async (path) => {
    const session = captureSyncSession();
    let time = NOW + 2_000;
    const pending = deferred<never>();
    const findDayJob = jest.fn(async () => path === 'submit' ? null : job({ status: path === 'retry' ? 'failed' : 'batched' }));
    const run = async ({ controller }: ReturnType<typeof setup>) => {
      await controller.start();
      if (path === 'retry') await controller.retry();
    };
    const first = setup({
      now: () => time, findDayJob,
      retryJob: jest.fn(() => pending.promise),
      submitGenerationJob: jest.fn(() => pending.promise),
    }, session);
    const started = run(first);
    await settle();
    expect(path === 'retry' ? first.dependencies.retryJob : first.dependencies.submitGenerationJob).toHaveBeenCalledTimes(1);

    // Server refuses at t2, another device resumes at t3. A second listener
    // joining the same job at t4 must not move its original issue time.
    time = NOW + 4_000;
    const sibling = setup({ now: () => time, findDayJob }, session);
    const joined = run(sibling);
    await settle();
    time = NOW + 5_000;
    pending.reject(new ApiError('Paused', 409, 'SERIES_ARCHIVED'));
    await Promise.all([started, joined]);
    expect(hasDailyGenerationReadOnlyVerdict(session, 'devo-1')).toBe(true);
    expect(first.states.at(-1)).toMatchObject({ status: 'blocked', reason: 'series-read-only' });

    const wall = jest.spyOn(Date, 'now').mockReturnValue(NOW + 10_000);
    try {
      expect(acknowledgeVerifiedDailyGenerationResume(session, 'devo-1', activationProof(2_000))).toBe(false);
      expect(acknowledgeVerifiedDailyGenerationResume(session, 'devo-1', activationProof(3_000, 5_000))).toBe(false);
      expect(acknowledgeVerifiedDailyGenerationResume(session, 'devo-1', activationProof(3_000, 11_000))).toBe(false);
      expect(hasDailyGenerationReadOnlyVerdict(session, 'devo-1')).toBe(true);
      expect(acknowledgeVerifiedDailyGenerationResume(session, 'devo-1', activationProof(3_000))).toBe(true);
      expect(hasDailyGenerationReadOnlyVerdict(session, 'devo-1')).toBe(false);
      expect(sibling.dependencies.submitGenerationJob).not.toHaveBeenCalled();
      expect(sibling.dependencies.retryJob).not.toHaveBeenCalled();
      expect(first.dependencies.submitGenerationJob).toHaveBeenCalledTimes(path === 'retry' ? 0 : 1);
      expect(first.dependencies.retryJob).toHaveBeenCalledTimes(path === 'retry' ? 1 : 0);
    } finally {
      wall.mockRestore();
    }
  });

  it('keeps the newest refused request across days and retires late callbacks after verified activation', async () => {
    const session = captureSyncSession();
    let time = NOW + 1_000;
    const submit = (dayNumber: number) => {
      const pending = deferred<never>();
      const { controller } = setup({ now: () => time, submitGenerationJob: jest.fn(() => pending.promise) }, session, dayNumber);
      return { pending, started: controller.start() };
    };
    const oldest = submit(2);
    await settle();
    time = NOW + 2_000;
    const earlier = submit(3);
    await settle();
    time = NOW + 4_000;
    const newer = submit(4);
    await settle();
    time = NOW + 5_000;
    newer.pending.reject(new ApiError('Not active', 409, 'SERIES_NOT_ACTIVE'));
    await newer.started;
    time = NOW + 6_000;
    earlier.pending.reject(new ApiError('Paused', 409, 'SERIES_ARCHIVED'));
    await earlier.started;

    const wall = jest.spyOn(Date, 'now').mockReturnValue(NOW + 10_000);
    try {
      expect(acknowledgeVerifiedDailyGenerationResume(session, 'devo-1', activationProof(3_000))).toBe(false);
      expect(acknowledgeVerifiedDailyGenerationResume(session, 'devo-1', activationProof(5_000))).toBe(true);
      oldest.pending.reject(new ApiError('Paused', 409, 'SERIES_ARCHIVED'));
      await oldest.started;
      expect(hasDailyGenerationReadOnlyVerdict(session, 'devo-1')).toBe(false);
    } finally {
      wall.mockRestore();
    }
  });

  it('a verified resume cannot inherit a stale submit flight or its late refusal', async () => {
    const session = captureSyncSession();
    const pending = deferred<never>();
    const old = setup({ submitGenerationJob: jest.fn(() => pending.promise) }, session);
    const start = old.controller.start();
    await settle();
    acknowledgeDailyGenerationResume(session, 'devo-1');
    const next = setup({}, session);
    const restarted = next.controller.start();
    await settle();
    pending.reject(new ApiError('Paused', 409, 'SERIES_ARCHIVED'));
    await Promise.all([start, restarted]);
    expect(next.dependencies.submitGenerationJob).toHaveBeenCalledTimes(1);
    expect(next.states.at(-1)?.status).toBe('running');
    expect(old.states.at(-1)?.status).toBe('checking');
    const active = setup({ findDayJob: jest.fn(async () => job({ status: 'failed', canRetry: true })) }, session);
    await active.controller.start();
    expect(active.states.at(-1)).toMatchObject({ status: 'failed', canRetry: true });
  });

  it('treats an ambiguous retry transport failure as connection loss without submitting', async () => {
    const { controller, dependencies, states } = setup({
      findDayJob: jest.fn(async () => job({ status: 'failed', canRetry: true })),
      retryJob: jest.fn(async () => { throw new Error('request timed out'); }),
    });
    await controller.start();

    await controller.retry();

    expect(states.at(-1)).toMatchObject({ status: 'offline', jobId: 'job-1' });
    expect(dependencies.retryJob).toHaveBeenCalledTimes(1);
    expect(dependencies.submitGenerationJob).not.toHaveBeenCalled();
  });

  it('rediscovers an existing active job on a later focus check without submitting', async () => {
    const findDayJob = jest.fn(async () => job());
    const { controller, dependencies } = setup({ findDayJob });

    await controller.start();
    await controller.checkAgain();

    expect(findDayJob).toHaveBeenCalledTimes(2);
    expect(dependencies.submitGenerationJob).not.toHaveBeenCalled();
    controller.cancel();
  });

  it('deduplicates submission when Today and reading discover no job together', async () => {
    const submission = deferred<{ jobId: string; status: 'pending'; devotionalId: string }>();
    const submitGenerationJob = jest.fn(() => submission.promise);
    const first = setup({ submitGenerationJob });
    const second = setup({ submitGenerationJob });

    const firstStart = first.controller.start();
    const secondStart = second.controller.start();
    await Promise.resolve();
    expect(submitGenerationJob).toHaveBeenCalledTimes(1);

    submission.resolve({ jobId: 'job-new', status: 'pending', devotionalId: 'devo-1' });
    await Promise.all([firstStart, secondStart]);
    first.controller.cancel();
    second.controller.cancel();
  });

  it('adopts and applies the completed job returned by a current-session submit conflict', async () => {
    const completed = job({
      jobId: 'job-existing',
      status: 'complete',
      result: { devotionalDay: generatedDay(), devotionalId: 'devo-1' },
    });
    const { controller, dependencies, onDay, states } = setup({
      submitGenerationJob: jest.fn(async () => {
        throw new ApiError('Already generated', 409, 'ALREADY_GENERATED', 'job-existing');
      }),
      pollJobStatus: jest.fn(async () => completed),
    });

    await controller.start();

    expect(dependencies.pollJobStatus).toHaveBeenCalledWith('job-existing', 7);
    expect(onDay).toHaveBeenCalledWith('devo-1', expect.objectContaining({ dayNumber: 2 }));
    expect(states.at(-1)?.status).toBe('complete');
  });

  it('does not apply a submit-conflict result after its generation session is invalidated', async () => {
    const response = deferred<GenerationJobResponse>();
    let sessionCurrent = true;
    const { controller, states, onDay } = setup({
      submitGenerationJob: jest.fn(async () => {
        throw new ApiError('Already generated', 409, 'ALREADY_GENERATED', 'job-existing');
      }),
      pollJobStatus: jest.fn(() => response.promise),
      isSessionCurrent: () => sessionCurrent,
    });

    const started = controller.start();
    await Promise.resolve();
    await Promise.resolve();
    sessionCurrent = false;
    response.resolve(job({
      jobId: 'job-existing',
      status: 'complete',
      result: { devotionalDay: generatedDay(), devotionalId: 'devo-1' },
    }));
    await started;

    expect(onDay).not.toHaveBeenCalled();
    expect(states.map((state) => state.status)).toEqual(['checking']);
  });

  it('rejects a completed job for a different day instead of applying it', async () => {
    const { controller, states, onDay } = setup({
      findDayJob: jest.fn(async () => job({
        dayNumber: 3,
        status: 'complete',
        result: { devotionalDay: generatedDay(3), devotionalId: 'devo-1' },
      })),
    });

    await controller.start();

    expect(onDay).not.toHaveBeenCalled();
    expect(states.at(-1)).toMatchObject({ status: 'failed', canRetry: false });
  });

  it('preserves and rejects mismatched identity returned while polling a known job', async () => {
    const first = setup({
      findDayJob: jest.fn(async () => null),
      submitGenerationJob: jest.fn(async () => ({ jobId: 'job-known', status: 'pending' as const, devotionalId: 'devo-1' })),
    });
    await first.controller.start();
    first.controller.cancel();

    const second = setup({
      findDayJob: jest.fn(async () => null),
      pollJobStatus: jest.fn(async () => job({ jobId: 'job-known', devotionalId: 'devo-other', dayNumber: 9 })),
    });
    await second.controller.start();

    expect(second.onDay).not.toHaveBeenCalled();
    expect(second.states.at(-1)).toMatchObject({ status: 'failed', failureKind: 'invalid-result' });
    expect(second.dependencies.submitGenerationJob).not.toHaveBeenCalled();
  });

  it('does not publish state or content after the generation session changes', async () => {
    const response = deferred<GenerationJobResponse | null>();
    let sessionCurrent = true;
    const { controller, states, onDay } = setup({
      findDayJob: jest.fn(() => response.promise),
      isSessionCurrent: () => sessionCurrent,
    });

    const started = controller.start();
    sessionCurrent = false;
    response.resolve(job({
      status: 'complete',
      result: { devotionalDay: generatedDay(), devotionalId: 'devo-1' },
    }));
    await started;

    expect(onDay).not.toHaveBeenCalled();
    expect(states.map((state) => state.status)).toEqual(['checking']);
  });
});

describe('daily generation recovery after a failed status request', () => {
  beforeEach(() => {
    resetDailyGenerationRecoveryForTesting();
  });

  it.each([
    ['a client timeout', new Error('Aborted')],
    ['a 502 during a deploy', new ApiError('Bad gateway', 502, 'POLL_FAILED')],
  ])('keeps polling a running day after %s', async (_label, failure) => {
    const pollJobStatus = jest.fn()
      .mockRejectedValueOnce(failure)
      .mockResolvedValue(completedJob());
    const { controller, states, onDay } = setup({
      findDayJob: jest.fn(async () => job({ status: 'processing' })),
      pollJobStatus,
      sleep: jest.fn(async () => undefined),
    });

    await controller.start();
    await settle();

    expect(pollJobStatus).toHaveBeenCalledTimes(2);
    expect(onDay).toHaveBeenCalledTimes(1);
    expect(states.map((state) => state.status)).toEqual(['checking', 'running', 'complete']);
  });

  it('backs off between failed polls and reports the outage only after three in a row', async () => {
    const outage = new Error('Network request failed');
    const pollJobStatus = jest.fn()
      .mockRejectedValueOnce(outage)
      .mockRejectedValueOnce(outage)
      .mockRejectedValueOnce(outage)
      .mockResolvedValue(completedJob());
    const sleep = jest.fn(async (_ms: number) => undefined);
    const { controller, states, onDay } = setup({
      findDayJob: jest.fn(async () => job({ status: 'processing' })),
      pollJobStatus,
      sleep,
    });

    await controller.start();
    await settle();

    expect(sleep.mock.calls.map(([ms]) => ms)).toEqual([15_000, 30_000, 60_000, 60_000]);
    expect(states.map((state) => state.status)).toEqual(['checking', 'running', 'offline', 'complete']);
    expect(onDay).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['a job-gone 404', new ApiError('Not found', 404, 'NOT_FOUND')],
    ['a read-budget 429', new ApiError('Rate limited', 429, 'RATE_LIMITED')],
  ])('stops polling on %s after a transient failure', async (_label, verdict) => {
    const pollJobStatus = jest.fn()
      .mockRejectedValueOnce(new ApiError('Bad gateway', 502, 'POLL_FAILED'))
      .mockRejectedValueOnce(verdict)
      .mockResolvedValue(completedJob());
    const { controller, states, onDay } = setup({
      findDayJob: jest.fn(async () => job({ status: 'processing' })),
      pollJobStatus,
      sleep: jest.fn(async () => undefined),
    });

    await controller.start();
    await settle();

    expect(pollJobStatus).toHaveBeenCalledTimes(2);
    expect(states.at(-1)).toEqual({ status: 'service-error', jobId: 'job-1' });
    expect(onDay).not.toHaveBeenCalled();
  });

  it('ignores a failed poll from a loop that a newer check replaced', async () => {
    const stalePoll = deferred<GenerationJobResponse>();
    const pollJobStatus = jest.fn().mockImplementationOnce(() => stalePoll.promise);
    let sleeps = 0;
    const sleep = jest.fn(() => (sleeps++ === 0 ? Promise.resolve() : new Promise<void>(() => undefined)));
    const { controller, states } = setup({
      findDayJob: jest.fn(async () => job({ status: 'processing' })),
      pollJobStatus,
      sleep,
    });

    await controller.start();
    await settle();
    expect(pollJobStatus).toHaveBeenCalledTimes(1);
    await controller.checkAgain();
    stalePoll.reject(new Error('Aborted'));
    await settle();

    expect(states.at(-1)).toMatchObject({ status: 'running', jobId: 'job-1' });
    expect(states.map((state) => state.status)).not.toContain('offline');
    controller.cancel();
  });
});

describe('daily generation recovery when the server is waiting on the last read', () => {
  beforeEach(() => {
    resetDailyGenerationRecoveryForTesting();
  });

  async function cancelPendingDayThree(session: number) {
    const pending = deferred<never>();
    const previous = setup({ submitGenerationJob: jest.fn(() => pending.promise) }, session, 3);
    const started = previous.controller.start();
    await settle();
    expect(previous.dependencies.submitGenerationJob).toHaveBeenCalledTimes(1);
    previous.controller.cancel();
    return async () => {
      pending.reject(new ApiError('Not active', 409, 'SERIES_NOT_ACTIVE'));
      await started;
      expect(hasDailyGenerationReadOnlyVerdict(session, 'devo-1')).toBe(true);
      expect(previous.states.at(-1)?.status).toBe('checking');
    };
  }

  it.each(['held', 'queued'])('never pushes a %s read after a canceled sibling reports a refusal', async (source) => {
    const session = captureSyncSession();
    const refuse = await cancelPendingDayThree(session);
    const read = queuedRead(3);
    const outbox = source === 'queued' ? [read] : [];
    const pending = deferred<never>();
    const { controller, dependencies, states } = setup({
      peekSyncOutbox: jest.fn(() => outbox),
      requeueLocalRead: jest.fn(() => read),
      submitGenerationJob: jest.fn(() => pending.promise),
    }, session, 4);
    const active = controller.start();
    await settle();
    expect(dependencies.submitGenerationJob).toHaveBeenCalledTimes(1);
    await refuse();
    pending.reject(dayNotReady('ahead_of_reading'));
    await active;

    expect(dependencies.requeueLocalRead).not.toHaveBeenCalled();
    expect(dependencies.drainSyncChange).not.toHaveBeenCalled();
    expect(dependencies.findDayJob).toHaveBeenCalledTimes(1);
    expect(outbox).toEqual(source === 'queued' ? [read] : []);
    expect(states).toEqual([
      { status: 'checking', operation: 'discover' },
      { status: 'blocked', reason: 'series-read-only' },
    ]);
  });

  it.each(['submit', 'demand', 'retry', 'transport', 'service', 'calendar'])(
    'keeps a sibling refusal ahead of a late %s failure or conflict', async (path) => {
      const session = captureSyncSession();
      const refuse = await cancelPendingDayThree(session);
      const pending = deferred<never>();
      const { controller, dependencies, states } = setup({
        findDayJob: jest.fn(async () => path === 'retry' || path === 'demand'
          ? job({ dayNumber: 4, status: path === 'retry' ? 'failed' : 'batched' }) : null),
        submitGenerationJob: jest.fn(() => pending.promise),
        retryJob: jest.fn(() => pending.promise),
      }, session, 4);
      if (path === 'retry') await controller.start();
      const active = path === 'retry' ? controller.retry() : controller.start();
      await settle();
      expect(path === 'retry' ? dependencies.retryJob : dependencies.submitGenerationJob).toHaveBeenCalledTimes(1);
      await refuse();
      const errors: Record<string, Error> = {
        transport: new Error('offline'),
        service: new ApiError('Unavailable', 503, 'UNAVAILABLE'),
        calendar: dayNotReady('ahead_of_calendar'),
      };
      pending.reject(errors[path] ?? new ApiError('Conflict', 409, 'JOB_EXISTS', 'another-job'));
      await active;
      expect(dependencies.pollJobStatus).not.toHaveBeenCalled();
      expect(dependencies.findDayJob).toHaveBeenCalledTimes(1);
      expect(states.at(-1)).toEqual({ status: 'blocked', reason: 'series-read-only' });
    },
  );

  it.each(['accepted', 'timeout', 'error'])('leaves an existing read push alone but stops recovery if refused during it (%s)', async (outcome) => {
    const session = captureSyncSession();
    const refuse = await cancelPendingDayThree(session);
    const read = queuedRead(3);
    const saving = deferred<SyncPushResult | undefined>();
    const { controller, dependencies, states } = setup({
      peekSyncOutbox: jest.fn(() => [read]),
      submitGenerationJob: jest.fn().mockRejectedValue(dayNotReady('ahead_of_reading')),
      drainSyncChange: jest.fn(() => saving.promise),
    }, session, 4);
    const active = controller.start();
    await settle();
    expect(dependencies.drainSyncChange).toHaveBeenCalledWith(read, session, { deadlineAt: NOW + 5_000, canStartFollowUp: expect.any(Function) });
    await refuse();
    if (outcome === 'error') saving.reject(new Error('offline'));
    else saving.resolve(outcome === 'timeout' ? undefined : {
      table: 'devotional_days', id: read.id, status: 'accepted', serverUpdatedAt: new Date(NOW).toISOString(),
    });
    await active;
    expect(dependencies.findDayJob).toHaveBeenCalledTimes(1);
    expect(dependencies.submitGenerationJob).toHaveBeenCalledTimes(1);
    expect(dependencies.peekSyncOutbox).toHaveBeenCalledTimes(1);
    expect(dependencies.drainSyncChange).toHaveBeenCalledTimes(1);
    expect(states.at(-1)).toEqual({ status: 'blocked', reason: 'series-read-only' });
  });

  it('still delivers an exact conflict result already requested before the refusal', async () => {
    const session = captureSyncSession();
    const refuse = await cancelPendingDayThree(session);
    const pending = deferred<GenerationJobResponse>();
    const { controller, dependencies, onDay, states } = setup({
      submitGenerationJob: jest.fn().mockRejectedValue(new ApiError('Conflict', 409, 'JOB_EXISTS', 'job-1')),
      pollJobStatus: jest.fn(() => pending.promise),
    }, session, 4);
    const active = controller.start();
    await settle();
    expect(dependencies.pollJobStatus).toHaveBeenCalledWith('job-1', session);
    await refuse();
    pending.resolve(job({
      dayNumber: 4, status: 'complete', result: { devotionalId: 'devo-1', devotionalDay: generatedDay(4) },
    }));
    await active;
    expect(onDay).toHaveBeenCalledWith('devo-1', expect.objectContaining({ id: 'day-devo-1-4' }));
    expect(states.at(-1)?.status).toBe('complete');
    expect(hasDailyGenerationReadOnlyVerdict(session, 'devo-1')).toBe(true);
    expect(dependencies.drainSyncChange).not.toHaveBeenCalled();
  });

  it.each(['allowed', 'refused', 'retired'])('rechecks permission before following an older outbox drain (%s)', async (scope) => {
    const session = captureSyncSession();
    const older = queuedRead(1, 'another-series');
    const held = queuedRead(3);
    const pending = deferred<Response>();
    const requests: SyncPushChange[][] = [];
    const accepted = (changes: SyncPushChange[]) => ({
      ok: true,
      json: async () => ({ results: changes.map(({ table, id }) => ({
        table, id, status: 'accepted', serverUpdatedAt: new Date(NOW).toISOString(),
      })) }),
    } as Response);
    const fetch = jest.spyOn(globalThis, 'fetch').mockImplementation(async (_url, init) => {
      const { changes } = JSON.parse(init!.body as string);
      requests.push(changes);
      return requests.length === 1 ? pending.promise : accepted(changes);
    });
    resetDrainStateForTesting();
    replaceSyncOutbox([]);
    try {
      const refuse = scope === 'refused' ? await cancelPendingDayThree(session) : null;
      enqueueSyncChanges([older]);
      const firstCycle = drainSyncOutbox();
      await settle();
      expect(requests).toEqual([[older]]);

      // The held read misses the immutable first snapshot. Actual outbox
      // code joins the older cycle and normally starts a second one for it.
      const { controller, dependencies, states } = setup({
        now: Date.now,
        peekSyncOutbox,
        requeueLocalRead: jest.fn(() => { enqueueSyncChanges([held]); return held; }),
        drainSyncChange: jest.fn(drainSyncChange),
        submitGenerationJob: jest.fn().mockRejectedValueOnce(dayNotReady('ahead_of_reading'))
          .mockResolvedValue({ jobId: 'next', status: 'pending', devotionalId: 'devo-1' }),
      }, session, 4);
      const active = controller.start();
      await settle();
      expect(dependencies.drainSyncChange).toHaveBeenCalledTimes(1);
      expect(peekSyncOutbox()).toEqual([older, held]);
      if (refuse) await refuse();
      if (scope === 'retired') acknowledgeDailyGenerationResume(session, 'devo-1');
      pending.resolve(accepted([older]));
      await Promise.all([firstCycle, active]);

      if (scope === 'allowed') {
        expect(states.at(-1)?.status).toBe('running');
        expect(dependencies.submitGenerationJob).toHaveBeenCalledTimes(2);
      } else {
        expect(requests).toEqual([[older]]);
        expect(peekSyncOutbox()).toEqual([held]);
        expect(dependencies.submitGenerationJob).toHaveBeenCalledTimes(1);
        if (refuse) expect(states.at(-1)).toEqual({ status: 'blocked', reason: 'series-read-only' });
        // Normal sync still owns the durable read and can deliver it later.
        await drainSyncOutbox();
      }
      expect(requests).toEqual([[older], [held]]);
      expect(peekSyncOutbox()).toEqual([]);
      controller.cancel();
    } finally {
      pending.resolve(accepted([older]));
      fetch.mockRestore();
      resetDrainStateForTesting();
      replaceSyncOutbox([]);
    }
  });

  it('saves the queued read, then re-checks once and starts the day', async () => {
    const read = queuedRead(1);
    const submitGenerationJob = jest.fn()
      .mockRejectedValueOnce(dayNotReady('ahead_of_reading'))
      .mockResolvedValue({ jobId: 'job-new', status: 'pending', devotionalId: 'devo-1' });
    const drainSyncChange = jest.fn(async () => ({
      table: 'devotional_days' as const,
      id: read.id,
      serverUpdatedAt: '2026-09-08T12:00:01.000Z',
      status: 'accepted' as const,
    }));
    const { controller, dependencies, states } = setup({
      // Only the read of the day before this one gates generation.
      peekSyncOutbox: jest.fn(() => [queuedRead(1, 'devo-other'), queuedRead(2), read]),
      drainSyncChange,
      submitGenerationJob,
    });

    await controller.start();

    expect(drainSyncChange).toHaveBeenCalledTimes(1);
    expect(drainSyncChange).toHaveBeenCalledWith(read, 7, { deadlineAt: NOW + 5_000, canStartFollowUp: expect.any(Function) });
    expect(dependencies.findDayJob).toHaveBeenCalledTimes(2);
    expect(submitGenerationJob).toHaveBeenCalledTimes(2);
    expect(states).toContainEqual({ status: 'blocked', reason: 'read-sync-pending' });
    expect(states.at(-1)).toMatchObject({ status: 'running', jobId: 'job-new' });
    controller.cancel();
  });

  // 2026-10-09: a reader on 1.1.18 lost a day's read to an app kill mid-push.
  // The phone held it, the outbox did not, and every check stopped on the read.
  it('queues again a read this phone holds but never sent, saves it, and starts the day', async () => {
    const held = queuedRead(1);
    const submitGenerationJob = jest.fn()
      .mockRejectedValueOnce(dayNotReady('ahead_of_reading'))
      .mockResolvedValue({ jobId: 'job-new', status: 'pending', devotionalId: 'devo-1' });
    const requeueLocalRead = jest.fn(() => held);
    const drainSyncChange = jest.fn(async () => ({
      table: 'devotional_days' as const,
      id: held.id,
      serverUpdatedAt: '2026-09-08T12:00:01.000Z',
      status: 'accepted' as const,
    }));
    const { controller, states } = setup({ requeueLocalRead, drainSyncChange, submitGenerationJob });

    await controller.start();

    expect(requeueLocalRead).toHaveBeenCalledTimes(1);
    expect(requeueLocalRead).toHaveBeenCalledWith('devo-1', 1);
    expect(drainSyncChange).toHaveBeenCalledWith(held, 7, { deadlineAt: NOW + 5_000, canStartFollowUp: expect.any(Function) });
    expect(submitGenerationJob).toHaveBeenCalledTimes(2);
    expect(states.at(-1)).toMatchObject({ status: 'running', jobId: 'job-new' });
    controller.cancel();
  });

  it('stays blocked once when this phone holds no read of the day before', async () => {
    const submitGenerationJob = jest.fn(async () => { throw dayNotReady('ahead_of_reading'); });
    const requeueLocalRead = jest.fn(() => undefined);
    const { controller, dependencies, states } = setup({ requeueLocalRead, submitGenerationJob });

    await controller.start();

    expect(requeueLocalRead).toHaveBeenCalledTimes(1);
    expect(dependencies.drainSyncChange).not.toHaveBeenCalled();
    expect(submitGenerationJob).toHaveBeenCalledTimes(1);
    expect(states.at(-1)).toEqual({ status: 'blocked', reason: 'read-sync-pending' });
  });

  it.each([
    ['the save times out', undefined],
    ['the server rejects the read', {
      table: 'devotional_days' as const,
      id: 'day-devo-1-1',
      serverUpdatedAt: '2026-09-08T12:00:01.000Z',
      status: 'rejected' as const,
    }],
  ])('stays blocked on the read and submits once per check when %s', async (_label, acknowledgement) => {
    const submitGenerationJob = jest.fn(async () => { throw dayNotReady('ahead_of_reading'); });
    const drainSyncChange = jest.fn(async () => acknowledgement);
    const { controller, states } = setup({
      peekSyncOutbox: jest.fn(() => [queuedRead(1)]),
      drainSyncChange,
      submitGenerationJob,
    });

    await controller.start();

    expect(states.at(-1)).toEqual({ status: 'blocked', reason: 'read-sync-pending' });
    expect(submitGenerationJob).toHaveBeenCalledTimes(1);
    expect(drainSyncChange).toHaveBeenCalledTimes(1);

    await controller.checkAgain();

    expect(states.at(-1)).toEqual({ status: 'blocked', reason: 'read-sync-pending' });
    expect(submitGenerationJob).toHaveBeenCalledTimes(2);
    expect(drainSyncChange).toHaveBeenCalledTimes(2);
  });

  it('keeps a calendar block final, and Check again saves a read the server is waiting on', async () => {
    const submitGenerationJob = jest.fn()
      .mockRejectedValueOnce(dayNotReady('ahead_of_calendar'))
      .mockRejectedValueOnce(dayNotReady('ahead_of_reading'))
      .mockResolvedValue({ jobId: 'job-new', status: 'pending', devotionalId: 'devo-1' });
    const drainSyncChange = jest.fn(async () => ({
      table: 'devotional_days' as const,
      id: 'day-devo-1-1',
      serverUpdatedAt: '2026-09-08T12:00:01.000Z',
      status: 'accepted' as const,
    }));
    const { controller, states } = setup({
      peekSyncOutbox: jest.fn(() => [queuedRead(1)]),
      drainSyncChange,
      submitGenerationJob,
    });

    await controller.start();

    expect(states.at(-1)).toEqual({ status: 'blocked', reason: 'day-not-ready' });
    expect(drainSyncChange).not.toHaveBeenCalled();
    expect(submitGenerationJob).toHaveBeenCalledTimes(1);

    await controller.checkAgain();

    expect(drainSyncChange).toHaveBeenCalledTimes(1);
    expect(submitGenerationJob).toHaveBeenCalledTimes(3);
    expect(states.at(-1)).toMatchObject({ status: 'running', jobId: 'job-new' });
    controller.cancel();
  });

  it('re-checks when the queued read reached the server before the wait began', async () => {
    const peekSyncOutbox = jest.fn()
      .mockReturnValueOnce([queuedRead(1)])
      .mockReturnValue([]);
    const submitGenerationJob = jest.fn()
      .mockRejectedValueOnce(dayNotReady('ahead_of_reading'))
      .mockResolvedValue({ jobId: 'job-new', status: 'pending', devotionalId: 'devo-1' });
    const { controller, states } = setup({ peekSyncOutbox, submitGenerationJob });

    await controller.start();

    expect(submitGenerationJob).toHaveBeenCalledTimes(2);
    expect(states.at(-1)).toMatchObject({ status: 'running', jobId: 'job-new' });
    controller.cancel();
  });
});

describe('daily generation recovery after the retry budget is spent', () => {
  beforeEach(() => {
    resetDailyGenerationRecoveryForTesting();
  });

  it('marks a failed job the server will not retry and finds it again once reopened', async () => {
    const findDayJob = jest.fn()
      .mockResolvedValueOnce(job({ status: 'failed', canRetry: false }))
      .mockResolvedValue(job({ status: 'processing' }));
    const { controller, dependencies, states } = setup({ findDayJob });

    await controller.start();

    expect(states.at(-1)).toEqual({
      status: 'failed',
      jobId: 'job-1',
      canRetry: false,
      failureKind: 'job',
      retriesExhausted: true,
    });

    await controller.checkAgain();

    expect(states.at(-1)).toMatchObject({ status: 'running', jobId: 'job-1' });
    expect(dependencies.retryJob).not.toHaveBeenCalled();
    expect(dependencies.submitGenerationJob).not.toHaveBeenCalled();
    controller.cancel();
  });

  it('rediscovers instead of reporting a service error when the server refuses a retry', async () => {
    const findDayJob = jest.fn()
      .mockResolvedValueOnce(job({ status: 'failed', canRetry: true }))
      .mockResolvedValue(job({ status: 'failed', canRetry: false }));
    const { controller, dependencies, states } = setup({
      findDayJob,
      retryJob: jest.fn(async () => { throw new ApiError('Retry limit reached', 409, 'MAX_RETRIES_EXCEEDED'); }),
    });

    await controller.start();
    await controller.retry();

    expect(findDayJob).toHaveBeenCalledTimes(2);
    expect(states.map((state) => state.status)).not.toContain('service-error');
    expect(states.at(-1)).toMatchObject({ status: 'failed', canRetry: false, retriesExhausted: true });
    expect(dependencies.submitGenerationJob).not.toHaveBeenCalled();
  });
});
