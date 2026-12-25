import { AccessibilityInfo } from 'react-native';
import { act, renderHook } from '@testing-library/react-native';
import { planSky, skyFigureFor, skyGeometry } from '@/lib/sky-figures';

jest.mock('react-native-reanimated', () => ({ Easing: new Proxy({}, { get: () => () => 0 }) }));
jest.mock('@/lib/mmkv-storage', () => ({ mmkvStorage: { getItem: () => null, setItem: () => undefined } }));
let mockFrame: { x: number; y: number; width: number; height: number } | null = null;
const mockMeasure = jest.fn(async () => undefined);
jest.mock('@/lib/today-sky-frame', () => ({ readSkyFrame: () => mockFrame, measureSky: () => mockMeasure() }));
let mockLamp: { x: number; y: number; width: number; height: number } | null = null;
jest.mock('@/lib/ui-state', () => ({ useUIState: { getState: () => ({ tabBarRowRect: mockLamp }) } }));

/* eslint-disable import/first -- imports must run after the module mocks are registered. */
import { forgetReturn, pretendAway, useWelcomeBack } from '@/lib/welcome-back';
import { useWelcomeOnToday, welcomePlace } from '../useWelcomeOnToday';
/* eslint-enable import/first */

const READ = [1, 2, 3];
const toTop = jest.fn();
const today = { front: true, ready: true, toTop, name: ' Sam Rivers ', seriesId: 'dev-1', begun: '2026-12-20T00:00:00.000Z', totalDays: 14, readDays: READ };
const settle = () => act(async () => { await jest.advanceTimersByTimeAsync(5000); });
const shown = () => useWelcomeBack.getState().shown;
let reader: jest.SpyInstance;

beforeEach(() => {
  jest.useFakeTimers();
  toTop.mockClear();
  mockMeasure.mockClear();
  mockFrame = { x: 0, y: 100, width: 393, height: 400 };
  mockLamp = { x: 160, y: 780, width: 73, height: 60 };
  reader = jest.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(false);
  forgetReturn();
});
afterEach(() => jest.useRealTimers());

it('knows where the stars of the days that were read stand on Today', () => {
  const place = welcomePlace(today)!;
  const { stars } = planSky(skyFigureFor('dev-1', today.begun), 14);
  const at = skyGeometry(393, 400).place(stars[2]);
  expect(place.stars).toHaveLength(3);
  expect(place.stars[2]).toEqual({ x: at.x, y: at.y + 100 });
  expect(place.horizon).toBe(100 + skyGeometry(393, 400).horizon);
  expect(place.lamp).toEqual({ x: 196.5, y: 810 });
});

it('takes the latest twelve, and none without a series', () => {
  expect(welcomePlace({ ...today, totalDays: 30, readDays: Array.from({ length: 20 }, (_, index) => index + 1) })!.stars).toHaveLength(12);
  expect(welcomePlace({ ...today, seriesId: undefined, readDays: undefined })!.stars).toEqual([]);
  mockLamp = null;
  expect(welcomePlace(today)!.lamp.x).toBeGreaterThan(0);
});

it('begins once Today has come to rest, by first name', async () => {
  pretendAway(20);
  renderHook(() => useWelcomeOnToday(today));
  expect(shown()).toBeNull();
  await settle();
  expect(shown()).toMatchObject({ name: 'Sam' });
  // It ends on Today's own horizon, so Today stands at its top and says anew where that is.
  expect(toTop).toHaveBeenCalledTimes(1);
  expect(mockMeasure.mock.invocationCallOrder[0]).toBeGreaterThan(toTop.mock.invocationCallOrder[0]);
});

it('waits until nothing else is on Today', async () => {
  pretendAway(20);
  const hook = renderHook((props: typeof today) => useWelcomeOnToday(props), { initialProps: { ...today, ready: false } });
  await settle();
  expect(shown()).toBeNull();
  hook.rerender(today);
  await settle();
  expect(shown()).not.toBeNull();
});

it('leaves someone alone who has not been away, and a Today that is not laid out', async () => {
  renderHook(() => useWelcomeOnToday(today));
  await settle();
  expect(shown()).toBeNull();
  mockFrame = null;
  act(() => pretendAway(20));
  renderHook(() => useWelcomeOnToday(today));
  await settle();
  expect(shown()).toBeNull();
});

it('lets Today speak for itself to a screen reader', async () => {
  reader.mockResolvedValue(true);
  pretendAway(20);
  renderHook(() => useWelcomeOnToday(today));
  await settle();
  expect(useWelcomeBack.getState()).toMatchObject({ until: 0, shown: null, back: { days: 20 } });
});

it('is taken back when another page comes in front, and by no other Today', async () => {
  const other = renderHook((props: typeof today) => useWelcomeOnToday(props), { initialProps: { ...today, ready: false } });
  act(() => pretendAway(20));
  const hook = renderHook((props: typeof today) => useWelcomeOnToday(props), { initialProps: today });
  await settle();
  expect(shown()).not.toBeNull();
  other.rerender({ ...today, front: false, ready: false });
  expect(shown()).not.toBeNull();
  hook.rerender({ ...today, front: false });
  expect(shown()).toBeNull();
});

it('does not begin on a page the reader has just left', async () => {
  act(() => pretendAway(20));
  const hook = renderHook((props: typeof today) => useWelcomeOnToday(props), { initialProps: today });
  hook.rerender({ ...today, front: false });
  await settle();
  expect(shown()).toBeNull();
});

it('leaves someone who comes to Today late where they are', async () => {
  act(() => pretendAway(20, new Date(Date.now() - 5 * 60_000)));
  const hook = renderHook((props: typeof today) => useWelcomeOnToday(props), { initialProps: today });
  await settle();
  hook.rerender({ ...today, readDays: [...READ] });
  await settle();
  expect(toTop).not.toHaveBeenCalled();
  expect(shown()).toBeNull();
});
