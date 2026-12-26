import React, { useEffect } from 'react';
import { AppState, type AppStateStatus } from 'react-native';

const renderer = require('react-test-renderer');
const { act } = renderer;

const mockFindDayJob = jest.fn();
const mockSubmitGenerationJob = jest.fn();
const mockPollJobStatus = jest.fn();
const mockRetryJob = jest.fn();
const mockOnNetwork = jest.fn();
let mockOnAppState: ((state: AppStateStatus) => void) | null = null;

jest.mock('@react-native-community/netinfo', () => ({
  __esModule: true,
  default: {
    fetch: jest.fn(async () => ({ isConnected: true, isInternetReachable: true })),
    addEventListener: jest.fn((listener: unknown) => {
      mockOnNetwork.mockImplementation(listener as (...args: unknown[]) => unknown);
      return jest.fn();
    }),
  },
}));

jest.mock('@/lib/generation-api', () => ({
  ApiError: class ApiError extends Error {
    constructor(message: string, status: number, code: string, _jobId?: string, reason?: string) {
      super(message);
      Object.assign(this, { status, code, reason });
    }
  },
  findDayJob: (...args: unknown[]) => mockFindDayJob(...args),
  submitGenerationJob: (...args: unknown[]) => mockSubmitGenerationJob(...args),
  pollJobStatus: (...args: unknown[]) => mockPollJobStatus(...args),
  retryJob: (...args: unknown[]) => mockRetryJob(...args),
  recoverCompletedGenerationResult: jest.fn(async () => null),
  normalizeGenerationResult: (result: { devotionalDay: unknown; devotionalId: string }) => result,
}));

import {
  resetGeneratedDayWatchDiscoveryThrottleForTests,
  useGeneratedDayWatch,
  type GeneratedDayWatchResult,
} from '../useGeneratedDayWatch';
import { ApiError } from '@/lib/generation-api';
import {
  acknowledgeDailyGenerationResume,
  acknowledgeVerifiedDailyGenerationResume,
  DAILY_GENERATION_POLL_INTERVAL_MS,
  hasDailyGenerationReadOnlyVerdict,
  resetDailyGenerationRecoveryForTesting,
} from '@/lib/daily-generation-recovery';
import {
  beginLocalResetSession,
  captureSyncSession,
  endLocalResetSession,
  resetSyncSessionFenceForTesting,
} from '@/lib/generation-session';

function Probe({
  onDay,
  onValue,
  canMutate = true,
  devotionalId = 'devo-1',
  dayNumber = 2,
  enabled = true,
}: {
  onDay: jest.Mock;
  onValue: (value: GeneratedDayWatchResult) => void;
  canMutate?: boolean;
  devotionalId?: string;
  dayNumber?: number;
  enabled?: boolean;
}) {
  const value = useGeneratedDayWatch({
    devotionalId,
    dayNumber,
    enabled,
    canMutate,
    onDay,
  });
  useEffect(() => onValue(value), [onValue, value]);
  return null;
}

describe('useGeneratedDayWatch', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockOnAppState = null;
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_event, listener) => {
      mockOnAppState = listener as (state: AppStateStatus) => void;
      return { remove: jest.fn() };
    });
    resetSyncSessionFenceForTesting();
    resetDailyGenerationRecoveryForTesting();
    resetGeneratedDayWatchDiscoveryThrottleForTests();
    mockSubmitGenerationJob.mockResolvedValue({ jobId: 'job-new', status: 'pending', devotionalId: 'devo-1' });
    mockPollJobStatus.mockResolvedValue({
      jobId: 'job-1',
      jobType: 'day',
      devotionalId: 'devo-1',
      dayNumber: 2,
      status: 'processing',
    });
    mockRetryJob.mockResolvedValue({ jobId: 'job-1', status: 'pending' });
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('discovers and applies an existing day on the initial online mount', async () => {
    const day = {
      id: 'day-devo-1-2',
      devotionalId: 'devo-1',
      dayNumber: 2,
      title: 'Day 2',
      scriptureReference: 'John 1:1',
      scriptureText: 'In the beginning was the Word.',
      bodyText: 'Body',
      quotableLine: 'Line',
      isRead: false,
    };
    mockFindDayJob.mockResolvedValue({
      jobId: 'job-1',
      jobType: 'day',
      devotionalId: 'devo-1',
      dayNumber: 2,
      status: 'complete',
      result: { devotionalId: 'devo-1', devotionalDay: day },
    });
    const onDay = jest.fn();
    let tree: { unmount: () => void } | null = null;

    await act(async () => {
      tree = renderer.create(<Probe onDay={onDay} onValue={() => undefined} />);
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(mockFindDayJob).toHaveBeenCalledWith('devo-1', 2, captureSyncSession());
    expect(onDay).toHaveBeenCalledWith('devo-1', day);
    expect(mockSubmitGenerationJob).not.toHaveBeenCalled();
    act(() => tree?.unmount());
  });

  it('continues read-only discovery on foreground and reconnect after the server refuses submission', async () => {
    mockFindDayJob.mockResolvedValue(null);
    jest.useFakeTimers();
    mockSubmitGenerationJob.mockRejectedValueOnce(new ApiError('Paused', 409, 'SERIES_ARCHIVED'));
    const onDay = jest.fn();
    const onValue = jest.fn();
    let tree: { unmount: () => void } | null = null;

    await act(async () => { tree = renderer.create(<Probe onDay={onDay} onValue={onValue} />); });
    await act(async () => { mockOnAppState?.('background'); mockOnAppState?.('active'); });
    await act(async () => { mockOnNetwork({ isConnected: false, isInternetReachable: false }); });
    await act(async () => { mockOnNetwork({ isConnected: true, isInternetReachable: true }); });
    expect(mockFindDayJob).toHaveBeenCalledTimes(3);
    expect(mockSubmitGenerationJob).toHaveBeenCalledTimes(1);
    expect(onValue).toHaveBeenLastCalledWith(expect.objectContaining({
      state: { status: 'blocked', reason: 'series-read-only' },
    }));
    expect(onDay).not.toHaveBeenCalled();
    act(() => tree?.unmount());
  });

  it.each(['failed', 'offline', 'service', 'absent', 'running', 'complete'])(
    'reflects a canceled sibling’s refusal without restarting the %s watch', async (state) => {
      jest.useFakeTimers();
      let refuse!: (reason: unknown) => void;
      mockSubmitGenerationJob.mockImplementationOnce(() => new Promise((_resolve, reject) => { refuse = reject; }));
      const day = { id: 'day-4', devotionalId: 'devo-1', dayNumber: 4 };
      const job = { jobType: 'day', jobId: 'job-4', devotionalId: 'devo-1', dayNumber: 4 };
      const complete = { ...job, status: 'complete', result: { devotionalId: 'devo-1', devotionalDay: day } };
      mockFindDayJob.mockImplementation(async (id, number) => {
        if (id !== 'devo-1' || number !== 4 || state === 'absent') return null;
        if (state === 'offline') throw new Error('Offline');
        if (state === 'service') throw new ApiError('Unavailable', 503, 'UNAVAILABLE');
        if (state === 'complete') return complete;
        return { ...job, status: state === 'running' ? 'processing' : 'failed', canRetry: true };
      });
      const onDay = jest.fn();
      const onValue = jest.fn();
      const other = jest.fn();
      const current = () => onValue.mock.calls.at(-1)![0] as GeneratedDayWatchResult;
      const render = (number: number) => <>
        <Probe onDay={onDay} onValue={onValue} dayNumber={number} canMutate={number === 3 || state !== 'absent'} />
        <Probe onDay={onDay} onValue={other} devotionalId="other" canMutate={false} />
      </>;
      let tree!: { unmount: () => void; update: (element: React.ReactElement) => void };
      await act(async () => { tree = renderer.create(render(3)); });
      await act(async () => { tree.update(render(4)); });
      if (state === 'failed') expect(current().state).toMatchObject({ status: 'failed', canRetry: true });
      if (state === 'absent') expect(current().state).toEqual({ status: 'idle', discovered: true });
      other.mockClear();
      await act(async () => { refuse(new ApiError('Not active', 409, 'SERIES_NOT_ACTIVE')); });

      expect(current().state).toEqual(state === 'complete' ? { status: 'complete', jobId: 'job-4' } : {
        status: 'blocked', reason: 'series-read-only', ...(state === 'absent' ? { discovered: true } : {}),
      });
      expect(mockFindDayJob).toHaveBeenCalledTimes(3);
      expect(mockSubmitGenerationJob).toHaveBeenCalledTimes(1);
      expect(mockRetryJob).not.toHaveBeenCalled();
      expect(other).not.toHaveBeenCalled();
      if (state !== 'complete') {
        mockFindDayJob.mockResolvedValueOnce(complete);
        await act(async () => { await current().checkAgain(); });
      }
      expect(current().state.status).toBe('complete');
      expect(onDay).toHaveBeenCalledTimes(1);
      expect(onDay).toHaveBeenCalledWith('devo-1', day);
      act(() => tree.unmount());
    },
  );

  it('rebinds an already running watch after confirmed activation with no prop or route change', async () => {
    jest.useFakeTimers();
    const onDay = jest.fn();
    const onValue = jest.fn();
    const current = () => onValue.mock.calls.at(-1)![0] as GeneratedDayWatchResult;
    const job = { jobType: 'day', devotionalId: 'devo-1', dayNumber: 2, status: 'processing' };
    mockFindDayJob.mockResolvedValueOnce({ ...job, jobId: 'before' }).mockResolvedValue({ ...job, jobId: 'after' });
    let finishOldPoll!: (value: unknown) => void;
    mockPollJobStatus.mockImplementationOnce(() => new Promise((resolve) => { finishOldPoll = resolve; }));
    let tree!: { unmount: () => void };
    await act(async () => { tree = renderer.create(<Probe onDay={onDay} onValue={onValue} />); });
    expect(current().state).toEqual({ status: 'running', jobId: 'before' });
    await act(async () => { jest.advanceTimersByTime(DAILY_GENERATION_POLL_INTERVAL_MS); });
    expect(mockPollJobStatus).toHaveBeenCalledTimes(1);

    // Background sync already enabled this watch before the resume was acknowledged.
    await act(async () => {
      acknowledgeDailyGenerationResume(captureSyncSession(), 'devo-1');
      expect(mockFindDayJob).toHaveBeenCalledTimes(1);
    });
    expect(mockFindDayJob).toHaveBeenCalledTimes(2);
    expect(current().state).toEqual({ status: 'running', jobId: 'after' });
    await act(async () => {
      finishOldPoll({ ...job, jobId: 'before', status: 'complete', result: { devotionalDay: { ...job, id: 'old' } } });
      await current().checkAgain();
    });
    expect(mockFindDayJob).toHaveBeenCalledTimes(3);
    expect(current().state).toEqual({ status: 'running', jobId: 'after' });
    expect(onDay).not.toHaveBeenCalled();
    expect(mockSubmitGenerationJob).not.toHaveBeenCalled();
    act(() => tree.unmount());
  });

  it('renews only the enabled series and session, never an old identity or disabled watch', async () => {
    mockFindDayJob.mockResolvedValue(null);
    const old = captureSyncSession();
    const stale = jest.fn();
    const disabled = jest.fn();
    const other = jest.fn();
    const onDay = jest.fn();
    let prior!: { unmount: () => void };
    let tree!: { unmount: () => void };
    await act(async () => { prior = renderer.create(<Probe onDay={onDay} onValue={stale} canMutate={false} />); });
    endLocalResetSession(beginLocalResetSession());
    const current = captureSyncSession();
    await act(async () => {
      tree = renderer.create(<>
        <Probe onDay={onDay} onValue={jest.fn()} canMutate={false} />
        <Probe onDay={onDay} onValue={other} canMutate={false} devotionalId="other" />
        <Probe onDay={onDay} onValue={disabled} enabled={false} />
      </>);
    });
    expect(mockFindDayJob).toHaveBeenCalledTimes(3);
    stale.mockClear();
    disabled.mockClear();
    other.mockClear();
    await act(async () => { acknowledgeDailyGenerationResume(old, 'devo-1'); });
    expect(mockFindDayJob).toHaveBeenCalledTimes(3);
    await act(async () => { acknowledgeDailyGenerationResume(current, 'devo-1'); });
    expect(mockFindDayJob).toHaveBeenCalledTimes(4);
    expect(mockFindDayJob).toHaveBeenLastCalledWith('devo-1', 2, current);
    expect(stale).not.toHaveBeenCalled();
    expect(disabled).not.toHaveBeenCalled();
    expect(other).not.toHaveBeenCalled();
    expect(mockSubmitGenerationJob).not.toHaveBeenCalled();
    act(() => { prior.unmount(); tree.unmount(); });
    await act(async () => { acknowledgeDailyGenerationResume(current, 'devo-1'); });
    expect(mockFindDayJob).toHaveBeenCalledTimes(4);
  });

  it('shares one new submission after activation and ignores the retired flight’s late refusal', async () => {
    jest.useFakeTimers();
    const session = captureSyncSession();
    mockFindDayJob.mockResolvedValue(null);
    let rejectOld!: (reason: unknown) => void;
    mockSubmitGenerationJob.mockImplementationOnce(() => new Promise((_resolve, reject) => { rejectOld = reject; }));
    const first = jest.fn();
    const second = jest.fn();
    let tree!: { unmount: () => void };
    await act(async () => {
      tree = renderer.create(<>
        <Probe onDay={jest.fn()} onValue={first} />
        <Probe onDay={jest.fn()} onValue={second} />
      </>);
    });
    expect(mockSubmitGenerationJob).toHaveBeenCalledTimes(1);
    await act(async () => {
      acknowledgeDailyGenerationResume(session, 'devo-1');
      expect(mockSubmitGenerationJob).toHaveBeenCalledTimes(1);
    });
    expect(mockFindDayJob).toHaveBeenCalledTimes(4);
    expect(mockSubmitGenerationJob).toHaveBeenCalledTimes(2);
    await act(async () => { rejectOld(new ApiError('Paused', 409, 'SERIES_ARCHIVED')); });
    expect(hasDailyGenerationReadOnlyVerdict(session, 'devo-1')).toBe(false);
    for (const listener of [first, second]) {
      expect(listener).toHaveBeenLastCalledWith(expect.objectContaining({ state: { status: 'running', jobId: 'job-new' } }));
    }
    act(() => tree.unmount());
  });

  it('keeps a verified lookup observe-only until the next enabled mount', async () => {
    jest.useFakeTimers({ now: 1_000 });
    mockFindDayJob.mockResolvedValue(null);
    mockSubmitGenerationJob.mockRejectedValueOnce(new ApiError('Paused', 409, 'SERIES_ARCHIVED'));
    const onDay = jest.fn();
    const onValue = jest.fn();
    let tree!: { unmount: () => void; update: (element: React.ReactElement) => void };
    await act(async () => { tree = renderer.create(<Probe onDay={onDay} onValue={onValue} />); });
    const winner = { id: 'devo-1', generationMode: 'progressive' as const, archivedAt: null, archivedStateAt: new Date(2_000).toISOString() };
    await act(async () => {
      jest.advanceTimersByTime(3_000);
      expect(acknowledgeVerifiedDailyGenerationResume(captureSyncSession(), 'devo-1', {
        devotional: winner, canonicalSeries: [winner], timestamp: new Date(3_000).toISOString(),
      })).toBe(true);
    });
    expect(mockFindDayJob).toHaveBeenCalledTimes(2);
    await act(async () => { await (onValue.mock.calls.at(-1)![0] as GeneratedDayWatchResult).checkAgain(); });
    expect(mockFindDayJob).toHaveBeenCalledTimes(3);
    await act(async () => { tree.update(<Probe onDay={onDay} onValue={onValue} canMutate={false} />); });
    await act(async () => { tree.update(<Probe onDay={onDay} onValue={onValue} />); });
    expect(mockSubmitGenerationJob).toHaveBeenCalledTimes(1);
    await act(async () => { tree.update(<Probe onDay={onDay} onValue={onValue} enabled={false} />); });
    await act(async () => { tree.update(<Probe onDay={onDay} onValue={onValue} />); });
    expect(mockSubmitGenerationJob).toHaveBeenCalledTimes(2);
    act(() => tree.unmount());
  });

  it('throttles repeated foreground discovery for a recovery key', async () => {
    jest.useFakeTimers({ now: 1_000 });
    mockFindDayJob.mockResolvedValue(null);
    const onDay = jest.fn();
    let tree: { unmount: () => void } | null = null;

    await act(async () => {
      tree = renderer.create(<Probe onDay={onDay} onValue={() => undefined} canMutate={false} />);
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(mockFindDayJob).toHaveBeenCalledTimes(1);

    await act(async () => {
      mockOnAppState?.('active');
      await Promise.resolve();
      await Promise.resolve();
      mockOnAppState?.('active');
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(mockFindDayJob).toHaveBeenCalledTimes(2);

    await act(async () => {
      jest.advanceTimersByTime(10_000);
      mockOnAppState?.('active');
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(mockFindDayJob).toHaveBeenCalledTimes(3);
    act(() => tree?.unmount());
  });

  it('does not submit again on a return while the server’s not-ready answer is fresh', async () => {
    jest.useFakeTimers({ now: new Date(2026, 6, 13, 0, 0, 30) });
    mockFindDayJob.mockResolvedValue(null);
    mockSubmitGenerationJob.mockRejectedValue(
      new ApiError("Day 2 isn't ready yet.", 425, 'DAY_NOT_READY', undefined, 'ahead_of_calendar'),
    );
    const onValue = jest.fn();
    let tree: { unmount: () => void } | undefined;
    await act(async () => { tree = renderer.create(<Probe onDay={jest.fn()} onValue={onValue} />); });
    expect(mockSubmitGenerationJob).toHaveBeenCalledTimes(1);

    for (let i = 0; i < 2; i += 1) {
      await act(async () => {
        jest.advanceTimersByTime(11_000);
        mockOnAppState?.('active');
      });
    }

    expect(mockFindDayJob.mock.calls.length).toBeGreaterThan(1);
    expect(mockSubmitGenerationJob).toHaveBeenCalledTimes(1);
    act(() => tree?.unmount());
  });

  it('discovers again at once when a watch is recreated for the same key', async () => {
    jest.useFakeTimers({ now: 1_000 });
    mockFindDayJob.mockResolvedValue(null);
    const onDay = jest.fn();
    let tree: { unmount: () => void } | null = null;

    await act(async () => {
      tree = renderer.create(<Probe onDay={onDay} onValue={() => undefined} canMutate={false} />);
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });
    act(() => tree?.unmount());

    await act(async () => {
      tree = renderer.create(<Probe onDay={onDay} onValue={() => undefined} canMutate={false} />);
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(mockFindDayJob).toHaveBeenCalledTimes(2);
    act(() => tree?.unmount());
  });
});
