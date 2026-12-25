import { fireEvent, render } from '@testing-library/react-native';
import MethodScreen from '@/app/method';
import { METHOD_SAMPLES } from '@/lib/method-experience-samples';

let mockAnswer: { experience: unknown; checking: boolean };
let mockFound: unknown;
const mockAsked = jest.fn();
const mockDismiss = jest.fn();

jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  useLocalSearchParams: () => ({ devotionalId: 'd1', dayNumber: '2' }),
  useRouter: () => ({}),
}));
jest.mock('react-native-reanimated', () => ({ useReducedMotion: () => false }));
jest.mock('@/hooks/useIdleKeepAwake', () => ({ useIdleKeepAwake: () => () => undefined }));
jest.mock('@/hooks/useMethodExperience', () => ({
  useMethodExperience: (...args: unknown[]) => { mockAsked(...args); return mockAnswer; },
}));
jest.mock('@/lib/devotional-canonical-days', () => ({ selectRenderableDevotionalDay: () => mockFound }));
jest.mock('@/lib/navigation', () => ({ dismissOr: (...args: unknown[]) => mockDismiss(...args) }));
const mockJournal = { id: 'j1', soapResponses: undefined as Record<string, string> | undefined };
let mockKeep: ((page: Record<string, string>) => void) | undefined;
const mockStore = {
  devotionals: [{ id: 'd1' }],
  getJournalEntry: () => mockJournal,
  updateJournalMode: () => undefined,
  updateSoapResponse: (_id: string, field: string, value: string) => { mockJournal.soapResponses = { ...mockJournal.soapResponses, [field]: value }; },
};
jest.mock('@/lib/store', () => ({ useUnfoldStore: Object.assign((read: (s: unknown) => unknown) => read(mockStore), { getState: () => mockStore }) }));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ colors: { background: 'black' } }) }));
jest.mock('@/components/MissingContent', () => ({
  MissingContent: ({ onAction, testID }: { onAction: () => void; testID: string }) => {
    const { Text } = jest.requireActual('react-native');
    return <Text testID={testID} onPress={onAction}>missing</Text>;
  },
}));
jest.mock('@/components/methods/MethodReader', () => ({
  MethodReader: ({ reference, onKeep }: { reference: string; onKeep?: typeof mockKeep }) => {
    mockKeep = onKeep;
    const { Text } = jest.requireActual('react-native');
    return <Text testID="method-reader">{reference}</Text>;
  },
}));

const sample = METHOD_SAMPLES[0];
const day = { dayNumber: 2, scriptureReference: sample.reference };

beforeEach(() => {
  mockFound = { status: 'ready', day };
  mockAnswer = { experience: sample.experience, checking: false };
  mockAsked.mockClear();
});

it('opens the day’s method', () => {
  expect(render(<MethodScreen />).getByText(sample.reference)).toBeTruthy();
  expect(mockAsked).toHaveBeenCalledWith(day);
});

it('waits with an empty page while the quotes are checked', () => {
  mockAnswer = { experience: null, checking: true };
  const { queryByTestId } = render(<MethodScreen />);
  expect(queryByTestId('method-reader')).toBeNull();
  expect(queryByTestId('method-missing')).toBeNull();
});

it.each<[string, () => void]>([
  ['the day is gone', () => { mockFound = { status: 'missing' }; }],
  ['a quote does not stand', () => { mockAnswer = { experience: null, checking: false }; }],
])('says the page is not here, with a way back, when %s', (_why, spoil) => {
  spoil();
  fireEvent.press(render(<MethodScreen />).getByTestId('method-missing'));
  expect(mockDismiss).toHaveBeenCalled();
});

describe('what is written in SOAP', () => {
  const page = (observation: string) => ({ scripture: '', observation, application: '', prayer: '' });
  it('takes the place of what the same visit wrote before', () => {
    mockJournal.soapResponses = undefined;
    render(<MethodScreen />);
    mockKeep?.(page('He goes'));
    mockKeep?.(page('He goes first.'));
    expect(mockJournal.soapResponses).toMatchObject({ observation: 'He goes first.' });
  });
  it('goes under what the journal already held, and out again without touching it', () => {
    mockJournal.soapResponses = { observation: 'He goes first, always.' };
    render(<MethodScreen />);
    mockKeep?.(page('He goes first'));
    expect(mockJournal.soapResponses).toMatchObject({ observation: 'He goes first, always.\n\nHe goes first' });
    mockKeep?.(page(''));
    expect(mockJournal.soapResponses).toMatchObject({ observation: 'He goes first, always.' });
  });
  it('leaves what another device wrote meanwhile where it is', () => {
    mockJournal.soapResponses = undefined;
    render(<MethodScreen />);
    mockKeep?.(page('He goes'));
    mockJournal.soapResponses = { observation: 'From my iPad.\n\nHe goes', prayer: 'Written on the iPad.' };
    mockKeep?.(page('He goes first.'));
    mockKeep?.(page('He goes first, always.'));
    expect(mockJournal.soapResponses).toEqual({ observation: 'From my iPad.\n\nHe goes first, always.', prayer: 'Written on the iPad.' });
    mockKeep?.(page(''));
    expect(mockJournal.soapResponses).toMatchObject({ observation: 'From my iPad.', prayer: 'Written on the iPad.' });
  });
  it('is not written twice on a second visit', () => {
    mockJournal.soapResponses = { observation: 'One.\n\nTwo.' };
    render(<MethodScreen />);
    mockKeep?.(page('Two.'));
    expect(mockJournal.soapResponses).toEqual({ observation: 'One.\n\nTwo.' });
  });
});
