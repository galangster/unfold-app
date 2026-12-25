import { act, renderHook } from '@testing-library/react-native';
import NetInfo from '@react-native-community/netinfo';
import { FIRST_DAYS_RETRY_MS, useFirstDays } from '../useFirstDays';
import { runFirstDays } from '@/lib/first-days';
import { writeFirstDays, type FirstDaysStatus } from '@/lib/first-days-record';

jest.mock('@/lib/bug-logger', () => ({ logBugEvent: jest.fn(), logBugError: jest.fn() }));
jest.mock('@/lib/first-days', () => ({ runFirstDays: jest.fn(async () => {}) }));

const run = runFirstDays as jest.Mock;
const listen = NetInfo.addEventListener as jest.Mock;
const setRecord = (status: FirstDaysStatus) => writeFirstDays({ status, requestId: 'r', readingId: 'reading', askedAt: 0, failures: 0 });
const goTo = (isConnected: boolean) => act(() => {
  listen.mock.calls.at(-1)![0]({ isConnected, isInternetReachable: isConnected });
});

beforeEach(() => jest.clearAllMocks());

it('goes on with the wait when the screen opens, and again when the connection returns', () => {
  setRecord('writing');
  const { rerender } = renderHook(({ focused }: { focused: boolean }) => useFirstDays({ focused }), { initialProps: { focused: false } });
  expect(run).not.toHaveBeenCalled();

  rerender({ focused: true });
  expect(run).toHaveBeenCalledTimes(1);
  expect(run.mock.calls[0][0].isCancelled()).toBe(false);

  goTo(false);
  expect(run).toHaveBeenCalledTimes(1);
  goTo(true);
  expect(run).toHaveBeenCalledTimes(2);

  rerender({ focused: false });
  expect(run.mock.calls[0][0].isCancelled()).toBe(true);
});

it('goes on by itself while the screen stays open, a few times', async () => {
  jest.useFakeTimers();
  setRecord('asking');
  const { unmount } = renderHook(() => useFirstDays({ focused: true }));
  for (const [index, wait] of FIRST_DAYS_RETRY_MS.entries()) {
    expect(run).toHaveBeenCalledTimes(index + 1);
    await act(async () => { await jest.advanceTimersByTimeAsync(wait); });
  }
  expect(run).toHaveBeenCalledTimes(FIRST_DAYS_RETRY_MS.length + 1);
  await act(async () => { await jest.advanceTimersByTimeAsync(600_000); });
  expect(run).toHaveBeenCalledTimes(FIRST_DAYS_RETRY_MS.length + 1);
  unmount();
  jest.useRealTimers();
});

it('stops once the days are here, or the screen is gone', async () => {
  jest.useFakeTimers();
  setRecord('asking');
  const { unmount } = renderHook(() => useFirstDays({ focused: true }));
  await act(async () => { await jest.advanceTimersByTimeAsync(0); });
  unmount();
  await act(async () => { await jest.advanceTimersByTimeAsync(600_000); });
  expect(run).toHaveBeenCalledTimes(1);

  run.mockImplementationOnce(async () => setRecord('landed'));
  renderHook(() => useFirstDays({ focused: true }));
  await act(async () => { await jest.advanceTimersByTimeAsync(600_000); });
  expect(run).toHaveBeenCalledTimes(2);
  jest.useRealTimers();
});

it.each(['landed', 'refused'] as const)('has nothing to wait for once the days are %s', (status) => {
  setRecord(status);
  const { result } = renderHook(() => useFirstDays({ focused: true }));
  expect(result.current?.status).toBe(status);
  expect(run).not.toHaveBeenCalled();
  expect(listen).not.toHaveBeenCalled();
});
