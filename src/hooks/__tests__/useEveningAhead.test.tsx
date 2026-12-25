import { act, renderHook } from '@testing-library/react-native';
import NetInfo from '@react-native-community/netinfo';

let mockPolicy = 'granted';
jest.mock('@/hooks/usePremiumAccessPolicy', () => ({ usePremiumAccessPolicy: () => mockPolicy }));
jest.mock('@/lib/examen-service', () => ({ generateExamen: jest.fn(async () => null) }));
jest.mock('@/lib/evening-words', () => ({ eveningVerse: jest.fn(async () => null), openPrayerOf: () => undefined }));
jest.mock('@/lib/journal-lock', () => ({ useJournalLock: () => false }));
const mockState: Record<string, unknown> = {};
jest.mock('@/lib/store', () => ({ useUnfoldStore: (pick: (state: unknown) => unknown) => pick(mockState) }));

/* eslint-disable import/first -- imports must run after the module mocks are registered. */
import { eveningVerse } from '@/lib/evening-words';
import { generateExamen } from '@/lib/examen-service';
import { useEveningAhead } from '../useEveningAhead';
/* eslint-enable import/first */

const write = generateExamen as jest.Mock;
const day = (readAt: Date | null) => ({ dayNumber: 3, title: 'Bread', scriptureReference: 'Matthew 6:11', eveningScriptureRef: 'Psalm 4:8', isRead: readAt !== null, readAt: readAt?.toISOString() });
const series = (readAt: Date | null) => [{ id: 'dev', currentDay: 3, totalDays: 7, days: [day(readAt)] }];
const settle = () => act(() => { jest.advanceTimersByTime(5000); });

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date(2026, 9, 16, 8, 30));
  jest.clearAllMocks();
  mockPolicy = 'granted';
  Object.assign(mockState, {
    eveningWindDownEnabled: true, devotionals: series(new Date(2026, 9, 16, 8, 0)), currentDevotionalId: 'dev', checkIns: [], journalEntries: [],
    user: { currentSituation: 'tired' }, lastEveningCompletedDate: '2026-10-15',
  });
});
afterEach(() => jest.useRealTimers());

it('writes the evening once the day is read, and again after an afternoon check-in', () => {
  const { rerender } = renderHook(() => useEveningAhead(true));
  expect(write).not.toHaveBeenCalled();
  settle();
  expect(write).toHaveBeenCalledTimes(1);
  expect(write.mock.calls[0].slice(0, 2)).toMatchObject([{ todayTheme: 'Bread', currentSituation: 'tired' }, { devotionalId: 'dev', dayNumber: 3 }]);
  expect(eveningVerse).toHaveBeenCalledWith('Psalm 4:8');
  // A save of something else asks for nothing.
  mockState.checkIns = [];
  rerender({});
  settle();
  expect(write).toHaveBeenCalledTimes(1);
  mockState.checkIns = [{ id: 'c', devotionalId: 'dev', dayNumber: 3, timeOfDay: 'midday', mood: 2, moodLabel: 'Heavy', createdAt: new Date(2026, 9, 16, 13, 0).toISOString() }];
  jest.setSystemTime(new Date(2026, 9, 16, 13, 1));
  rerender({});
  settle();
  expect(write).toHaveBeenCalledTimes(2);
  expect(write.mock.calls[1][0].middayCheckIn).toMatchObject({ mood: 2 });
});

it.each([
  ['the day isn’t read', () => { mockState.devotionals = series(null); }],
  ['the evening is done', () => { mockState.lastEveningCompletedDate = '2026-10-16'; }],
  ['the evening is switched off', () => { mockState.eveningWindDownEnabled = false; }],
  ['they have no Premium', () => { mockPolicy = 'denied'; }],
])('writes nothing when %s', (_, given) => {
  given();
  renderHook(() => useEveningAhead(true));
  settle();
  expect(write).not.toHaveBeenCalled();
});

it('asks again for what could not be written only after a while', () => {
  const { rerender } = renderHook(({ focused }: { focused: boolean }) => useEveningAhead(focused), { initialProps: { focused: true } });
  const comeBack = () => { rerender({ focused: false }); rerender({ focused: true }); settle(); };
  settle();
  comeBack();
  expect(write).toHaveBeenCalledTimes(1);
  act(() => { jest.advanceTimersByTime(10 * 60 * 1000); });
  comeBack();
  expect(write).toHaveBeenCalledTimes(2);
});

it('waits for a signal, and for the page to be in front', () => {
  const { rerender } = renderHook(({ focused }: { focused: boolean }) => useEveningAhead(focused), { initialProps: { focused: false } });
  const network = (isConnected: boolean) => act(() => (NetInfo.addEventListener as jest.Mock).mock.calls[0][0]({ isConnected, isInternetReachable: isConnected }));
  settle();
  network(false);
  rerender({ focused: true });
  settle();
  expect(write).not.toHaveBeenCalled();
  network(true);
  settle();
  expect(write).toHaveBeenCalledTimes(1);
});
