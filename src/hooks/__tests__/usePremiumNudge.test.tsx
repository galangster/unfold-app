import { act, renderHook } from '@testing-library/react-native';

jest.mock('react-native-reanimated', () => ({ Easing: new Proxy({}, { get: () => () => 0 }) }));
jest.mock('@/lib/mmkv-storage', () => ({ mmkvStorage: { getItem: () => null, setItem: () => undefined } }));
jest.mock('@/hooks/usePremiumAccessPolicy', () => ({ usePremiumAccessPolicy: () => 'denied' }));
const mockStore = {
  streakCurrent: 0, streakLastReadDate: null, streakWeekendAmnesty: false, streakFreezes: 0, streakGraceDaysUsedThisWeek: 0, streakWeekStart: null,
  streakJustReset: true, justCompletedSeriesTitle: null, nudgeShownThisSession: false, nudgeImpressions: [], nudgeDismissals: [],
};
jest.mock('@/lib/store', () => ({ useUnfoldStore: (pick: (state: typeof mockStore) => unknown) => pick(mockStore) }));

/* eslint-disable import/first -- imports must run after the module mocks are registered. */
import { forgetReturn, pretendAway } from '@/lib/welcome-back';
import { usePremiumNudge } from '../usePremiumNudge';
/* eslint-enable import/first */

const [before, back, after] = [new Date(2026, 11, 1, 9), new Date(2026, 11, 20, 9), new Date(2026, 11, 21, 9)];
beforeEach(() => forgetReturn());

it('offers Premium after a lost streak, but not on the day someone comes back', () => {
  // Today stays mounted for as long as the phone keeps the app in memory.
  const hook = renderHook(({ now }: { now: Date }) => usePremiumNudge(now), { initialProps: { now: before } });
  expect(hook.result.current.nudge?.type).toBe('streak_freeze');
  act(() => pretendAway(19, back));
  hook.rerender({ now: back });
  expect(hook.result.current.nudge).toBeNull();
  hook.rerender({ now: after });
  expect(hook.result.current.nudge?.type).toBe('streak_freeze');
});
