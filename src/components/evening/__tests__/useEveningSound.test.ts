import { act, renderHook } from '@testing-library/react-native';
import { useEveningSound } from '../useEveningSound';

let mockForegrounded = true;
let mockFocused = true;
jest.mock('@/hooks/useAppForegrounded', () => ({ useAppForegrounded: () => mockForegrounded }));
jest.mock('expo-router', () => ({ useIsFocused: () => mockFocused }));
const mockBeds = { quiet: 0.8, full: 0 };
const mockLeave = jest.fn();
const mockStart = jest.fn((_from?: object) => ({ beds: mockBeds, leave: mockLeave, night: jest.fn() }));
const mockVerse = { quiet: 0, full: 1 };
jest.mock('@/lib/evening-sound', () => ({ get VERSE_BEDS() { return mockVerse; }, startEveningSound: (from?: object) => mockStart(from) }));

beforeEach(() => {
  jest.clearAllMocks();
  mockForegrounded = true;
  mockFocused = true;
});

it('stops under another page, stays quiet when the app comes back to that page, and goes on where it was', () => {
  const { rerender } = renderHook(() => useEveningSound());
  expect(mockStart).toHaveBeenCalledTimes(1);
  mockFocused = false;
  rerender({});
  expect(mockLeave).toHaveBeenCalledTimes(1);
  mockForegrounded = false;
  rerender({});
  mockForegrounded = true;
  rerender({});
  expect(mockStart).toHaveBeenCalledTimes(1);
  mockFocused = true;
  rerender({});
  expect(mockStart).toHaveBeenCalledTimes(2);
  expect(mockStart).toHaveBeenLastCalledWith(mockBeds);
});

it('comes back to the verse if that came while another page was over it', () => {
  const { result, rerender } = renderHook(() => useEveningSound());
  mockFocused = false;
  rerender({});
  act(() => result.current.verse());
  mockFocused = true;
  rerender({});
  expect(mockStart).toHaveBeenLastCalledWith(mockVerse);
});

it('does not begin again after goodnight', () => {
  const { result, rerender } = renderHook(() => useEveningSound());
  act(() => result.current.night());
  mockFocused = false;
  rerender({});
  mockFocused = true;
  rerender({});
  expect(mockStart).toHaveBeenCalledTimes(1);
});
