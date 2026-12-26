import { act, fireEvent, render } from '@testing-library/react-native';
import type { DevotionalDay } from '@/lib/store';
import { LISTENING_DEFAULTS, useListeningChoices } from '@/lib/listening/choices';
import { ListeningDay } from '../ListeningDay';

const mockAsked: { voice: string; comes: (recording: unknown) => void; fails: (error: unknown) => void }[] = [];
let mockKept: unknown = null;
const mockLeave = jest.fn();
let mockNow: unknown = { recording: null, status: 'idle' };
jest.mock('@/lib/listening/recordings', () => {
  const { create } = jest.requireActual('zustand');
  return {
    NotHeard: class extends Error { get why() { return this.message; } },
    useMaking: create(() => ({})),
    nameOf: ({ voice }: { voice: string }) => voice,
    heardNow: () => {},
    keptRecording: () => mockKept,
    recordingOf: ({ voice }: { voice: string }) => new Promise((comes, fails) => { mockAsked.push({ voice, comes, fails }); }),
  };
});
jest.mock('@/lib/listening/player', () => ({ leaveListening: () => mockLeave(), useListening: { getState: () => mockNow } }));
jest.mock('@/lib/listening/source', () => ({ isSameDay: (one: unknown, other: unknown) => JSON.stringify(one) === JSON.stringify(other) }));
jest.mock('@/lib/store', () => ({ useUnfoldStore: (read: (from: object) => unknown) => read({ bibleReaderSettings: { translation: 'BSB' } }) }));
jest.mock('../ListeningScreen', () => ({ ListeningScreen: ({ recording, waited, note }: { recording: { id: string }; waited: boolean; note?: string }) => {
  const { Text } = jest.requireActual('react-native');
  return <Text testID="heard">{`${waited ? 'waited ' : ''}${recording.id}${note ? `: ${note}` : ''}`}</Text>;
} }));
jest.mock('../ListeningWait', () => ({ ListeningWait: ({ voice, why, onRetry }: { voice: string; why: string | null; onRetry: () => void }) => {
  const { Text } = jest.requireActual('react-native');
  return <Text testID="waits" onPress={onRetry}>{why ?? voice}</Text>;
} }));
const { NotHeard } = jest.requireMock('@/lib/listening/recordings') as { NotHeard: new (why: string) => Error };

const heard = { devotionalId: 'series', dayNumber: 2 };
const recorded = (voice: string) => ({ id: voice, voice, day: heard });
const open = () => render(<ListeningDay heard={heard} day={{ title: 'One' } as DevotionalDay} onClose={() => {}} />);
const settles = (act_: () => void) => act(async () => { act_(); });

beforeEach(() => {
  mockAsked.length = 0;
  mockKept = null;
  mockNow = { recording: null, status: 'idle' };
  mockLeave.mockClear();
  useListeningChoices.setState(LISTENING_DEFAULTS);
});

it('waits for the voice the first time, and stops what was being heard', async () => {
  const page = open();
  expect(page.getByTestId('waits')).toHaveTextContent('Heart');
  expect(mockLeave).toHaveBeenCalled();
  await settles(() => mockAsked[0]!.comes(recorded('heart')));
  expect(page.getByTestId('heard')).toHaveTextContent('waited heart');
});

it('opens at once with a day that is on the phone', () => {
  mockKept = recorded('heart');
  expect(open().getByTestId('heard')).toHaveTextContent('heart');
  expect(mockAsked).toHaveLength(0);
  expect(mockLeave).not.toHaveBeenCalled();
});

it('says why it is not there, and tries again', async () => {
  const page = open();
  await settles(() => mockAsked[0]!.fails(new NotHeard('offline')));
  expect(page.getByTestId('waits')).toHaveTextContent('offline');
  fireEvent.press(page.getByTestId('waits'));
  expect(page.getByTestId('waits')).toHaveTextContent('Heart');
  expect(mockAsked).toHaveLength(2);
});

it('reads on in the first voice until the next is ready', async () => {
  mockKept = recorded('heart');
  const page = open();
  act(() => useListeningChoices.setState({ voice: 'emma' }));
  expect(page.getByTestId('heard')).toHaveTextContent('heart: Emma is getting ready');
  await settles(() => mockAsked[0]!.comes(recorded('emma')));
  expect(page.getByTestId('heard')).toHaveTextContent('waited emma');
});

it('stays with the first voice when the next cannot come', async () => {
  mockKept = recorded('heart');
  const page = open();
  act(() => useListeningChoices.setState({ voice: 'emma' }));
  await settles(() => mockAsked[0]!.fails(new NotHeard('away')));
  expect(page.getByTestId('heard')).toHaveTextContent('heart: Emma can’t read right now');
  expect(useListeningChoices.getState().voice).toBe('heart');
});

it('says so for a moment, and tries again when that voice is chosen again', async () => {
  jest.useFakeTimers();
  mockKept = recorded('heart');
  const page = open();
  act(() => useListeningChoices.setState({ voice: 'emma' }));
  await settles(() => mockAsked[0]!.fails(new NotHeard('away')));
  act(() => { jest.advanceTimersByTime(9000); });
  expect(page.getByTestId('heard')).toHaveTextContent(/^heart$/);
  act(() => useListeningChoices.setState({ voice: 'emma' }));
  expect(page.getByTestId('heard')).toHaveTextContent('heart: Emma is getting ready');
  expect(mockAsked).toHaveLength(2);
  jest.useRealTimers();
});

it('does not stay on getting ready when the same voice cannot read the day as it is now', async () => {
  mockNow = { recording: { ...recorded('heart'), id: 'old' }, status: 'playing' };
  const page = open();
  expect(page.getByTestId('heard')).toHaveTextContent('old: Heart is getting ready');
  await settles(() => mockAsked[0]!.fails(new NotHeard('offline')));
  expect(page.getByTestId('heard')).toHaveTextContent('old: Heart can’t read right now');
});
