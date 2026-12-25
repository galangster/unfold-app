import type { ReactNode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { Evening } from '@/lib/evening-input';

let mockFocus: () => void;
jest.mock('expo-router', () => ({ useFocusEffect: (run: () => void) => { mockFocus = run; jest.requireActual('react').useEffect(run, [run]); } }));
jest.mock('@/lib/evening-words', () => ({
  eveningWords: jest.fn(async (input: { todayTheme: string }) => ({ lights: [{ label: input.todayTheme }], closingLine: null })),
  eveningVerse: jest.fn(async (reference?: string) => ({ text: 'Rest.', reference: reference ?? 'none' })),
}));

/* eslint-disable import/first -- imports must run after the module mocks are registered. */
import { eveningWords } from '@/lib/evening-words';
import { useTonight } from '../useTonight';
/* eslint-enable import/first */

const openedAt = new Date(2026, 9, 16, 21, 0);
const evening = (todayTheme: string, dayNumber = 3, freeText?: string) => ({
  dayNumber, readiness: 'ready', day: { eveningScriptureRef: `Psalm ${dayNumber}` },
  asks: { input: { todayTheme, todayScripture: '', currentSituation: '', middayCheckIn: freeText && { mood: 2, moodLabel: '', freeText } }, context: { devotionalId: 'dev', dayNumber } },
}) as unknown as Evening;

let client: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
interface Given { evening: Evening; begins: boolean; visit?: string }
const open = (first: Evening, begins = true) => renderHook(
  ({ visit = '', ...given }: Given) => useTonight({ ...given, visit, openedAt }), { wrapper, initialProps: { evening: first, begins } as Given },
);
beforeEach(() => { client = new QueryClient(); jest.clearAllMocks(); });
afterEach(() => { onlineManager.setOnline(true); client.clear(); });

it('has words and a verse on a phone without a connection', async () => {
  onlineManager.setOnline(false);
  const { result } = open(evening('Bread'));
  await waitFor(() => expect(result.current.words?.lights[0].label).toBe('Bread'));
  await waitFor(() => expect(result.current.verse?.reference).toBe('Psalm 3'));
});

it('goes on as it began when the day changes under it, until they come back to the page', async () => {
  const { result, rerender } = open(evening('Bread'));
  await waitFor(() => expect(result.current.words).toBeDefined());
  const said = result.current.words;
  // Another phone reads on: the evening would ask for that reading first.
  rerender({ evening: evening('Water', 4), begins: false });
  expect(result.current).toMatchObject({ begun: true, words: said, evening: { dayNumber: 3 } });
  await waitFor(() => expect(result.current.verse).toBeDefined());
  expect(eveningWords).toHaveBeenCalledTimes(1);
  act(() => mockFocus());
  expect(result.current).toMatchObject({ begun: false, evening: { dayNumber: 4 } });
});

it('asks for nothing until it begins, and again for another evening', async () => {
  const { result, rerender } = open(evening('Bread'), false);
  expect(eveningWords).not.toHaveBeenCalled();
  rerender({ evening: evening('Bread'), begins: true });
  await waitFor(() => expect(result.current.words?.lights[0].label).toBe('Bread'));
  rerender({ evening: evening('Water', 4), begins: true, visit: 'dev/4' });
  await waitFor(() => expect(result.current.words?.lights[0].label).toBe('Water'));
});
